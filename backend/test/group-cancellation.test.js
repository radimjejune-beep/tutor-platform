// Real HTTP requests and real PostgreSQL. Only an explicitly supplied disposable TEST_DATABASE_URL is used.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');

test('group lesson adjustments', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.JWT_SECRET = 'audit-only-secret-not-for-production-123456789';
  const express = require('express');
  const { query, pool } = require('../src/db');
  const auth = require('../src/middleware/auth');
  await require('../src/services/migrate').migrate({ log: () => {} });
  await require('../src/services/schema').ensureAll();
  const app = express();
  app.use(express.json());
  app.use(auth.authenticate, auth.requirePasswordChanged);
  app.use('/coaching', require('../src/routes/coaching'));
  app.use('/progress', require('../src/routes/progress'));
  app.use('/vocab', require('../src/routes/vocab'));
  app.use('/groups', require('../src/routes/groups'));
  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: err.message }));
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(async () => {
    await new Promise((r) => server.close(r));
    await pool.end();
  });
  const request = async (method, path, user, body) => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(user ? { Authorization: `Bearer ${typeof user === 'string' ? user : auth.signToken(user)}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: r.status, body: await r.json() };
  };
  const tutor = async () =>
    (
      await query(
        `INSERT INTO users (role, login, full_name, password_hash, plan)
    VALUES ('tutor', $1, 'Audit tutor', 'hash', 'start') RETURNING *`,
        [`audit_${crypto.randomUUID()}`],
      )
    ).rows[0];
  const student = async (u, extra = '') =>
    (
      await query(
        `INSERT INTO students (tutor_id, full_name ${extra ? ', ' + extra : ''}) VALUES ($1, 'Audit student' ${extra ? ', TRUE' : ''}) RETURNING *`,
        [u.id],
      )
    ).rows[0];

  const u = await tutor(),
    other = await tutor();
  const gid = (await query("INSERT INTO groups (tutor_id,name) VALUES($1,'Morning') RETURNING id", [u.id]))
    .rows[0].id;
  const at = new Date(Date.now() - 42 * 86400000).toISOString();
  const path = '/groups/' + gid + '/lessons/';
  const preview = (who = u) => request('GET', path + 'session?starts_at=' + encodeURIComponent(at), who);
  const cancel = (revision, who = u) => request('POST', path + 'cancel', who, { starts_at: at, revision });
  const roster = await Promise.all(Array.from({ length: 5 }, () => student(u)));
  const sid = (
    await query(
      "INSERT INTO subscriptions(student_id,title,lessons_total,price_total,starts_on,status) VALUES ($1,'Trial',1,700,CURRENT_DATE-60,'finished') RETURNING id",
      [roster[0].id],
    )
  ).rows[0].id;
  await t.test('teaching notes are private, revision checked and isolated by direction', async () => {
    const studentId = roster[0].id;
    await require('../src/learning/study-subjects').add(studentId, u.id, 'Французский язык');
    const base = '/coaching/students/' + studentId + '/teaching-notes';
    const url = base + '?subject=' + encodeURIComponent('Французский язык');
    const body = { goal: 'Oral', interests: 'Cinema', difficulties: 'Sounds', revision: 0 };
    const r = await request('PUT', url, u, body);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal((await request('PUT', url, u, body)).status, 409);
    assert.equal((await request('GET', url, u)).body.goal, body.goal);
    assert.equal((await request('GET', base, u)).body.goal, '');
    assert.equal((await request('GET', url, other)).status, 404);
    for (const role of ['student', 'parent']) {
      const child = (
        await query(
          "INSERT INTO users(role,login,full_name,password_hash,tutor_id) VALUES($1,$2,'test','hash',$3) RETURNING *",
          [role, crypto.randomUUID(), u.id],
        )
      ).rows[0];
      assert.equal((await request('GET', url, child)).status, 403);
      assert.equal((await request('PUT', url, child, body)).status, 403);
    }
    const add = {
      student_id: studentId,
      subject: 'Французский язык',
      items: [{ term: 'lire', translation: 'читать' }],
    };
    assert.equal((await request('POST', '/vocab', u, add)).status, 201);
    await query('UPDATE vocab_items SET box=3 WHERE student_id=$1', [studentId]);
    assert.equal((await request('POST', '/vocab', u, { ...add, repeat_mistake: true })).status, 201);
    const cards = (await query('SELECT box FROM vocab_items WHERE student_id=$1', [studentId])).rows;
    assert.deepEqual(cards, [{ box: 0 }]);
  });
  await t.test(
    'clearing one report field does not resurrect the original or erase omitted fields',
    async () => {
      const save = (fields) =>
        request('PUT', '/progress/reports', u, { student_id: roster[0].id, month: '2026-08', ...fields });
      const r = await save({ summary: 'One', strengths: 'Two' });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const cleared = await save({ strengths: null });
      assert.equal(cleared.body.strengths, null);
      assert.equal(cleared.body.summary, 'One');
    },
  );
  const states = ['done', 'missed', 'cancelled_late', 'scheduled', 'cancelled'];
  for (const [i, s] of roster.entries()) {
    await query(
      "INSERT INTO lessons(group_id,student_id,starts_at,duration_min,status,charged,price,subscription_id,summary) VALUES ($1,$2,$3,60,$4,$5,700,$6,'Intro')",
      [gid, s.id, at, states[i], i < 3, i === 0 ? sid : null],
    );
  }
  await query("INSERT INTO lessons(group_id,student_id,starts_at) VALUES ($1,$2,NOW()+INTERVAL '1 day')", [
    gid,
    roster[0].id,
  ]);
  const hourly=roster[1].id;
  const bill=()=>require('../src/services/billing').studentFinance({query},hourly);
  await query('INSERT INTO payments(student_id,amount) VALUES ($1,800)',[hourly]);
  const task=(await query("INSERT INTO assignments(tutor_id,title) VALUES ($1,'Review') RETURNING id",[u.id])).rows[0];
  await query('INSERT INTO homework(student_id,assignment_id,lesson_id) SELECT $1,$2,id FROM lessons WHERE student_id=$1',[hourly,task.id]);
  const group = await request('GET', '/groups/' + gid, u);
  assert.equal(group.status, 200, JSON.stringify(group.body));
  assert.equal(group.body.lessons.length, 2);
  const p = await preview();
  assert.equal(p.status, 200, JSON.stringify(p.body));
  assert.equal(p.body.students.length, 4);
  assert.equal(p.body.students[0].subscription, true);
  assert.equal((await preview(other)).status, 404);
  assert.equal((await cancel(p.body.revision, other)).status, 404);
  assert.equal((await cancel()).status, 409);
  await query("UPDATE lessons SET price=800 WHERE group_id=$1 AND status='missed'", [gid]);
  assert.equal((await cancel(p.body.revision)).status, 409);
  const { revision } = (await preview()).body;
  assert.equal((await bill()).balance,0);
  const pair = await Promise.all([cancel(revision), cancel(revision)]);
  assert.deepEqual(
    pair.map((x) => x.status),
    [200, 200],
    JSON.stringify(pair),
  );
  assert.deepEqual(pair.map((x) => x.body.cancelled).sort(), [0, 4]);
  const result = pair.find((x) => x.body.cancelled).body;
  assert.equal((await bill()).balance,800);
  assert.equal((await query('SELECT lesson_id FROM homework WHERE assignment_id=$1 AND lesson_id IS NOT NULL',[task.id])).rowCount,1);
  assert.equal(result.amount, 1500);
  assert.equal(result.subscriptions, 1);
  assert.equal((await query('SELECT status FROM subscriptions WHERE id=$1', [sid])).rows[0].status, 'active');
  assert.equal(
    (
      await query(
        "SELECT id FROM lessons WHERE group_id=$1 AND status='cancelled' AND NOT charged AND subscription_id IS NULL AND summary='Intro'",
        [gid],
      )
    ).rowCount,
    5,
  );
  assert.equal((await request('GET', '/groups/' + gid, u)).body.lessons.length, 1);
  assert.equal((await request('POST', path + 'finish', u, { starts_at: at, attendance: {} })).status, 409);
});
