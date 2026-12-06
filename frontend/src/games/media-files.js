// Only explicitly rendered media belongs inside the exercise. Supplementary
// files remain downloadable, including audio not assigned to any block.
export function embeddedFileIds(item) {
  const ids = new Set();
  const add = value => { const id = Number(value); if (Number.isSafeInteger(id) && id > 0) ids.add(id); };
  const game = value => {
    if (value?.type === 'sheet') for (const block of value.blocks || []) {
      add(block.image); add(block.audio);
      if (block.t === 'listening') for (const option of block.options || []) add(option.image);
    }
    if (value?.type === 'board') { add(value.bg); for (const el of value.elements || []) { add(el.image); add(el.audio); } }
  };
  game(item.game);
  if (item.kind === 'deck') {
    try { for (const slide of JSON.parse(item.html).slides || []) { add(slide.image); game(slide.game); } } catch { /* An invalid deck is handled by its own player. */ }
  }
  return ids;
}
export function supplementaryFiles(item) {
  const used = embeddedFileIds(item);
  return (item.files || []).filter(file => !used.has(Number(file.id)));
}
