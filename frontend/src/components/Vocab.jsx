import PersonalWordModal from './PersonalWordModal';
// components/Vocab.jsx — личный словарь: карточки с интервальным повторением, список слов, добавление
import { MathText } from './MathText';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { Modal, Field, useSubmit, useToast, Icon, Empty, Spinner, ErrorBox } from '../ui';
import { shortDate, todayISO, plural } from '../format';
import { useSubject } from '../subjects';
import WordPaste from './WordPaste';
import { Ipa } from './VoiceUi';

// Озвучка: британская запись диктора для слов, лучший британский голос для фраз (см. voice.js)
export { speak, canSpeak, setSpeechLang } from '../voice';
import { speak, canSpeak } from '../voice';

export const wordsWord = (n, forms = ['слово', 'слова', 'слов']) => `${n} ${plural(n, ...forms)}`;
const SOURCE = { tutor: 'от преподавателя', unit: 'из юнита', mistake: 'из ошибок', set: 'из набора', self: 'своя карточка' };

// Коробка 0–5 точками: сколько раз подряд вспомнил
export function BoxDots({ box }) {
  return (
    <span className="box-dots" role="img" aria-label={`Уровень ${box} из 5`}>
      {[1, 2, 3, 4, 5].map((i) => <i key={i} className={i <= box ? 'on' : ''} />)}
    </span>
  );
}

// ------------------------------------------------------------
// Сессия повторения: карточка → перевернуть → «знаю» / «ещё учу»
// «Ещё учу» возвращает карточку в конец сессии, пока не вспомнит
// ------------------------------------------------------------
export function FlashSession({ studentId, subject, onDone }) {
  const [deck, setDeck] = useState(null);
  const [loadError,setLoadError]=useState(''),[attempt,setAttempt]=useState(0),[saving,setSaving]=useState(false),[saveError,setSaveError]=useState('');
  const savingRef=useRef(false);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [dir, setDir] = useState('en'); // en: слово → перевод, ru: перевод → слово
  const subj = useSubject(subject);
  const [stats, setStats] = useState({ known: 0, again: 0 });
  const toast = useToast();

  useEffect(() => {
    let active=true;setDeck(null);setLoadError('');setI(0);setFlipped(false);setStats({known:0,again:0});
    api.vocabDue(studentId,40,subject).then(words=>{if(active)setDeck(words);}).catch(error=>{if(active)setLoadError(error.message);});
    return()=>{active=false;};
  }, [studentId,subject,attempt]);

  const w = deck?.[i];
  useEffect(() => {
    if (w && dir === 'en') speak(w.term);
  }, [w, dir]);

  if(loadError)return <ErrorBox error={loadError} onRetry={()=>setAttempt(x=>x+1)}/>;
  if (!deck) return <Spinner />;
  if (!deck.length) return <Empty title="На сегодня всё повторено">Новые появятся завтра или после следующего задания.</Empty>;

  if (i >= deck.length) {
    return (
      <div className="flash-done">
        <div className="serif flash-big">Готово</div>
        <p className="muted">
          {stats.again ? `С первого раза: ${stats.known}. Повторили ещё раз: ${stats.again}.` : 'Всё с первого раза.'}{' '}
          Следующее повторение сайт назначит сам.
        </p>
        <button className="btn" onClick={onDone}>Закрыть</button>
      </div>
    );
  }

  const answer = async (known) => {
    if(savingRef.current)return;savingRef.current=true;setSaving(true);setSaveError('');
    try {
      const first=!w.repeat;
      if(first)await api.reviewWord(w.id,known);
      if(first)setStats(value=>({...value,[known?'known':'again']:value[known?'known':'again']+1}));
      if(!known)setDeck(value=>[...value,{...w,repeat:true}]);
      setFlipped(false);setI(value=>value+1);
    }catch(error){setSaveError(error.message);}finally{savingRef.current=false;setSaving(false);}
  };

  // Слово без перевода (из ошибки): в режиме RU → EN показываем предложение с пропуском
  const gapped = w.example && w.example.toLowerCase().includes(w.term.toLowerCase())
    ? w.example.replace(new RegExp(w.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '___')
    : null;
  const front = dir === 'en' ? w.term : w.translation || gapped || w.term;
  const back = dir === 'en' ? w.translation || w.term : w.term;

  return (
    <div className="flash">
      <div className="row-between">
        <span className="meta-label">{Math.min(i + 1, deck.length)} / {deck.length}</span>
        <div className="seg seg-quiet">
          <button className={dir === 'en' ? 'on' : ''} onClick={() => { setDir('en'); setFlipped(false); }}>{subj.dirs[0]}</button>
          <button className={dir === 'ru' ? 'on' : ''} onClick={() => { setDir('ru'); setFlipped(false); }}>{subj.dirs[1]}</button>
        </div>
      </div>
      <div className="bar" style={{ marginTop: 10 }}><span style={{ width: `${(i / deck.length) * 100}%` }} /></div>

      <button className={`flash-card ${flipped ? 'flipped' : ''}`} onClick={() => { setFlipped(!flipped); if (!flipped && dir === 'ru') speak(w.term); }}>
        <span className="flash-inner">
          <span className="flash-face">
            <span className="serif flash-big" style={front.length > 36 ? { fontSize: 26 } : undefined}><MathText>{front}</MathText></span>
            {dir === 'en' && <Ipa text={w.term} />}
            <span className="small muted">{w.source === 'mistake' ? 'было с ошибкой · ' : ''}нажмите, чтобы перевернуть</span>
          </span>
          <span className="flash-face flash-back">
            <span className="serif flash-big"><MathText>{back}</MathText></span>
            {dir === 'ru' && <Ipa text={w.term} />}
            {w.example && <span className="flash-example">{w.example}</span>}
          </span>
        </span>
      </button>

      {saveError&&<div className="alert" role="alert">Ответ не сохранён: {saveError}. Можно повторить ответ на эту карточку.</div>}
      <div className="flash-actions">
        {canSpeak() ? <button className="btn btn-quiet btn-sm" onClick={() => speak(w.term, w.example)}><Icon name="sound" /> Послушать</button> : <span />}
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn btn-secondary" disabled={saving} onClick={() => answer(false)}>Ещё учу</button>
          <button type="button" className="btn" disabled={saving} onClick={() => answer(true)}>{saving?'Сохраняем…':'Знаю'}</button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------
// Список слов
// ------------------------------------------------------------
export function VocabList({ items, tutor, allowSelfEdit=true, onChanged }) {
  const toast=useToast(),[filter,setFilter]=useState('all'),[search,setSearch]=useState(''),[editing,setEditing]=useState(null),today=todayISO();
  const shown=useMemo(()=>items.filter(word=>
    (filter==='due'?word.due_on<=today&&(word.source!=='self'||word.translation):filter==='mistake'?word.source==='mistake':filter==='learned'?word.box>=4:filter==='self'?word.source==='self':true)&&
    (!search.trim()||[word.term,word.translation,word.example,word.context_note].filter(Boolean).join(' ').toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))),[items,filter,search,today]);
  const act=fn=>async()=>{try{await fn();onChanged();}catch(error){toast(error.message,'error');}};
  const remove=word=>{if(!window.confirm(`Удалить карточку «${word.term}» и её историю повторений?`))return;return act(()=>tutor?api.deleteWord(word.id):api.deleteMyWord(word.id))();};
  if(!items.length)return null;
  return <>
    <div className="vocab-toolbar"><input type="search" className="input vocab-search" aria-label="Поиск в словаре" placeholder="Слово, перевод или заметка…" value={search} onChange={event=>setSearch(event.target.value)}/><div className="vocab-filter-buttons" role="group" aria-label="Фильтр словаря">
      {[['all','Все'],['self',tutor?'Слова ученика':'Свои слова'],['due','На сегодня'],['mistake','Из ошибок'],['learned','Выучены']].map(([key,label])=><button type="button" key={key} className={`btn btn-sm ${filter===key?'':'btn-secondary'}`} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}
    </div></div>
    <table className="vocab-table"><caption className="sr-only">Словарь: слово, перевод и прогресс повторения</caption><thead className="sr-only"><tr>{['Озвучка','Слово и контекст','Перевод','Повторение','Действия'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead><tbody>{shown.map(word=><tr key={word.id}>
      <td>{canSpeak()&&<button type="button" className="icon-btn" aria-label={`Послушать: ${word.term}`} onClick={()=>speak(word.term)}><Icon name="sound" size={16}/></button>}</td>
      <td className="vocab-term"><span className="serif"><MathText>{word.term}</MathText></span><span className="vocab-source">{word.source==='self'&&tutor?'добавлено учеником':SOURCE[word.source]||'карточка'}</span>
        {word.translation&&<span className="vocab-tr-sm"><MathText>{word.translation}</MathText></span>}
        {!word.translation&&word.source==='self'&&<span className="small muted vocab-note">Добавь перевод для тренировки</span>}
        {word.example&&<span className="small muted vocab-example">{word.example}</span>}
        {word.context_note&&<span className="small muted vocab-note">Где встретил: {word.context_note}</span>}
        {word.source_url&&<a className="small vocab-source-link" href={word.source_url} target="_blank" rel="noopener noreferrer" aria-label={`Источник: ${word.term}`}>Открыть источник ↗</a>}
      </td>
      <td className="vocab-tr">{word.translation||<span className="muted">пока нет</span>}</td>
      <td className="vocab-meta"><BoxDots box={word.box}/><span className="small muted">{word.source==='self'&&!word.translation?'ожидает перевода':word.due_on<=today?'сегодня':shortDate(word.due_on)}</span></td>
      <td className="vocab-actions">
        {(tutor||(allowSelfEdit&&word.can_edit_self))&&<button type="button" className="icon-btn" aria-label={`Изменить: ${word.term}`} onClick={()=>setEditing(word)}><Icon name="edit" size={16}/></button>}
        {tutor&&word.box>0&&<button type="button" className="icon-btn" aria-label={`Повторить заново: ${word.term}`} onClick={act(()=>api.updateWord(word.id,{reset:true}))}><Icon name="back" size={16}/></button>}
        {(tutor||(allowSelfEdit&&word.can_edit_self))&&<button type="button" className="icon-btn" aria-label={`Удалить: ${word.term}`} onClick={()=>remove(word)}><Icon name="trash" size={16}/></button>}
      </td>
    </tr>)}</tbody></table>
    {!shown.length&&<p className="muted small">По этому запросу слов пока нет. Измени поиск или фильтр.</p>}
    {editing&&<PersonalWordModal student={{id:editing.student_id,subject:editing.subject}} word={editing} tutor={tutor} onClose={()=>setEditing(null)} onSaved={()=>{setEditing(null);onChanged();}}/>}
  </>;
}

// Статистика словаря строкой
export function VocabStats({ stats }) {
  return (
    <div className="vocab-stats">
      <div><b className="serif">{stats.due}</b><span>на сегодня</span></div>
      <div><b className="serif">{stats.total}</b><span>всего</span></div>
      <div><b className="serif">{stats.learned}</b><span>выучено</span></div>
      <div><b className="serif">{stats.from_mistakes}</b><span>из ошибок</span></div>
    </div>
  );
}

// ------------------------------------------------------------
// Добавить слова списком: «слово — перевод — пример», по одному на строку
// ------------------------------------------------------------
export function parseWordLines(text) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [term, translation, ...rest] = line.split(/\s+[—–-]\s+|\t|;/).map((x) => x.trim());
      return { term, translation: translation || null, example: rest.join(' ').trim() || null };
    })
    .filter((w) => w.term);
}

export function AddWordsModal({ studentId, subject, onClose, onSaved }) {
  const toast = useToast();
  const subj = useSubject(subject);
  const [words, setWords] = useState([]);
  const save = useSubmit(async () => {
    if (!words.length) throw new Error('Добавьте хотя бы одну строку');
    if (words.length > 300) throw new Error('За раз можно добавить до 300 карточек');
    const r = await api.addWords(studentId, words,subject);
    toast(r.added === r.total ? `Добавлено: ${r.added}` : `Добавлено: ${r.added}, остальные уже были`);
    onSaved();
  });
  return (
    <Modal title={subj.isLang ? 'Добавить слова' : 'Добавить термины'} onClose={onClose} wide>
      <form className="form" onSubmit={save.submit}>
        <div className="small muted">{subj.addHint}. Можно вставить две колонки из Word или Excel.</div>
        <WordPaste onWords={(w) => setWords(w)} autoFocus subject={subject} />
        {save.error && <div className="alert">{save.error}</div>}
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Отмена</button>
          <button className="btn" disabled={save.busy || !words.length}>{save.busy ? 'Сохраняем…' : `Добавить${words.length ? ` (${words.length})` : ''}`}</button>
        </div>
      </form>
    </Modal>
  );
}
