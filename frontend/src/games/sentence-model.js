// Visible authoring uses complete sentences. Brackets remain a storage format.
export function sentenceModel(raw = '', kind = 'gaps') {
  let text = '', last = 0; const fields = [];
  const source = String(raw);
  for (const match of source.matchAll(/\[([^\[\]\n]+)\]/g)) {
    text += source.slice(last, match.index);
    const options = match[1].split('|').map(v => v.replace(/^\*/, ''));
    const marked = match[1].split('|').findIndex(v => v.startsWith('*'));
    const correct = kind === 'inline' ? Math.max(0, marked) : 0;
    const shown = options[correct] || options[0] || '';
    fields.push({ start: text.length, end: text.length + shown.length, options, correct });
    text += shown; last = match.index + match[0].length;
  }
  text += source.slice(last);
  return { text, fields };
}
export function sentenceSource(model, kind = 'gaps') {
  let at = 0, value = '';
  for (const f of model.fields) {
    value += model.text.slice(at, f.start) + '[' + f.options.map((v, i) => (kind === 'inline' && i === f.correct ? '*' : '') + v).join('|') + ']';
    at = f.end;
  }
  return value + model.text.slice(at);
}
export function changeSentence(model, text) {
  let a = 0, oldEnd = model.text.length, newEnd = text.length;
  while (a < oldEnd && a < newEnd && model.text[a] === text[a]) a++;
  while (oldEnd > a && newEnd > a && model.text[oldEnd - 1] === text[newEnd - 1]) { oldEnd--; newEnd--; }
  const delta = text.length - model.text.length;
  const fields = model.fields.flatMap(f => {
    if (f.end <= a) return [f];
    if (f.start >= oldEnd) return [{ ...f, start: f.start + delta, end: f.end + delta }];
    return []; // Editing inside a marked answer makes it ordinary text; no hidden stale key.
  });
  return { text, fields };
}
export function setSentenceField(model, start, end, options, correct = 0, editIndex = -1) {
  if (start < 0 || end > model.text.length || start >= end || !options[correct]?.trim()) return null;
  if (model.fields.some((f, i) => i !== editIndex && start < f.end && end > f.start)) return null;
  const shown = options[correct], delta = shown.length - (end - start);
  const fields = model.fields.filter((_, i) => i !== editIndex).map(f => f.start >= end ? { ...f, start: f.start + delta, end: f.end + delta } : f);
  fields.push({ start, end: start + shown.length, options, correct });
  fields.sort((a, b) => a.start - b.start);
  return { text: model.text.slice(0, start) + shown + model.text.slice(end), fields };
}
