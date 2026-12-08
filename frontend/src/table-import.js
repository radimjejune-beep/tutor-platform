export const TABLE_LIMITS = { columns: 6, rows: 30, header: 120, cell: 2000 };
const bad = message => { throw Error(message); };
function cells(line) {
  let values = [], value = '', escaped = false, code = false;
  const trimmed = line.trim();
  for (const c of trimmed) {
    if (escaped) { value += c === '|' || c === '\\' ? c : '\\' + c; escaped = false; }
    else if (c === '\\') escaped = true;
    else if (c === '`') { code = !code; }
    else if (c === '|' && !code) { values.push(value.trim()); value = ''; }
    else value += c;
  }
  values.push(value.trim());
  if (trimmed.startsWith('|')) values.shift();
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) values.pop();
  return values.map(v => v.replace(/<br\s*\/?\s*>/gi, '\n').replace(/\*\*([^*]+)\*\*/g, '$1'));
}
function separated(text, delimiter) {
  const rows = []; let row = [], value = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' && (quoted || !value)) {
      if (quoted && text[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (c === delimiter && !quoted) { row.push(value); value = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(value); rows.push(row); row = []; value = '';
    } else value += c;
  }
  if (quoted) bad('Не закрыты кавычки в CSV/TSV. Скопируйте таблицу целиком.');
  row.push(value); rows.push(row);
  return rows.filter(r => r.some(v => v.trim()));
}
const primitive = value => typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null;
export function tableMatrix(raw, format = 'auto') {
  let text = String(raw || '').replace(/^\uFEFF/, '').replace(/^[\r\n]+|[\r\n]+$/g, '');
  if (!text.trim()) bad('Вставьте таблицу или скопированные ячейки.');
  if (text.length > 100000) bad('Таблица слишком большая. Разделите её на несколько частей.');
  text = text.replace(/^```(?:markdown|md|tsv|csv|json)?\s*\n/i, '').replace(/\n```\s*$/, '');
  if (format === 'json' || format === 'auto' && /^[\[{]/.test(text)) {
    let parsed; try { parsed = JSON.parse(text); } catch { bad('JSON не прочитан. Проверьте скобки или выберите другой формат.'); }
    const matrix = Array.isArray(parsed) ? parsed : parsed && Array.isArray(parsed.headers) && Array.isArray(parsed.rows) ? [parsed.headers, ...parsed.rows] : null;
    if (!matrix || !matrix.every(row => Array.isArray(row) && row.every(primitive))) bad('Нужен массив строк или объект с headers и rows.');
    return { matrix: matrix.map(r => r.map(v => v === null ? '' : String(v))), format: 'JSON' };
  }
  const lines = text.split(/\r?\n/), separator = row => row.length > 0 && row.every(cell => /^:?-{3,}:?$/.test(cell.replace(/\s/g, '')));
  const mark = lines.findIndex((line, i) => i > 0 && line.includes('|') && separator(cells(line)));
  if (format === 'markdown' || format === 'auto' && mark > 0) {
    if (mark < 1) bad('Нужна Markdown-таблица с заголовками и строкой разделителей --- .');
    const matrix = [cells(lines[mark - 1])];
    for (const line of lines.slice(mark + 1)) { if (!line.trim() || !line.includes('|')) break; matrix.push(cells(line)); }
    return { matrix, format: 'Markdown' };
  }
  const delimiter = format === 'tsv' || format === 'auto' && text.includes('\t') ? '\t' : format === 'csv-semicolon' || format === 'auto' && text.split('\n')[0].includes(';') ? ';' : ',';
  if (format === 'auto' && !text.includes(delimiter)) bad('Не нашли столбцы. Скопируйте ячейки таблицы или используйте готовый промпт.');
  return { matrix: separated(text, delimiter), format: delimiter === '\t' ? 'Excel / TSV' : 'CSV' };
}
export function tableFromMatrix(matrix, firstRowHeader = true) {
  if (!Array.isArray(matrix) || !matrix.length || !matrix.every(r => Array.isArray(r) && r.every(primitive))) bad('Не удалось прочитать строки таблицы.');
  const values = matrix.map(row => row.map(v => v === null ? '' : String(v))), width = Math.max(...values.map(r => r.length));
  if (!width || width > TABLE_LIMITS.columns) bad('В одной таблице может быть от 1 до 6 столбцов. Разделите таблицу.');
  if (values.some(row => row.length !== width)) bad('В строках разное число столбцов. Исправьте таблицу перед вставкой.');
  const headers = firstRowHeader ? values[0].map(v => v.trim()) : values[0].map((_, i) => 'Столбец ' + (i + 1));
  const rows = firstRowHeader ? values.slice(1) : values;
  if (!rows.length || rows.length > TABLE_LIMITS.rows) bad('Нужно от 1 до 30 строк данных. Разделите большую таблицу.');
  if (headers.some(v => !v || v.length > TABLE_LIMITS.header)) bad('Заполните заголовки: до 120 символов каждый.');
  if (rows.some(row => row.some(v => v.length > TABLE_LIMITS.cell))) bad('В ячейке больше 2000 символов. Сократите текст.');
  return { type: 'table', headers, rows };
}
export function parseTable(raw, options = {}) {
  const result = tableMatrix(raw, options.format || 'auto');
  return { ...tableFromMatrix(result.matrix, options.firstRowHeader !== false), detected: result.format };
}
export function pasteCells(table, matrix, row, column) {
  const width = Math.max(table.headers.length, column + Math.max(...matrix.map(r => r.length))), height = Math.max(table.rows.length, row + matrix.length);
  if (width > 6 || height > 30) bad('Вставка выходит за пределы 6 столбцов или 30 строк. Используйте отдельную таблицу.');
  if (matrix.some(r => r.some(v => String(v).length > 2000))) bad('В ячейке больше 2000 символов.');
  const headers = Array.from({ length: width }, (_, i) => table.headers[i] || 'Столбец ' + (i + 1));
  const rows = Array.from({ length: height }, (_, i) => Array.from({ length: width }, (_, j) => table.rows[i]?.[j] || ''));
  matrix.forEach((r, i) => r.forEach((value, j) => { rows[row + i][column + j] = String(value); }));
  return { type: 'table', headers, rows };
}
export function clipboardMatrix(clipboard) {
  const source = clipboard.getData('text/html');
  if (source && typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(source, 'text/html'), table = doc.querySelector('table');
    if (table) {
      if (table.querySelector('table')) bad('Вложенные таблицы не поддерживаются. Скопируйте одну обычную таблицу.');
      table.querySelectorAll('br').forEach(n => n.replaceWith(doc.createTextNode('\n')));
      table.querySelectorAll('script,style,iframe,object').forEach(n => n.remove());
      if (table.querySelector('[rowspan]:not([rowspan="1"]),[colspan]:not([colspan="1"])')) bad('Сначала разделите объединённые ячейки таблицы.');
      return [...table.rows].map(row => [...row.cells].map(cell => cell.innerText || cell.textContent || ''));
    }
  }
  const text = clipboard.getData('text/plain');
  return text.includes('\t') || /\|\s*:?-{3,}/.test(text) ? tableMatrix(text).matrix : null;
}
export function tablePrompt({ subject = '', topic = '', level = '' } = {}) {
  return `Составь оригинальную учебную таблицу для преподавателя.\nПредмет: ${subject || '[укажите предмет]'}.\nТема: ${topic || '[укажите тему]'}.\nУровень или класс: ${level || '[укажите уровень]'}.\n\nВерни только одну таблицу Markdown: строка заголовков, строка разделителей и строки данных. От 2 до 4 столбцов, не более 20 строк. Короткие понятные заголовки, объяснения на русском, примеры по теме с переводом или пояснением. По возможности добавь типичную ошибку и правильный вариант. Не используй объединённые ячейки, HTML, вложенные таблицы и блок кода. Вертикальную черту внутри ячейки экранируй: \\|. Не копируй текст учебников. Не включай имена, контакты или работы реальных учеников. Перед использованием преподаватель проверит точность материала.`;
}
