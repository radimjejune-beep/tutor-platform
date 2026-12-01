import {useRef,useState} from 'react';
import {api} from '../api';
import {Modal,Field,ErrorBox,DraftNotice,useToast,useSubmit,readDraft,writeDraft,clearDraft,useDraftSave} from '../ui';
import WordPaste from './WordPaste';
import {useSubject} from '../subjects';

const empty = {term:'',translation:'',example:'',context_note:'',source_url:''};
const asText = words => words.map(w=>[w.term,w.translation||'',w.example||''].join('\t')).join('\n');

export default function PersonalWordModal({student,word,tutor=false,onClose,onSaved}) {
  const subject=word?.subject||student.subject,subj=useSubject(subject),toast=useToast();
  const key=`personal-word:${student.id}:${subject}:${word?.id||'new'}`;
  const restored=useRef(readDraft(key));
  const original=Object.fromEntries(Object.keys(empty).map(k=>[k,word?.[k]||'']));
  const [form,setForm]=useState(()=>restored.current?.value?.form||original);
  const [mode,setMode]=useState(()=>word?'one':restored.current?.value?.mode||'one');
  const [words,setWords]=useState(()=>restored.current?.value?.words||[]);
  const snapshot={form,mode,words},dirty=JSON.stringify(form)!==JSON.stringify(original)||words.length>0;
  useDraftSave(key,snapshot,dirty);
  const field=name=>({value:form[name],onChange:e=>setForm({...form,[name]:e.target.value})});
  const close=()=>{if(save.busy)return;if(dirty)writeDraft(key,snapshot);onClose();};
  const save=useSubmit(async()=>{
    writeDraft(key,snapshot);
    const data=Object.fromEntries(Object.entries(form).map(([k,v])=>[k,v.trim()||null]));
    if(word) await (tutor?api.updateWord(word.id,data):api.updateMyWord(word.id,data));
    else {
      if(mode==='one'&&!data.term)throw Error('Запиши слово или выражение');
      if(mode==='bulk'&&(!words.length||words.length>300))throw Error('За раз можно добавить от 1 до 300 карточек');
      const result=await api.addMyWords(student.id,mode==='one'?[data]:words,subject);
      if(mode==='one'&&!result.added)throw Error('Такая карточка уже есть в этом словаре. Найди её через поиск — существующий перевод сохранён.');
      toast(mode==='bulk'?`Добавлено: ${result.added}. Уже были в словаре: ${result.total-result.added}`:'Слово добавлено в твой словарь');
    }
    clearDraft(key);if(word)toast('Карточка сохранена');onSaved();
  });
  return <Modal title={word?'Изменить карточку':subj.isLang?'Добавить в мой словарь':'Добавить свой термин'} onClose={close} wide>
    <form onSubmit={save.submit} className="personal-word-form form"><fieldset className="personal-word-fields" disabled={save.busy}>
      <div className="personal-word-intro"><span className="badge badge-green">{subject}</span><p className="small muted">{word?'Дополняй пример и заметки. Изменённое слово или перевод вернутся в повторение.':'Встретил слово в книге, фильме или разговоре? Запиши его сейчас. Добавишь перевод — сможешь учить вместе с остальными карточками.'}</p></div>
      <DraftNotice at={restored.current?.at}/>
      {!word&&<div className="personal-word-modes" role="group" aria-label="Способ добавления"><button type="button" className={`btn btn-sm ${mode==='one'?'':'btn-secondary'}`} aria-pressed={mode==='one'} onClick={()=>setMode('one')}>Одно слово</button><button type="button" className={`btn btn-sm ${mode==='bulk'?'':'btn-secondary'}`} aria-pressed={mode==='bulk'} onClick={()=>setMode('bulk')}>Вставить список</button></div>}
      {mode==='bulk'?<><WordPaste onWords={setWords} initialText={asText(words)} rows={7} subject={subject}/><p className="small muted">До 300 карточек. Совпадения пропустим; существующие переводы сохранятся.</p></>:<>
        <div className="personal-word-pair"><Field label={subj.isLang?'Слово или выражение':'Термин'}><input className="input" {...field('term')} required maxLength={200} autoComplete="off" placeholder={subject==='Французский язык'?'tout à coup':'to figure out'}/></Field><Field label="Перевод" hint="Можно добавить позже"><input className="input" {...field('translation')} maxLength={300} placeholder="разобраться, понять"/></Field></div>
        <Field label="Пример употребления"><textarea className="textarea" {...field('example')} rows={2} maxLength={1000} placeholder="I finally figured out how it works."/></Field>
        <Field label="Где встретил" hint="Книга, фильм, песня, разговор — то, что поможет вспомнить"><textarea className="textarea" {...field('context_note')} rows={2} maxLength={1200} placeholder="В сериале, когда герои обсуждали план"/></Field>
        <Field label="Ссылка на источник" hint="Необязательно"><input className="input" {...field('source_url')} type="url" maxLength={2000} placeholder="https://…"/></Field>
      </>}
      {save.error&&<div className="alert" role="alert">{save.error}</div>}
      <div className="modal-actions"><button type="button" className="btn btn-secondary" disabled={save.busy} onClick={close}>Закрыть</button><button className="btn" disabled={save.busy||(mode==='bulk'&&(!words.length||words.length>300))}>{save.busy?'Сохраняем…':word?'Сохранить карточку':mode==='bulk'?`Добавить${words.length?` (${words.length})`:''}`:'Сохранить слово'}</button></div>
    </fieldset></form>
  </Modal>;
}
