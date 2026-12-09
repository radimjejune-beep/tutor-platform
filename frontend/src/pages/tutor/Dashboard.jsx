import DailyFocus from '../../components/DailyFocus';
import TeacherJournal from '../../components/TeacherJournal';
// pages/tutor/Dashboard.jsx — главная преподавателя: сегодня и «требует внимания»
import { DailyMethodTip } from '../Method';
import { useState } from 'react';
import { api } from '../../api';
import { useLoad, Spinner, ErrorBox, Empty, Badge, Icon, Link, navigate } from '../../ui';
import { LessonModal, NewLessonModal } from './modals';
import BookingRequests from '../../components/BookingRequests';
import { TutorAnnouncements } from '../../components/Announcements';
import { LeagueBoard } from '../../components/Motivation';
import { useAuth } from '../../auth';
import { time, dayMonth, weekday, cap, rub, relativeDay, LESSON_STATUS, monthName, prevMonth, plural,todayISO } from '../../format';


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
  const dash = useLoad(() => Promise.all([api.dashboard({date:todayISO(),timezone:Intl.DateTimeFormat().resolvedOptions().timeZone}), dashboardMonth()]), []);
  const demo = useLoad(() => api.demoStatus().catch(() => null), []);
  const [modal, setModal] = useState(null);
  const [allAttention,setAllAttention]=useState(false);
  const { user } = useAuth();
  // Приветствие по имени из учётки (у «Преподаватель» — без имени)
  const firstName = user.full_name && user.full_name !== 'Преподаватель' ? user.full_name.split(/\s+/)[0] : '';
  const close = () => setModal(null);
  const saved = () => {
    setModal(null);
    dash.reload();
  };

  if (dash.loading) return <Spinner />;
  if (dash.error) return <ErrorBox error={dash.error} onRetry={dash.reload} />;

  const [d, month] = dash.data;
  const a = d.attention;
  const attentionCount =
    a.unmarked_lessons.length + a.homework_to_check.length + a.payments.length;
  const now = new Date();
  const hours=month.locked||month.error?null:Math.round((month.minutes_taught/60)*10)/10;

  const attention=<section className="daylight-attention" aria-label="Требует внимания"><h2>Требует внимания</h2><div className="daylight-attention-rows">{a.homework_to_check.length>0&&<Link to="/homework?status=submitted"><Icon name="book"/><span>Проверить {a.homework_to_check.length} {plural(a.homework_to_check.length,'работу','работы','работ')}</span><Icon name="chevron-right"/></Link>}{a.unmarked_lessons.length>0&&<button type="button" onClick={()=>setModal({type:'lesson',lesson:a.unmarked_lessons[0]})}><Icon name="check"/><span>Добавить итоги урока{a.unmarked_lessons.length>1?' · '+a.unmarked_lessons.length:''}</span><Icon name="chevron-right"/></button>}{a.payments.length>0&&<Link to={`/students/${a.payments[0].student_id}/finance`}><Icon name="wallet"/><span>Посмотреть абонементы · {a.payments.length}</span><Icon name="chevron-right"/></Link>}{attentionCount===0&&<p>Всё в порядке. Срочных дел пока нет.</p>}</div>{attentionCount>0&&<details className="daylight-attention-details"><summary>Все дела · {attentionCount}</summary>        {/* Требует внимания */}
        <section className="panel">
        <div className="panel-head">
          <h2 className="section-title">Требует внимания</h2>
          {attentionCount > 0 && <span className="pen-num" style={{ fontSize: 28, lineHeight: 1 }} aria-label={`Дел: ${attentionCount}`}>{attentionCount}</span>}
        </div>

        {attentionCount === 0 ? (
          <Empty title="Всё в порядке">Занятия отмечены, задания проверены, абонементы в силе.</Empty>
        ) : (
          <div className="list">
            {a.unmarked_lessons.map((l) => (
              <div key={`l${l.id}`} className="list-item clickable" data-row-native role="group" aria-label={`Отметить занятие: ${l.student_name}`} onClick={() => setModal({ type: 'lesson', lesson: l })}>
                <div className="avatar" style={{ background: 'var(--brass-soft)', borderColor: 'transparent' }}><Icon name="clock" size={20} /></div>
                <div className="list-main">
                  <div className="list-title">Отметить занятие: {l.student_name}</div>
                  <div className="list-sub">{relativeDay(l.starts_at)}, {dayMonth(l.starts_at)} в {time(l.starts_at)}. Без отметки не спишется</div>
                </div>
                <button className="btn btn-secondary btn-sm">Отметить</button>
              </div>
            ))}
            {(allAttention?a.homework_to_check:a.homework_to_check.slice(0,4)).map((h) => (
              <div key={`h${h.id}`} className="list-item clickable" data-row-native role="group" aria-label={`Проверить работу: ${h.student_name}`} onClick={() => navigate(`/homework/${h.assignment_id}/review/${h.id}`)}>
                <div className="avatar"><Icon name="book" size={20} /></div>
                <div className="list-main">
                  <div className="list-title">Проверить работу: {h.student_name}</div>
                  <div className="list-sub truncate">{h.title}</div>
                </div>
                <button className="btn btn-secondary btn-sm">Проверить</button>
              </div>
            ))}
            {a.payments.map((p) => (
              <div key={`p${p.student_id}`} className="list-item clickable" onClick={() => navigate(`/students/${p.student_id}/finance`)}>
                <div className="avatar" style={{ background: 'var(--danger-soft)', color: 'var(--danger)', borderColor: 'transparent' }}><Icon name="wallet" size={20} /></div>
                <div className="list-main">
                  <div className="list-title">{p.balance < 0 ? 'Ждём оплату' : 'Пора продлить абонемент'}: {p.student_name}</div>
                  <div className="list-sub">
                    {p.balance < 0 && `Долг ${rub(-p.balance)}`}
                    {p.balance < 0 && p.lessons_remaining !== null && '. '}
                    {p.lessons_remaining !== null && `В абонементе ${p.lessons_remaining === 0 ? 'не осталось занятий' : `осталось ${p.lessons_remaining}`}`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        {a.homework_to_check.length>4&&<div className="row-between wrap" style={{marginTop:16}}><button className="btn btn-quiet btn-sm" onClick={()=>setAllAttention(!allAttention)}>{allAttention?'Свернуть список':`Показать остальные · ${a.homework_to_check.length-4}`}</button><Link className="btn btn-secondary btn-sm" to="/homework?status=submitted">Вся очередь проверки</Link></div>}
      </section>

</details>}</section>;
  return (
    <>
      <div className="page-head daylight-day-heading"><img className="daylight-heading-art" src="/design/daylight-fold.png" alt=""/>
        <div>
          <h1 className="page-title">{firstName ? `Ваш день, ${firstName}` : 'Ваш день'}</h1>
          <div className="lead">{cap(weekday(now))}, {dayMonth(now)}</div>
        </div>
        <div className="row">
          <button className="btn" onClick={() => setModal({ type: 'new' })}>
            <Icon name="plus" /> Занятие
          </button>
        </div>
      </div>

      <TeacherJournal dashboard={d} attention={attention} onChanged={dash.reload} onOpenLesson={l=>setModal({type:'lesson',lesson:l})}/>
      <details className="daylight-details"><summary>Сводка и быстрые действия</summary>      <section className="workspace-overview" aria-label="Сегодня в кабинете">
        <Link className="overview-card" to="/schedule"><div><span>Занятий сегодня</span><strong>{d.today.length}</strong></div><Icon name="calendar"/></Link>
        <Link className="overview-card" to="/homework?status=submitted"><div><span>Работ на проверке</span><strong>{a.homework_to_check.length}</strong></div><Icon name="check"/></Link>
        <Link className="overview-card" to={month.locked?'/settings/plan':'/finance'}><div><span>{month.locked?'Сводка дохода':'Доход за месяц'}</span><strong style={{fontSize:month.locked||month.error?18:month.income>=100000?24:undefined}}>{month.locked?'В тарифе «Репетитор»':month.error?'Временно недоступно':rub(month.income)}</strong></div><Icon name="wallet"/></Link>
      </section>
      <div className="dashboard-actions" aria-label="Быстрые действия"><Link className="btn btn-secondary" to="/homework/new"><Icon name="plus" size={16}/>Выдать задание</Link><Link className="btn btn-secondary" to="/bank"><Icon name="search" size={16}/>Найти упражнение</Link><Link className="btn btn-secondary" to="/students"><Icon name="users" size={16}/>Открыть учеников</Link><Link className="btn btn-secondary" to="/grammar"><Icon name="book" size={16}/>Объяснить тему</Link></div>
</details>
      <DemoBanner demo={demo} onChange={() => window.location.reload()} />
      <Onboarding demo={demo} onDemo={() => window.location.reload()} />

      <BookingRequests requests={d.booking_requests || []} cancellations={d.client_cancellations || []} onChanged={dash.reload} />

      <details className="daylight-details"><summary>Месячный отчёт</summary><div className="grid grid-main">        {/* Месяц */}
        {month.locked?<section className="panel"><h2 className="section-title">Сводка дохода</h2><p className="muted">Месячный отчёт и доход за час доступны в тарифе «Репетитор».</p><Link className="btn btn-secondary" to="/settings/plan">Посмотреть тариф</Link></section>:month.error?<section className="panel"><h2 className="section-title">Сводка дохода</h2><ErrorBox error={month.error} onRetry={dash.reload}/></section>:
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

</details>
      <TutorAnnouncements />
      <DailyMethodTip />
      <LeagueBoard />

      {modal?.type === 'new' && <NewLessonModal onClose={close} onSaved={saved} />}
      {modal?.type === 'lesson' && <LessonModal lesson={modal.lesson} onClose={close} onSaved={saved} />}
    </>
  );
}
