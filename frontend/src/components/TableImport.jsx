import { useMemo, useState } from 'react';
import { Modal, Field, useToast } from '../ui';
import { useSubject } from '../subjects';
import { parseTable, clipboardMatrix, tableFromMatrix, tablePrompt } from '../table-import.js';
import { GrammarContent } from './GrammarContent.jsx';
import './table-import.css';
import SmartSelect from './SmartSelect.jsx';
import { plural } from '../format';

export default function TableImport({ onApply, replace = false, disabled = false, subject: explicitSubject }) {
  const { subject } = useSubject(explicitSubject), toast = useToast();
  const [open, setOpen] = useState(false), [raw, setRaw] = useState(''), [format, setFormat] = useState('auto'), [headers, setHeaders] = useState(true);
  const [topic, setTopic] = useState(''), [level, setLevel] = useState(''), [copied, setCopied] = useState(false), [htmlMatrix, setHtmlMatrix] = useState(null), [clipboardError, setClipboardError] = useState('');
  const prompt = tablePrompt({ subject, topic, level });
  const parsed = useMemo(() => {
    if (!raw.trim() && !htmlMatrix) return null;
    try { return { table: htmlMatrix ? tableFromMatrix(htmlMatrix, headers) : parseTable(raw, { format, firstRowHeader: headers }) }; }
    catch (error) { return { error: error.message }; }
  }, [raw, format, headers, htmlMatrix]);
  const copy = async () => { try { await navigator.clipboard.writeText(prompt); setCopied(true); toast('Промпт скопирован'); } catch { setCopied(false); toast('Выделите текст промпта ниже и скопируйте вручную'); } };
  const apply = () => {
    if (!parsed?.table) return;
    const { detected, ...table } = parsed.table;
    onApply(table); setOpen(false); setRaw(''); setHtmlMatrix(null);
    toast(replace ? 'Таблица заменена. Сохраните запись.' : 'Таблица добавлена. Сохраните запись.');
  };
  return <><button type="button" className="btn btn-secondary btn-sm" disabled={disabled} onClick={() => setOpen(true)}>{replace ? 'Вставить таблицу целиком' : 'Вставить таблицу из текста'}</button>
    {open && <Modal title="Таблица из текста или нейросети" onClose={() => setOpen(false)} wide>
      <p className="muted">Скопируйте таблицу из ChatGPT, Excel или Google Sheets. Сначала проверим её здесь; запись изменится после нажатия кнопки внизу.</p>
      <details className="table-ai-prompt"><summary>Сначала подготовить промпт для нейросети</summary>
        <div className="form-row"><Field label="Тема таблицы"><input className="input" value={topic} maxLength={300} placeholder="Например, личные местоимения" onChange={e => { setTopic(e.target.value); setCopied(false); }} /></Field><Field label="Уровень или класс"><input className="input" value={level} maxLength={80} placeholder="A1 или 7 класс" onChange={e => { setLevel(e.target.value); setCopied(false); }} /></Field></div>
        <textarea className="textarea table-prompt-text" aria-label="Готовый промпт для нейросети" readOnly value={prompt} rows={7} onFocus={e => e.target.select()} />
        <button type="button" className="btn btn-secondary btn-sm" onClick={copy}>{copied ? 'Промпт скопирован' : 'Скопировать промпт'}</button>
        <p className="small muted">Откройте выбранную нейросеть самостоятельно. Платформа никуда не отправляет этот текст. Проверьте точность результата перед выдачей ученику.</p>
      </details>
      <Field label="Вставьте готовую таблицу"><textarea className="textarea table-import-source" aria-label="Текст таблицы для вставки" rows={7} value={raw} placeholder={'Понятие\tПример\nУтверждение\tI am a teacher.\nВопрос\tAre you a teacher?'} onChange={e => { setRaw(e.target.value); setHtmlMatrix(null); setClipboardError(''); }} onPaste={e => {
        try { const matrix = clipboardMatrix(e.clipboardData); if (matrix) { e.preventDefault(); setHtmlMatrix(matrix); setRaw(matrix.map(row => row.join('\t')).join('\n')); setClipboardError(''); } }
        catch (error) { e.preventDefault(); setClipboardError(error.message); }
      }} /></Field>
      <div className="form-row"><Field label="Формат вставки"><SmartSelect className="select" value={format} onChange={e => { setFormat(e.target.value); setHtmlMatrix(null); }}><option value="auto">Определить автоматически</option><option value="markdown">Markdown из ChatGPT</option><option value="tsv">Excel / TSV</option><option value="csv-semicolon">CSV: точка с запятой</option><option value="csv">CSV: запятая</option><option value="json">JSON</option></SmartSelect></Field><label className="check"><input type="checkbox" checked={headers} onChange={e => setHeaders(e.target.checked)} />Первая строка — заголовки</label></div>
      {(clipboardError || parsed?.error) && <p className="alert" role="alert">{clipboardError || parsed.error}</p>}
      {parsed?.table && !clipboardError && <section className="table-import-preview"><h3>Предпросмотр · {parsed.table.rows.length} {plural(parsed.table.rows.length,'строка','строки','строк')}, {parsed.table.headers.length} {plural(parsed.table.headers.length,'столбец','столбца','столбцов')}</h3><GrammarContent blocks={[parsed.table]} /></section>}
      <p className="small muted">До 6 столбцов и 30 строк. {replace ? 'Эта операция заменит только выбранную таблицу.' : 'Таблица появится новым блоком.'} Остальные блоки сохраняются.</p>
      <div className="modal-actions"><button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Отмена</button><button type="button" className="btn" disabled={!parsed?.table || Boolean(clipboardError)} onClick={apply}>{replace ? 'Заменить эту таблицу' : 'Добавить таблицу в запись'}</button></div>
    </Modal>}
  </>;
}
