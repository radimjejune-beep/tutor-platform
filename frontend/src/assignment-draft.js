const ids = values => [...new Set((values || []).map(Number).filter(id => Number.isSafeInteger(id) && id > 0))];

export function assignmentPresetItems({assignment,presetItems=[],lesson}={}) {
  if(assignment)return ids(assignment.library_item_ids);
  return ids(presetItems.length?presetItems:(lesson?.items||[]).map(item=>item.id));
}

// A draft belongs to one creation intent; a different material or recipient keeps its own form.
export function assignmentDraftKey({assignmentId,lessonId,items=[],students=[],subject=''}={}) {
  if(assignmentId)return `assign:${assignmentId}`;
  if(lessonId)return `assign:new:lesson:${lessonId}`;
  const selection=ids(items),recipients=ids(students).sort((a,b)=>a-b),direction=String(subject||'').trim();
  if(!selection.length&&!recipients.length&&!direction)return 'assign:new';
  return `assign:new:context:${JSON.stringify([selection,recipients,direction])}`;
}
