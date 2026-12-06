import { useEffect, useId, useRef, useState } from 'react';
import { Modal } from '../ui';
import { sentenceModel, sentenceSource, changeSentence, setSentenceField } from './sentence-model.js';
import './sentence-editor.css';

export default function SentenceEditor({ value = '', onChange, kind = 'gaps', bank = false }) {
  const [model, setModel] = useState(() => sentenceModel(value, kind));
  const [selection, setSelection] = useState(null), [dialog, setDialog] = useState(null), [notice, setNotice] = useState(''), [error, setError] = useState('');
  const area = useRef(null), last = useRef(value), id = useId();
  useEffect(() => { if (value !== last.current) { last.current = value; setModel(sentenceModel(value, kind)); setSelection(null); } }, [value, kind]);
  const commit = next => { const raw = sentenceSource(next, kind); last.current = raw; setModel(next); onChange(raw); };
  const select = () => {
    const el = area.current; if (!el) return;
    let start = el.selectionStart, end = el.selectionEnd;
    const selected = model.text.slice(start, end), leading = selected.length - selected.trimStart().length, trailing = selected.length - selected.trimEnd().length;
    start += leading; end -= trailing;
    setSelection(end > start ? { start, end, text: model.text.slice(start, end) } : null);
  };
  const add = () => {
    if (!selection) { setNotice('Выделите мышью или пальцем нужное слово в полном предложении.'); area.current?.focus(); return; }
    if (model.fields.some(f => selection.start < f.end && selection.end > f.start)) { setNotice('В этом месте уже есть поле. Нажмите на него ниже, чтобы изменить.'); return; }
    setError(''); setDialog({ ...selection, options: kind === 'inline' ? [selection.text, ''] : [selection.text], correct: 0, index: -1 });
  };
  const edit = index => { const field = model.fields[index]; setError(''); setDialog({ ...field, options: [...field.options], index }); };
  const save = () => {
    const options = dialog.options.map(s => s.trim());
    if (options.some(s => !s || s.length > 300 || /[\[\]|\n]/.test(s) || kind === 'inline' && s.includes('*')) || new Set(options).size !== options.length || kind === 'inline' && options.length < 2) { setError('Введите разные непустые варианты, до 300 символов каждый. Служебные скобки и разделители вводить не нужно.'); return; }
    const next = setSentenceField(model, dialog.start, dialog.end, options, dialog.correct, dialog.index);
    if (!next) { setError('Выделение изменилось. Закройте окно и выделите слово снова.'); return; }
    commit(next); setDialog(null); setSelection(null); setNotice(kind === 'inline' ? 'Выбор добавлен. Правильный вариант отмечен.' : bank ? 'Слово добавлено в набор. Ученик увидит пропуск и карточку.' : 'Пропуск добавлен. Выделенное слово сохранено как правильный ответ.');
  };
  const action = kind === 'inline' ? 'Выбор из вариантов' : bank ? 'В набор слов' : 'Сделать пропуск';
  const pieces = []; let at = 0;
  model.fields.forEach((f, i) => { pieces.push(<span key={'text' + i}>{model.text.slice(at, f.start)}</span>, <button key={'field' + i} className="sentence-mark" type="button" aria-label={`Изменить поле ${i + 1}: ${model.text.slice(f.start, f.end)}`} onClick={() => edit(i)}>{kind === 'inline' ? f.options.join(' / ') : `___ ${i + 1}`}</button>); at = f.end; });
  pieces.push(<span key="tail">{model.text.slice(at)}</span>);
  return <div className="sentence-composer">
    <label className="field"><span className="field-label">Полный текст предложения</span><textarea ref={area} className="textarea" rows={4} aria-label="Полный текст предложения" value={model.text} placeholder="Например: She goes to school every day." onSelect={select} onChange={e => { const next = changeSentence(model, e.target.value); if (next.fields.length < model.fields.length) setNotice('Изменённое поле стало обычным текстом. Выделите нужное слово заново.'); commit(next); setSelection(null); }} /></label>
    <div className="sentence-selection"><span>{selection ? `Выделено: «${selection.text.slice(0, 80)}»` : 'Напишите предложение целиком и выделите слово.'}</span><button type="button" className="btn btn-secondary btn-sm" onClick={add}>{action}</button></div>
    {notice && <p className="small muted" role="status">{notice}</p>}
    {model.fields.length > 0 && <div className="sentence-preview"><p className="sentence-caption">Так увидит ученик · нажмите поле, чтобы изменить</p><div className="sentence-preview-text">{pieces}</div>{kind !== 'inline' && bank && <div className="sentence-word-bank" aria-label="Набор слов ученика">{model.fields.map((f, i) => <button type="button" className="chip" key={i} onClick={() => edit(i)}>{f.options[0]}</button>)}</div>}</div>}
    <div className="sentence-field-list">{model.fields.map((f, i) => <div key={i}><span><b>{kind === 'inline' ? 'Выбор' : 'Пропуск'} {i + 1}</b> · {f.options.join(' / ')}</span><button type="button" className="btn btn-quiet btn-sm" onClick={() => edit(i)}>Изменить</button><button type="button" className="btn btn-quiet btn-sm" aria-label={`Вернуть поле ${i + 1} в текст`} onClick={() => { commit({ ...model, fields: model.fields.filter((_, k) => k !== i) }); setNotice('Слово возвращено в обычный текст.'); }}>Вернуть в текст</button></div>)}</div>
    <details className="sentence-raw"><summary>Текстовый режим для готовых заготовок</summary><textarea className="textarea" aria-label="Служебный текст упражнения" rows={3} value={value} onChange={e => { last.current = e.target.value; setModel(sentenceModel(e.target.value, kind)); onChange(e.target.value); }} /></details>
    {dialog && <Modal title={dialog.index >= 0 ? 'Изменить поле' : kind === 'inline' ? 'Добавить выбор в предложении' : bank ? 'Добавить слово в набор' : 'Добавить пропуск'} onClose={() => setDialog(null)}>
      <p>{kind === 'inline' ? 'Добавьте варианты и отметьте один правильный.' : 'Это слово станет правильным ответом. При необходимости измените его.'}</p>
      {dialog.options.map((option, i) => <div className="sentence-dialog-option" key={i}>{kind === 'inline' && <label><input type="radio" name={id + '-correct'} checked={dialog.correct === i} onChange={() => setDialog({ ...dialog, correct: i })} /> Верный</label>}<label className="field"><span className="field-label">{kind === 'inline' ? `Вариант ${i + 1}` : i === 0 ? 'Правильное слово' : `Допустимый ответ ${i + 1}`}</span><input className="input" maxLength={300} autoFocus={i === 0} value={option} onChange={e => setDialog({ ...dialog, options: dialog.options.map((v, k) => k === i ? e.target.value : v) })} /></label></div>)}
      {dialog.options.length < (kind === 'inline' ? 6 : 8) && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog({ ...dialog, options: [...dialog.options, ''] })}>{kind === 'inline' ? 'Ещё вариант' : 'Ещё допустимый ответ'}</button>}
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="btn btn-secondary" onClick={() => setDialog(null)}>Отмена</button><button type="button" className="btn" onClick={save}>{dialog.index >= 0 ? 'Сохранить поле' : bank ? 'Добавить в набор' : 'Добавить поле'}</button></div>
    </Modal>}
  </div>;
}
