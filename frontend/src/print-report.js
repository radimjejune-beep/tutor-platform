// Print an isolated document. Student-provided strings must only become text nodes.
export function printReport({ name, author, month, fields, stats }) {
  const frame = document.createElement('iframe');
  frame.title = 'Печать отчёта';
  frame.style.cssText =
    'position:fixed;width:1px;height:1px;right:0;bottom:0;border:0;opacity:0;pointer-events:none';
  document.body.append(frame);
  const doc = frame.contentDocument,
    win = frame.contentWindow;
  doc.documentElement.lang = 'ru';
  doc.title = 'Lessonfold — ' + month;
  const style = doc.createElement('style');
  style.textContent =
    '@page{margin:19mm}body{color:#252432;font:12pt/1.5 system-ui}header{font-weight:700;color:#a93749;border-bottom:2px solid;padding-bottom:12pt}h1{font:700 25pt Georgia}h2{font-size:14pt;break-after:avoid;margin:20pt 0 4pt}p{margin:0;white-space:pre-line;overflow-wrap:anywhere}';
  doc.head.append(style);
  function add(tag, text) {
    const n = doc.createElement(tag);
    n.textContent = text;
    doc.body.append(n);
  }
  add('header', ['Lessonfold', author, month].filter(Boolean).join('   ·   '));
  add('h1', name || 'Отчёт за месяц');
  if (stats)
    add(
      'p',
      `Проведено занятий: ${stats.lessons_done}   ·   Сдано работ: ${stats.homework_done} из ${stats.homework_given}`,
    );
  for (const [title, text] of [
    ['Итог месяца', fields.summary],
    ['Что получается', fields.strengths],
    ['Над чем работаем', fields.to_improve],
    ['План на следующий месяц', fields.plan_next],
  ]) {
    if (text?.trim()) {
      add('h2', title);
      add('p', text);
    }
  }
  const cleanup = () => frame.remove();
  win.addEventListener('afterprint', cleanup, { once: true });
  setTimeout(cleanup, 120000);
  win.focus();
  win.print();
}
