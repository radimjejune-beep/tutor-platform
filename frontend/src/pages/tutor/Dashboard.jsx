import { readWorkspace } from '../../workspace-state';
import { hasBank } from '../../subjects';
import { grammarLanguage } from '../../subject-workspace.js';
import { journalStart } from '../../journal-calendar.js';
import AttentionQueue from '../../components/AttentionQueue.jsx';
import TeacherJournal from '../../components/TeacherJournal';
// pages/tutor/Dashboard.jsx — главная преподавателя: сегодня и «требует внимания»
import { DailyMethodTip } from '../Method';
import { useState } from 'react';
import { api } from '../../api';
import { Modal,useLoad, Spinner, ErrorBox, Icon, Link } from '../../ui';
import { LessonModal, NewLessonModal } from './modals';
import BookingRequests from '../../components/BookingRequests';
import { TutorAnnouncements } from '../../components/Announcements';
import { LeagueBoard } from '../../components/Motivation';
import { useAuth } from '../../auth';
import { dayMonth, weekday, cap, rub, monthName, todayISO } from '../../format';


// Первые шаги: показывается новому преподавателю, пока не пройдены все шаги (можно скрыть)
// Пример: два ученика с занятиями, домашкой и оплатами, чтобы увидеть платформу в работе
function DemoBanner({ demo, onChange }) {
  const [busy, setBusy] = useState(false);
  if (!demo.data?.active) return null;
  const remove = async () => {
    if (!window.confirm('Удалить пример? Анна и Миша пропадут вместе с занятиями, заданием и оплатами. Ваши ученики не пострадают.')) return;
    setBusy(true);
    try { await api.demoDelete(); onChange(); } finally { setBusy(false); }
  };
  return (
    <div className="demo-banner">
      <Icon name="star" size={18} />
      <div><b>В кабинете пример.</b> Анна и Миша не настоящие: посмотрите расписание, задания, оплаты и карточки учеников. Когда разберётесь, удалите пример одной кнопкой.</div>
      <button className="btn btn-secondary btn-sm" disabled={busy} onClick={remove}>{busy ? 'Удаляем…' : 'Удалить пример'}</button>
    </div>
  );
}

function Onboarding({ demo, onDemo }) {
  const ob = useLoad(() => api.onboarding().catch(() => null), []);
  const [making, setMaking] = useState(false);
  const [expanded,setExpanded]=useState(null);
  const makeDemo = async () => {
    setMaking(true);
    try { await api.demoCreate(); onDemo(); } catch (e) { window.alert(e.message); } finally { setMaking(false); }
  };
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem('lf-onb-hide') === '1'; } catch { return false; } });
  const steps = ob.data?.steps || [];
  const done = steps.filter((s) => s.done).length;
  if (hidden || !steps.length || done === steps.length) return null;
  const hide = () => { try { localStorage.setItem('lf-onb-hide', '1'); } catch { /* приватный режим */ } setHidden(true); };
  return (
    <section className="panel onb">
      <div className="onb-summary">
        <div>
          <h2 className="section-title">Первые шаги · {done} из {steps.length}</h2>
          <div className="small muted">{done===0?'Подготовьте кабинет к первому занятию.':'Продолжайте настройку в удобное время.'}</div>
        </div>
        <div className="onb-summary-actions"><div className="onb-progress" role="progressbar" aria-label="Настройка кабинета" aria-valuenow={done} aria-valuemin={0} aria-valuemax={steps.length}><span style={{width:`${done/steps.length*100}%`}}/></div><button className="btn btn-secondary btn-sm" aria-expanded={expanded??done===0} aria-controls="onboarding-steps" onClick={()=>setExpanded(!(expanded??done===0))}>{(expanded??done===0)?'Свернуть':'Продолжить'}</button><button className="btn btn-quiet btn-sm" onClick={hide} aria-label="Скрыть первые шаги">Скрыть</button></div>
      </div>
      <div id="onboarding-steps" hidden={!(expanded??done===0)}><div className="bar" style={{ margin: "12px 0 6px", height: 4 }}><span style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      {done === 0 && demo.data && !demo.data.active && (
        <div className="onb-demo">
          <div><b>Сначала посмотреть, как это выглядит?</b><span className="small muted">Добавим двух учеников-примеров с расписанием, домашкой и оплатами. Удаляются одной кнопкой.</span></div>
          <button className="btn btn-sm" disabled={making} onClick={makeDemo}>{making ? 'Заполняем…' : 'Заполнить примером'}</button>
        </div>
      )}
      <ol className="onb-list">
        {steps.map((s) => (
          <li key={s.key} className={s.done ? 'done' : ''}>
            <span className="onb-tick" aria-hidden="true">{s.done ? '✓' : ''}</span>
            <div><b>{s.title}</b><span className="small muted">{s.text}</span></div>
            {!s.done && <Link to={s.link} className="btn btn-secondary btn-sm">Сделать</Link>}
          </li>
        ))}
      </ol></div>
    </section>
  );
}

async function dashboardMonth(){
 try{const plan=await api.myPlan();if(!plan.current?.features?.finance)return {locked:true};return await api.summary();}
 catch(error){if(error.status===401)throw error;return error.status===402?{locked:true}:{error:error.message};}
}

export default function TutorDashboard() {
  const dash = useLoad(() => api.dashboard({date:todayISO(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone}), []);
  const monthly = useLoad(dashboardMonth, []);
  const reload = ()=>{dash.reload();monthly.reload();};
  const demo = useLoad(() => api.demoStatus().catch(() => null), []);
  const [modal, setModal] = useState(null);
  const [date,setDate]=useState(()=>{
    const saved=readWorkspace('journal-day',{});
    return saved.anchor===todayISO() && /^20\d\d-\d\d-\d\d$/.test(saved.date) && Number.isFinite(Date.parse(saved.date)) ? saved.date : todayISO();
  });
  const { user } = useAuth();
  const displayKey='lf-dashboard:'+user.id;
  const [hidden,hide]=useState(()=>{try{return JSON.parse(localStorage.getItem(displayKey))||{}}catch{return {}}});
  const display=next=>{hide(next);try{localStorage.setItem(displayKey,JSON.stringify(next))}catch{}};
  // Приветствие по имени из учётки (у «Преподаватель» — без имени)
  const firstName = user.full_name && user.full_name !== 'Преподаватель' ? user.full_name.split(/\s+/)[0] : '';
  const close = () => setModal(null);
  const saved = () => {
    setModal(null);
    reload();
  };

  if (dash.loading) return <Spinner />;
  if (dash.error) return <ErrorBox error={dash.error} onRetry={dash.reload} />;

  const d = dash.data;
  const month = monthly.data || {pending:monthly.loading,error:monthly.error?.message};
  const a = d.attention;
  const selectedDay = new Date(date+'T12:00:00');
  const hours=month.pending||month.locked||month.error?null:Math.round((month.minutes_taught/60)*10)/10;

  const attention=<AttentionQueue attention={a} onLesson={lesson=>setModal({type:'lesson', lesson})}/>;
  return (
    <>
      <div className="page-head daylight-day-heading"><img className="daylight-heading-art" src="/design/daylight-fold.png" alt=""/>
        <div>
          <h1 className="page-title">{firstName ? `Ваш день, ${firstName}` : 'Ваш день'}</h1>
          <div className="lead" aria-live="polite">{cap(weekday(selectedDay))}, {dayMonth(selectedDay)}
            {date!==todayISO() && <button className="return-today" type="button" onClick={()=>setDate(todayISO())}>К сегодняшнему дню</button>}</div>
        </div>
        <div className="row wrap" style={{gap:8}}>
          <button type="button" className="lf-view-day" onClick={()=>setModal({type:'display'})}>Вид дня</button>
          <button className="btn" onClick={() => setModal({ type: 'new' })}>
            <Icon name="plus" /> Занятие
          </button>
        </div>
      </div>

      <TeacherJournal date={date} setDate={setDate} dashboard={d} attention={hidden.attention?null:attention} onChanged={reload} onOpenLesson={l=>setModal({type:'lesson',lesson:l})}/>
      <details className="daylight-details"><summary>Сводка и быстрые действия</summary>      <section className="workspace-overview" aria-label="Сегодня в кабинете">
        <Link className="overview-card" to="/schedule"><div><span>Занятий сегодня</span><strong>{d.today.length}</strong></div><Icon name="calendar"/></Link>
        <Link className="overview-card" to="/homework?status=submitted"><div><span>Работ на проверке</span><strong>{a.homework_to_check.length}</strong></div><Icon name="check"/></Link>
        <Link className="overview-card" to={month.locked?'/settings/plan':'/finance'}><div><span>{month.locked?'Сводка дохода':'Доход за месяц'}</span><strong style={{fontSize:month.locked||month.error?18:month.income>=100000?24:undefined}}>{month.pending?'…':month.locked?'В тарифе «Репетитор»':month.error?'Временно недоступно':rub(month.income)}</strong></div><Icon name="wallet"/></Link>
      </section>
      <div className="dashboard-actions" aria-label="Быстрые действия"><Link className="btn btn-secondary" to="/homework/new"><Icon name="plus" size={16}/>Выдать задание</Link><Link className="btn btn-secondary" to={hasBank(user.subject)?"/bank":"/library"}><Icon name="search" size={16}/>Найти упражнение</Link><Link className="btn btn-secondary" to="/students"><Icon name="users" size={16}/>Открыть учеников</Link><Link className="btn btn-secondary" to={grammarLanguage(user.subject)?"/grammar":"/notebook"}><Icon name="book" size={16}/>Объяснить тему</Link></div>
</details>
      <DemoBanner demo={demo} onChange={() => window.location.reload()} />
      <Onboarding demo={demo} onDemo={() => window.location.reload()} />

      <BookingRequests requests={d.booking_requests || []} cancellations={d.client_cancellations || []} onChanged={reload} />

      {!hidden.month&&<details className="daylight-details"><summary>Месячный отчёт</summary><div className="grid grid-main">        {/* Месяц */}
        {month.pending?<Spinner/>:month.locked?<section className="panel"><h2 className="section-title">Сводка дохода</h2><p className="muted">Месячный отчёт и доход за час доступны в тарифе «Репетитор».</p><Link className="btn btn-secondary" to="/settings/plan">Посмотреть тариф</Link></section>:month.error?<section className="panel"><h2 className="section-title">Сводка дохода</h2><ErrorBox error={month.error} onRetry={monthly.reload}/></section>:
        <section className="panel">
          <div className="panel-head">
            <h2 className="section-title">{monthName(month.month)}</h2>
            <Link to="/finance" className="small">Подробнее</Link>
          </div>
          <div className="stat-label">Поступило</div>
          <div className="stat-value num">{rub(month.income)}</div>
          <div className="grid grid-2" style={{ marginTop: 18, gap: 14 }}>
            <div>
              <div className="stat-label">Проведено</div>
              <div className="stat-value num" style={{ fontSize: 30 }}>{hours} ч</div>
            </div>
            <div>
              <div className="stat-label">Доход за час</div>
              <div className="stat-value num" style={{ fontSize: 30 }}>{month.income_per_hour ? rub(month.income_per_hour) : 'нет'}</div>
            </div>
          </div>

        </section>}
      </div>

</details>}
      <TutorAnnouncements />
      {!hidden.tips&&<DailyMethodTip />}
      {!hidden.league&&<LeagueBoard />}
      {modal?.type==='display'&&<Modal title="Что показывать на главной" onClose={close}>
       <div className="lf-flow">
       <p className="small muted">Настройки действуют в этом браузере. Расписание и заявки останутся на месте.</p>
       {Object.entries({attention:'Требует внимания',month:'Месячный отчёт',tips:'Методические подсказки',league:'Таблица лиги'}).map(([k,label])=><label className="lf-task" key={k}><input type="checkbox" checked={!hidden[k]} onChange={()=>display({...hidden,[k]:!hidden[k]})}/>{label}</label>)}
       <div className="lf-spread"><button type="button" className="btn btn-quiet" onClick={()=>display({})}>Показать всё</button>
       <button type="button" className="btn" onClick={close}>Готово</button></div></div>
      </Modal>}

      {modal?.type === 'new' && <NewLessonModal defaultStart={journalStart(date)} onClose={close} onSaved={saved} />}
      {modal?.type === 'lesson' && <LessonModal lesson={modal.lesson} onClose={close} onSaved={saved} />}
    </>
  );
}
