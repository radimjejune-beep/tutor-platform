// Card identity is independent of its text: repeated words remain separate cards.
export function moveBefore(order, id, before = null) {
  if (id === before) return [...order];
  const next = order.filter(x => x !== id);
  const at = before === null ? -1 : next.indexOf(before);
  next.splice(at < 0 ? next.length : at, 0, id);
  return next;
}
export function placeBankCard(slots, id, destination) {
  if (!Number.isInteger(destination) || destination < 0 || destination >= slots.length) return [...slots];
  return slots.map((value, i) => i === destination ? id : value === id ? null : value);
}
export function connectPair(pairs, left, right) {
  const next = Object.fromEntries(Object.entries(pairs).filter(([key, value]) => Number(key) !== left && value !== right));
  next[left] = right;
  return next;
}
