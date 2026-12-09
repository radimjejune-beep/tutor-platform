// components/Plans.jsx — тарифы платформы: таблица сравнения (главная и настройки) и вкладка «Тариф»
import { useState, useEffect, useRef } from 'react';
import { api } from '../api';
import { useLoad, Spinner, ErrorBox, Badge, Icon, Link, useToast } from '../ui';
import { fullDate, plural } from '../format';

import Checkout,{BillingHistory} from './Checkout';
const rub = (n) => `${Number(n).toLocaleString('ru-RU')} ₽`;
const limitText = (v, unit) => {
  if (v == null) return 'без ограничений';
  if (unit === 'МБ' && v >= 1024) return `до ${(v / 1024).toLocaleString('ru-RU')} ГБ`;
  return `до ${v.toLocaleString('ru-RU')}${unit ? ` ${unit}` : ''}`;
};

// Значение функции в тарифе: ✓, — или лимит
function cell(plan, f) {
  if (f.all) return <span className="plan-yes" aria-label="Есть">✓</span>;
  if (f.limit === true) return limitText(plan.limits[f.key], f.unit === 'МБ' ? 'МБ' : '');
  if (typeof f.limit === 'string') {
    if (!plan.features[f.key]) return <span className="plan-no" aria-label="Нет">нет</span>;
    const v = plan.limits[f.limit];
    return v == null ? <span className="plan-yes" aria-label="Без ограничений">✓</span> : `${v} ${f.unit || ''}`.trim();
  }
  return plan.features[f.key] ? <span className="plan-yes" aria-label="Есть">✓</span> : <span className="plan-no" aria-label="Нет">нет</span>;
}

export function PlanTable({ data, current, onPick, pickLabel = 'Выбрать', readOnly=false, onPeriodChange }) {
  const [period, setPeriod] = useState('month');
  const year=data.plans.find(p=>p.price>0)?.year;
  return <div className="plans daylight-plans"><div className="daylight-billing-period"><div className="seg" aria-label="Период оплаты"><button type="button" aria-pressed={period==='month'} className={period==='month'?'on':''} onClick={()=>{setPeriod('month');onPeriodChange?.('month');}}>Месяц</button><button type="button" aria-pressed={period==='year'} className={period==='year'?'on':''} onClick={()=>{setPeriod('year');onPeriodChange?.('year');}}>Год</button></div>{year>0&&<p>{rub(year)} за год · 2 месяца в подарок</p>}</div>
  <div className="plan-cards">{data.plans.map(p=><article key={p.id} className={`plan-card ${current===p.id?'current':''} ${p.price>0?'accent':''}`}><div className="row-between"><h3 className="plan-name">{p.name}</h3>{current===p.id&&<Badge>Ваш тариф</Badge>}</div><div className="plan-price">{rub(p.price?(period==='year'?p.year:p.price):0)}<small>{p.price?(period==='year'?'/ год':'/ месяц'):''}</small></div><p className="plan-tag">{p.limits.students==null?'Без ограничений по числу учеников':`До ${p.limits.students} учеников`}</p><ul className="daylight-plan-features">{p.price>0?<li><Icon name="check" size={18}/>Всё из тарифа «Старт»</li>:<><li><Icon name="check" size={18}/>Расписание и домашние задания</li><li><Icon name="check" size={18}/>Кабинеты ученика и родителя</li></>}{p.features.groups&&<li><Icon name="check" size={18}/>Группы и совместная работа</li>}{p.features.telegram&&<li><Icon name="check" size={18}/>Напоминания о занятиях</li>}<li><Icon name="check" size={18}/>{p.limits.bank_takes==null?'Банк заданий без ограничений':`${p.limits.bank_takes} заданий из банка в месяц`}</li></ul>{readOnly?<p className="daylight-free-plan">Все возможности доступны</p>:onPick?p.price>0?<button type="button" className="btn" onClick={()=>onPick(p,period)}>{current===p.id?'Продлить тариф':pickLabel}</button>:<p className="daylight-free-plan">{current===p.id?'Ваш бесплатный тариф':'Доступен без оплаты'}</p>:<Link to="/register" className={`btn ${p.price?'':'btn-secondary'}`}>{p.price?'Попробовать бесплатно':'Начать бесплатно'}</Link>}</article>)}</div>
  <p className="small muted daylight-material-note">Готовые уроки приобретаются отдельно.</p><details className="daylight-plan-comparison"><summary>Сравнить все возможности</summary><div className="plan-cards">{data.plans.map(p=><section key={p.id}><h4>{p.name}</h4><ul className="plan-list">{data.features.map(f=><li key={f.key}><span>{f.label}</span><b>{cell(p,f)}</b></li>)}</ul></section>)}</div></details><p className="small muted">{data.trial_days} {plural(data.trial_days,'день','дня','дней')} бесплатно для нового преподавателя. Карта для начала работы не нужна.</p></div>;
}

const pct = (a, b) => (b ? Math.min(100, Math.round((a / b) * 100)) : 0);

export function PlanTab({view}) {
  const toast = useToast();
  const data = useLoad(() => api.myPlan(), []);
  const [purchase,setPurchase]=useState(null),checkoutRef=useRef(null),pickFocus=useRef(null);
  useEffect(()=>{if(!purchase||!checkoutRef.current)return;checkoutRef.current.focus({preventScroll:true});checkoutRef.current.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});},[purchase?.period]);
  useEffect(()=>{const reload=()=>data.reload();window.addEventListener('lf-billing-updated',reload);return()=>window.removeEventListener('lf-billing-updated',reload);},[data.reload]);
  if (data.loading) return <Spinner />;
  if (data.error) return <ErrorBox error={data.error} onRetry={data.reload} />;
  const d = data.data;
  const c = d.current;
  const days = c.until ? Math.max(0, Math.ceil((new Date(c.until) - Date.now()) / 864e5)) : null;

  const request=(p,period)=>{pickFocus.current=document.activeElement;setPurchase({p,period});};
  const closePurchase=()=>{setPurchase(null);requestAnimationFrame(()=>pickFocus.current?.isConnected&&pickFocus.current.focus({preventScroll:true}));};
  const bars = [
    ['Ученики', d.usage.students, c.limits.students, ''],
    ['Учебники', d.usage.books_mb, c.limits.books_mb, 'МБ'],
    ['Задания из банка в этом месяце', d.usage.bank_takes, c.limits.bank_takes, ''],
  ];

  return <div className="daylight-subscription"><header className="daylight-subscription-heading"><img src="/design/daylight-fold.png" alt=""/><h1>{view==='billing'?'Оплата и продление':'Больше времени на преподавание'}</h1><p>{view==='billing'?'Платежи, заказы и настройки автопродления.':'Удобные инструменты для занятий, заданий и общения с учениками и родителями.'}</p></header>
    {purchase&&<div ref={checkoutRef} role="region" aria-label="Оформление подписки" tabIndex={-1} className="daylight-checkout-region"><Checkout key={purchase.period} kind="subscription" period={purchase.period} onClose={closePurchase}/></div>}
    {view==='billing'?<BillingHistory/>:<><PlanTable data={d} current={c.trial?null:c.id} onPick={request} readOnly={c.admin} onPeriodChange={()=>setPurchase(null)} pickLabel="Выбрать тариф"/><details className="daylight-details"><summary>Мой тариф и использование</summary><section className="panel plan-now"><div><h2 className="section-title">{c.name}</h2><p className="small muted">{c.admin?'Администратору доступны все возможности.':c.trial?`Пробный период до ${fullDate(c.until)} · осталось ${days} ${plural(days,'день','дня','дней')}`:c.until?`Оплачен до ${fullDate(c.until)}`:c.expired?'Оплаченный срок завершён. Ученики и материалы сохранены.':'Бесплатный тариф.'}</p></div><div className="plan-usage">{bars.map(([label,used,max,unit])=><div key={label}><div className="row-between small"><span>{label}</span><span>{used}{unit?' '+unit:''} из {max==null?'∞':max}</span></div><div className="bar"><i style={{width:`${max==null?4:pct(used,max)}%`}} className={max!=null&&used>=max?'full':''}/></div></div>)}</div></section></details><Link className="btn btn-secondary" to="/settings/plan?view=billing">Оплата и продление</Link></>}
  </div>;
}
