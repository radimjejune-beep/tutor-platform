import test from 'node:test';
import assert from 'node:assert/strict';
import { lessonOutline, monthlyDraft, nextReview, paymentIntent, openings, stages } from '../src/workday.js';

test('only explicitly completed public titles and terms enter the lesson draft', () => {
  const lesson = {
    items: [
      { id: 7, title: 'Speaking', notes: 'secret' },
      { id: 8, title: 'Writing' },
    ],
    private_notes: 'secret',
  };
  const r = lessonOutline(lesson, { checked: { 7: true, 9: true }, words: ['bonjour'], note: 'secret' });
  assert.equal(r.summary, 'На занятии разобрали: Speaking\nНовые слова и понятия: bonjour');
  assert.deepEqual(
    r.pending.map((t) => t.id),
    [8],
  );
  assert.equal(lessonOutline(lesson).summary, '');
  for (let min = 15; min <= 240; min += 5)
    assert.equal(
      stages(min).reduce((n, [, t]) => n + t, 0),
      min,
    );
});
test('checking queue can cross assignments, skip and wrap, excludes archived, checked and current submissions', () => {
  const recipient = (n, status = 'submitted') => ({ homework_id: n, status });
  const a = [
    { id: 1, recipients: [recipient(1), recipient(2), recipient(5, 'checked')] },
    { id: 2, recipients: [recipient(3)] },
    { id: 3, archived_at: 'today', recipients: [recipient(4)] },
  ];
  assert.deepEqual(
    nextReview(a, 2, 1).map((x) => x.id),
    [3, 1],
  );
  assert.deepEqual(
    nextReview(a, 2, 1, false).map((x) => x.id),
    [1],
  );
  assert.equal(nextReview(a, 1, 1)[0].assignment, 1);
});
test('openings respect boundaries, overnight lessons, groups, past times and cancellation', () => {
  const week = new Date(2026, 10, 2);
  const entry = (hour, duration_min, status) => ({
    starts_at: new Date(2026, 10, 2, hour).toISOString(),
    duration_min,
    status,
  });
  const slots = openings(
    [entry(-1, 120, 'scheduled'), entry(2, 60, 'scheduled'), entry(3, 60, 'cancelled')],
    week,
    60,
    0,
    4,
    +week,
  );
  assert.deepEqual(
    slots.filter((t) => t.getDate() === 2).map((t) => t.getHours()),
    [1, 3],
  );
  assert.deepEqual(openings([], week, 60, 0, 4, +week + 8 * 86400000), []);
});
test('monthly report distinguishes no grade from zero, does not invent skills', () => {
  const s = { lessons_done: 0, homework_given: 0, homework_done: 0, homework_avg_score: null };
  assert.deepEqual(monthlyDraft(s), {
    summary: 'Проведено занятий: 0.',
    strengths: '',
    plan_next: '',
    to_improve: '',
  });
  assert.match(monthlyDraft({ ...s, homework_given: 1, homework_avg_score: 0 }).summary, /0%/);
});
test('command accepts name and amount, rejects incomplete or ambiguous amounts', () => {
  assert.deepEqual(paymentIntent('Оплата Семён 1500 ₽'), { name: 'семен', amount: 1500 });
  for (const text of [
    'оплата 800',
    'оплата Аня 0',
    'оплата Аня 15 00',
    'оплата Аня -123',
    'Анна 100',
    'оплата Аня 12.20',
  ])
    assert.equal(paymentIntent(text), null);
});
