// Only use student-facing fields to draft a summary. Never concatenate a lesson object.
export function lessonOutline(lesson, desk = {}) {
  const tasks = lesson.items || [];
  const done = tasks.filter((t) => desk.checked?.[t.id]);
  const pending = tasks.filter((t) => !desk.checked?.[t.id]);
  const titles = done.map((i) => i.title?.trim()).filter(Boolean);
  const words = (desk.words || []).filter(Boolean);
  const summary = [
    titles.length ? 'На занятии разобрали: ' + titles.join(', ') : '',
    words.length ? 'Новые слова и понятия: ' + words.join(', ') : '',
  ]
    .filter(Boolean)
    .join('\n');
  return { done, pending, summary };
}
export function stages(minutes) {
  const total = Math.max(3, Math.floor(Number(minutes) || 60));
  const start = Math.max(1, Math.round(total * 0.15)),
    end = Math.max(1, Math.round(total * 0.1));
  return [
    ['Повторение', start],
    ['Практика', total - start - end],
    ['Итоги', end],
  ];
}
export function nextReview(assignments, current, assignment, continuous = true) {
  const queue = assignments
    .filter((a) => !a.archived_at && (continuous || a.id === assignment))
    .flatMap((a) =>
      (a.recipients || [])
        .filter((r) => r.status === 'submitted' && r.homework_id)
        .map((r) => ({ id: r.homework_id, student_name: r.student_name, assignment: a.id, title: a.title })),
    );
  const pos = queue.findIndex((x) => x.id === current);
  return [...queue.slice(pos + 1), ...queue.slice(0, Math.max(0, pos))];
}
export function openings(lessons, week, duration, fromHour, untilHour, now = Date.now()) {
  const length = duration * 60000;
  const busy = lessons
    .filter((l) => l.status !== 'cancelled')
    .map((l) => [Date.parse(l.starts_at), Date.parse(l.starts_at) + l.duration_min * 60000]);
  const slots = [];
  for (let n = 0; n < 7; n++) {
    const day = new Date(week);
    day.setDate(day.getDate() + n);
    const until = day.setHours(untilHour, 0, 0, 0);
    for (let t = day.setHours(fromHour, 0, 0, 0); t + length <= until; t += 30 * 60000)
      if (t >= now && !busy.some(([a, b]) => t < b && t + length > a)) slots.push(new Date(t));
  }
  return slots;
}

export function monthlyDraft(s) {
  const facts = [`Проведено занятий: ${s.lessons_done}.`];
  if (s.homework_given) facts.push(`Сдано домашних работ: ${s.homework_done} из ${s.homework_given}.`);
  if (s.homework_avg_score != null) facts.push(`Средняя оценка за домашние работы — ${s.homework_avg_score}%.`);
  const topics = s.topics_completed || [],
    behind = s.homework_given - s.homework_done;
  return {
    summary: facts.join(' '),
    strengths: topics.length
      ? 'Завершённые темы: ' + topics.slice(0, 6).join(', ')
      : s.homework_given && !behind
        ? 'Все задания месяца сданы.'
        : '',
    to_improve: behind > 0 ? `Осталось сдать работ за этот месяц: ${behind}.` : '',
    plan_next: topics.length
      ? 'Начать с короткого повторения по теме «' + topics.at(-1) + '».'
      : behind > 0
        ? 'Разобрать незаконченные задания на ближайшем занятии.'
        : '',
  };
}

export function paymentIntent(input) {
  const parts = input
    .trim()
    .match(/^(?:оплата|платёж|платеж|оплатил[аи]?)\s+(.+?)\s+([1-9]\d{0,6})\s*(?:₽|руб\.?)?$/iu);
  if (!parts || /\d/.test(parts[1])) return null;
  return { name: parts[1].trim().toLowerCase().replaceAll('ё', 'е'), amount: +parts[2] };
}
