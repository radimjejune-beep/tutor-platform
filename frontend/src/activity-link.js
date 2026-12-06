const letters = { а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ё:'yo',ж:'zh',з:'z',и:'i',й:'y',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'kh',ц:'ts',ч:'ch',ш:'sh',щ:'shch',ъ:'',ы:'y',ь:'',э:'e',ю:'yu',я:'ya' };
export function activitySlug(title) {
  return [...String(title || '').toLowerCase()].map(c => letters[c] ?? c).join('').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80).replace(/-$/g, '') || 'uprazhnenie';
}
export function activityUrl(token, title = '', location = globalThis.location) {
  return `${location.origin}${location.pathname}#/activity/${encodeURIComponent(token)}/${activitySlug(title)}`;
}
export function activityEmbed(token, title, location) {
  // Both src and title are escaped for HTML attributes; titles can contain quotes.
  const escape = value => String(value).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  return `<iframe src="${escape(activityUrl(token, title, location))}?embed=1" title="${escape(title || 'Упражнение Lessonfold')}" width="100%" height="720" style="border:0" allow="fullscreen" referrerpolicy="no-referrer"></iframe>`;
}
