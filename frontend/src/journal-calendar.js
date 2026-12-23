export function shiftDay(day, step = 1) {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + step);
  return d.toISOString().slice(0, 10);
}
export function journalWeek(day) {
  const d = new Date(day + 'T12:00:00Z'),
    start = shiftDay(day, -((d.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => shiftDay(start, i));
}

// Use the local calendar day, even in the last quarter hour.
export function journalStart(day, now = new Date()) {
  const start = new Date(day + 'T18:00:00');
  if (start.toDateString() === now.toDateString() && now >= start) {
    start.setHours(now.getHours(), now.getMinutes(), 0, 0);
    start.setMinutes(Math.ceil((now.getMinutes() + 1) / 15) * 15);
    if (start.toDateString() !== now.toDateString()) return new Date(day + 'T23:59:00');
  }
  return start;
}
