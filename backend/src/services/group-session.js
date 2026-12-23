const { refreshSubscriptionStatus } = require('./billing');
const conflict = (message) => Object.assign(new Error(message), { status: 409 });

// Membership is the lesson roster at the selected instant, including former group members.
async function sessionRows(db, tutorId, groupId, at, lock = false) {
  const { rows } = await db.query(
    `
   SELECT l.id,l.student_id,l.starts_at,l.status,l.charged,l.subscription_id,l.price,
          l.duration_min,l.topic,l.subject,l.xmin::text AS revision,s.full_name AS student_name,g.name AS group_name
     FROM lessons l JOIN groups g ON g.id=l.group_id JOIN students s ON s.id=l.student_id
    WHERE g.id=$1 AND g.tutor_id=$2 AND s.tutor_id=g.tutor_id AND l.starts_at=$3
    ORDER BY l.student_id,l.id ${lock ? 'FOR UPDATE OF l' : ''}`,
    [groupId, tutorId, at],
  );
  if (!rows.length) throw Object.assign(new Error('Занятие не найдено. Обновите расписание.'), { status: 404 });
  return rows;
}
function preview(rows) {
  const active = rows.filter((l) => l.status !== 'cancelled' || l.charged);
  const first = active[0] || rows[0];
  return {
    group_name: first.group_name,
    starts_at: first.starts_at,
    topic: first.topic,
    duration_min: first.duration_min,
    revision: rows.map((l) => l.id + '-' + l.revision).join(','),
    students: active.map((l) => ({
      lesson_id: l.id,
      student_id: l.student_id,
      student_name: l.student_name,
      status: l.status,
      subscription: Boolean(l.charged && l.subscription_id),
      amount: l.charged && !l.subscription_id ? l.price : 0,
    })),
  };
}

async function cancelSession(client, tutorId, groupId, at, revision) {
  const rows = await sessionRows(client, tutorId, groupId, at, true);
  const view = preview(rows);
  if (!view.students.length) return { cancelled: 0, subscriptions: 0, amount: 0, recipients: [] };
  // Legacy clients may only cancel untouched, scheduled lessons.
  if (
    revision
      ? revision !== view.revision
      : rows.some((l) => l.charged || !['scheduled', 'cancelled'].includes(l.status))
  )
    throw conflict('Состав или списания изменились. Откройте занятие заново и проверьте данные.');
  const subscriptions = [
    ...new Set(rows.filter((l) => l.charged && l.subscription_id).map((l) => l.subscription_id)),
  ];
  if (subscriptions.length)
    await client.query('SELECT id FROM subscriptions WHERE id=ANY($1::int[]) ORDER BY id FOR UPDATE', [
      subscriptions,
    ]);
  const { rowCount } = await client.query(
    "UPDATE lessons SET status='cancelled',charged=false,subscription_id=NULL WHERE id=ANY($1::int[])",
    [view.students.map((l) => l.lesson_id)],
  );
  for (const id of subscriptions) await refreshSubscriptionStatus(client, id);
  return {
    cancelled: rowCount,
    subscriptions: view.students.filter((l) => l.subscription).length,
    amount: view.students.reduce((n, l) => n + Number(l.amount), 0),
    recipients: [...new Set(view.students.map((l) => l.student_id))],
  };
}
module.exports = { sessionRows, preview, cancelSession };
