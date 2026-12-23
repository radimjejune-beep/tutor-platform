import {workspaceNavigation} from './workspace-navigation.js';
import DaylightIcon from './components/DaylightIcon.jsx';
// Shell.jsx — каркас кабинета: боковое меню (компьютер) и нижнее меню (телефон)
import { useAuth } from './auth';
import { BRAND } from './config';
import { createContext, Fragment, useContext, useLayoutEffect, useRef, useState, useEffect } from 'react';
import { Icon, Link, goBack, navigate } from './ui';
import NotificationBell from './components/Notifications';
import NotificationCenter from './components/NotificationCenter.jsx';
import CommandPalette, { usePaletteHotkey } from './components/CommandPalette';
import { Breadcrumbs } from './components/Breadcrumbs';
import { navHistory } from './components/NavigationHistory';

const ROLE_LABEL = { tutor: 'Преподаватель', student: 'Ученик', parent: 'Родитель', learner:'Самостоятельное обучение' };

export const TUTOR_NAV = [
  { to: '/', label: 'Главная', icon: 'home', group: 'Работа' },
  { to: '/schedule', label: 'Расписание', short: 'Уроки', icon: 'calendar', group: 'Работа' },
  { to: '/students', label: 'Ученики', icon: 'users', group: 'Работа' },
  { to: '/homework', label: 'Задания', short: 'Задания', icon: 'book', countKey: 'homework', group: 'Работа' },
  { to: '/diagnostics', label: 'Диагностика', icon: 'quiz', hideMobile: true, group: 'Работа' },
  { to: '/grammar', label: 'Грамматика', icon: 'library', hideMobile: true, group: 'Материалы' },
  { to: '/library', label: 'Библиотека', short: 'Библ.', icon: 'library', group: 'Материалы' },
  { to: '/wordsets', label: 'Карточки', icon: 'cards', hideMobile: true, group: 'Материалы' },
  { to: '/courses', label: 'Курсы', icon: 'layers', hideMobile: true, group: 'Материалы' },
  { to: '/bank', label: 'Банк заданий', icon: 'library', hideMobile: true, group: 'Материалы' },
  { to: '/market', label: 'Каталог', icon: 'grid', hideMobile: true, group: 'Материалы' },
  { to: '/method', label: 'Методика', icon: 'bulb', hideMobile: true, group: 'Материалы' },
  { to: '/finance', label: 'Доход', icon: 'wallet', hideMobile: true, group: 'Учёт' },
  { to: '/settings', label: 'Настройки', icon: 'settings', hideMobile: true, group: 'Учёт' },
];

export const CLIENT_NAV = [
  { to: '/', label: 'Главная', icon: 'home' },
  { to: '/schedule', label: 'Расписание', short: 'Уроки', icon: 'calendar' },
  { to: '/homework', label: 'Задания', short: 'Задания', icon: 'book', countKey: 'homework' },
  { to: '/words', label: 'Словарь', icon: 'cards', countKey: 'words' },
  { to: '/diagnostics', label: 'Диагностика', icon: 'quiz', hideMobile: true },
  { to: '/family', label: 'Семья и согласия', icon: 'shield', hideMobile: true },
  { to: '/coach', label: 'Повторение', icon: 'quiz', hideMobile: true },
  { to: '/grammar', label: 'Грамматика', icon: 'library', hideMobile: true },
  { to: '/theory', label: 'Теория', icon: 'library', hideMobile: true },
  { to: '/progress', label: 'Прогресс', short: 'Успехи', icon: 'chart' },
  { to: '/payments', label: 'Оплата', icon: 'wallet', hideMobile: true },
  { to: '/marketplace/mine', label: 'Мои курсы', icon: 'layers', hideMobile: true },
  { to: '/marketplace', label: 'Каталог курсов', icon: 'grid', hideMobile: true },
  { to: '/learn', label: 'Как учиться', icon: 'bulb', hideMobile: true },
];

// Активный пункт: точное совпадение для главной, по началу пути для остальных
const isActive = (path, to) =>
  to === '/' ? path === '/' : (['/wordsets','/words'].includes(to)&&path.startsWith('/word-check')) || path === to || path.startsWith(`${to}/`) || (to==='/grammar'&&path.startsWith('/notebook')) || (to === '/students' && path.startsWith('/groups')) || (to==='/market' && (path.startsWith('/marketplace')||path.startsWith('/learn-course')));

// Куда ведёт «Назад» со страницы, если в кабинете ещё не было переходов. null: кнопка не нужна (раздел верхнего уровня или вкладка)
const TABS = { library: ['theory', 'games', 'lessons', 'books', 'tasks'], market: ['mine'], finance: ['pricing'] };
export function parentOf(rawPath) {
  const s = rawPath.split('?')[0].split('/').filter(Boolean);
  if (s.length === 0 || s[0] === 'more') return null;
  if (s[0] === 'password') return '/profile';
  if (s[0] === 'profile' || s[0] === 'help') return null;
  if (s[0] === 'lesson') return '/schedule';
  if (s[0] === 'groups') return '/students';
  if (s.length === 1) return null;
  if (s[0] === 'settings') return null;
  if (TABS[s[0]]?.includes(s[1])) return null;
  if (s[0] === 'homework' && s.length > 2) return `/homework/${s[1]}`;
  if (s[0] === 'bank' && s.length > 2) return `/bank/${s[1]}`;
  if (s[0] === 'words') return '/words';
  if (s[0] === 'diagnostics') return '/diagnostics';
  if (s[0] === 'reports') return '/progress';
  return `/${s[0]}`;
}

// Своя кнопка «Назад» на странице (с подписью раздела). Пока она есть, общая из каркаса не показывается.
// Обе возвращают туда, откуда пришли, а при открытии по прямой ссылке ведут в раздел to.
const BackCtx = createContext(null);
const BreadcrumbNames = createContext(null);
export function BreadcrumbEntity({path,label}) {
  const set=useContext(BreadcrumbNames);
  useEffect(()=>{if(!set||!label)return;set(prev=>({...prev,[path]:label}));return()=>set(prev=>{if(prev[path]!==label)return prev;const next={...prev};delete next[path];return next;});},[set,path,label]);
  return null;
}
export function BackLink({ to, children }) {
  const mark = useContext(BackCtx);
  useLayoutEffect(() => {
    if (!mark) return undefined;
    mark(true);
    return () => mark(false);
  }, [mark]);
  // С подписью раздела («Ученики», «Задания») ведёт именно туда, а не на предыдущую страницу
  return <BackButton to={to} direct={Boolean(children)}>{children}</BackButton>;
}
function BackButton({ to, children, direct }) {
  return (
    <button type="button" className="back-btn" onClick={() => (direct ? navigate(to) : goBack(to))}>
      <Icon name="back" size={16} /> <span className="back-label">{children || 'Назад'}</span>
    </button>
  );
}

function BackBar({ path, hidden }) {
  const parent = parentOf(path);
  if (!parent || hidden) return null;
  return <BackButton to={parent}>Назад</BackButton>;
}

export function Shell({ nav, path, counts = {}, children, contextLabel }) {
  const { user, logout } = useAuth();
  const [palette,setPalette]=useState(false),[ownBack,setOwnBack]=useState(false),[entities,setEntities]=useState({});
  const view=new URLSearchParams(location.hash.split('?')[1]||'').get('view')||'';
  const navigation=workspaceNavigation(nav,user.role,path,view);
  const role=contextLabel||ROLE_LABEL[user.role];
  const contextRef=useRef(null);
  const [extra,setExtra]=useState(false);
  const moreRef=useRef(null);
  useEffect(()=>{
    if (!extra) return;
    const outside=event=>{
      const menu=moreRef.current;
      if(!menu?.open||menu.contains(event.target))return;
      if(event.type==='keydown'&&event.key!=='Escape')return;
      menu.open=false;
      if(event.type==='keydown')menu.querySelector('summary').focus();
    };
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',outside);
    return ()=>{
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',outside);
    };
  },[extra]);
  useLayoutEffect(()=>{
    const nav=contextRef.current;
    const adjust=()=>{
      setExtra(nav.scrollWidth>nav.clientWidth+1);
      const active=nav.querySelector('[aria-current="page"]');
      if (!active) return;
      const item=active.getBoundingClientRect(),frame=nav.getBoundingClientRect();
      if (item.left<frame.left || item.right>frame.right)
        nav.scrollLeft+=item.left-frame.left-(frame.width-item.width)/2;
    };
    adjust();
    const observer=typeof ResizeObserver==='function'?new ResizeObserver(adjust):null;
    observer?.observe(nav);
    for (const link of nav.children) observer?.observe(link);
    return ()=>observer?.disconnect();
  },[path,view,role,navigation.key]);
  const initials=String(user.full_name||'?').trim().split(/\s+/).slice(0,2).map(s=>s[0]).join('').toUpperCase();
  usePaletteHotkey(setPalette);
  useLayoutEffect(()=>{navHistory.clear();return()=>navHistory.clear();},[user.id,user.role,user.context]);
  useEffect(()=>{navHistory.push(path);},[path,user.id,user.role,user.context]);
  const countFor=item=>item.key==='today'?0:item.items?.reduce((n,x)=>n+(Number(counts[x.countKey])||0),0)||Number(counts[item.countKey])||0;
  const plans=path==='/settings/plan';
  return <NotificationCenter path={path}><div className={`shell daylight-shell ${path==='/'?'is-dashboard':''} ${plans?'is-plans':''}`}>
    <a className="skip-link" href="#workspace-content" onClick={e=>{e.preventDefault();document.getElementById('workspace-content')?.focus();}}>Перейти к содержимому</a>
    <aside className="sidebar">
      <div className="brand"><Link to="/" className="brand-lockup" aria-label="Lessonfold — главная кабинета"><img className="brand-symbol" src="/icon.svg" alt=""/><span className="brand-name">{BRAND.name}</span></Link></div>
      <nav className="nav daylight-primary" aria-label="Основные разделы">{navigation.primary.map(item=><Link key={item.key} to={item.to} className={item.active?'active':''} aria-current={item.active?'page':undefined}><DaylightIcon name={item.key==='more'?'more':item.icon}/><span>{item.label}</span>{countFor(item)>0&&<span className="count">{countFor(item)}</span>}</Link>)}</nav>
      <div className="sidebar-foot">{user.role!=='learner'&&<Link to="/help" className="daylight-foot-link"><DaylightIcon name="book" size={18}/>Помощь</Link>}<Link to="/profile" className="daylight-foot-link"><DaylightIcon name="user" size={18}/>Профиль</Link><button type="button" className="daylight-foot-link" onClick={logout}><DaylightIcon name="logout" size={18}/>Выйти</button></div>
    </aside>
    <div className="main"><header className="topbar">
      <Link to="/" className="brand-name daylight-mobile-brand" title="Главная кабинета"><img className="brand-symbol" src="/icon.svg" alt=""/><span>{BRAND.name}<small className="daylight-mobile-role">{role}</small></span></Link>
      <div className="context-track"><nav ref={contextRef} className="daylight-context" aria-label="Страницы раздела">{navigation.context.map(item=><Link key={item.to} to={item.to} className={item.selected?'active':''} aria-current={item.selected?'page':undefined}>{item.label}</Link>)}</nav>
        {extra && <details ref={moreRef} className="context-more" key={path+view}
          onBlur={e=>{if(e.relatedTarget&&!e.currentTarget.contains(e.relatedTarget))e.currentTarget.open=false;}}
          onKeyDown={e=>{if(e.key==='Escape'){e.currentTarget.open=false;e.currentTarget.querySelector('summary').focus();}}}>
          <summary aria-label="Все страницы раздела" title="Все страницы раздела"><DaylightIcon name="more"/></summary>
          <div>{navigation.context.map(item=><Link key={item.to} to={item.to} aria-current={item.selected?'page':undefined}
            onClick={e=>{e.currentTarget.closest('details').open=false;}}>{item.label}</Link>)}</div>
        </details>}
      </div>
      <div className="daylight-top-tools"><button type="button" className="daylight-search" onClick={()=>setPalette(true)} title="Быстрый поиск (Ctrl+K)" aria-keyshortcuts="Control+k Meta+k"><DaylightIcon name="search" size={18}/><span className="search-label">Поиск по кабинету</span><kbd aria-hidden="true">{/Mac|iPhone|iPad/.test(navigator.platform)?"⌘":"Ctrl"} K</kbd></button>{user.role!=='learner'&&<NotificationBell path={path} compact/>}<Link to="/profile" className="daylight-account" title={`${user.full_name} · ${role}`}><span className="who-ava" aria-hidden="true">{initials}</span><span><b>{user.full_name}</b><small>{role}</small></span><span className="sr-only">Профиль</span><DaylightIcon name="chevron-right" size={14}/></Link></div>
    </header>
    <BackCtx.Provider value={setOwnBack}><main className="content" id="workspace-content" tabIndex={-1}><div className="content-nav"><BackBar path={path} hidden={ownBack}/><Breadcrumbs path={path} entities={entities}/></div><BreadcrumbNames.Provider value={setEntities}>{children}</BreadcrumbNames.Provider></main></BackCtx.Provider>
    <CommandPalette open={palette} onClose={()=>setPalette(false)} role={user.role} nav={nav}/>
    <nav className="tabbar" aria-label="Быстрые разделы" style={{'--nav-count':navigation.primary.length}}>{navigation.primary.map(item=><Link key={item.key} to={item.to} className={item.active?'active':''} aria-current={item.active?'page':undefined}><DaylightIcon name={item.key==='more'?'more':item.icon}/><span>{item.label}</span>{countFor(item)>0&&<span className="dot"/>}</Link>)}</nav>
    </div></div></NotificationCenter>;
}

// «Ещё» на телефоне: разделы, которые не поместились в нижнее меню, и выход
export function MoreMenu({ nav, counts = {} }) {
  const { user, logout,students } = useAuth();
  // Витрина уроков нужна репетиторам; ученикам и родителям её не показываем
  const items = [
    ...((user.role==='parent'||user.role==='student'&&students.some(s=>s.category==='adult'))?[{to:'/purchases',label:'Покупки курсов',icon:'wallet'}]:[]),
    ...workspaceNavigation(nav,user.role,'/more').primary.at(-1).items,
    ...(user.role === 'tutor' ? [{ to: '/shop', label: 'Готовые интерактивные уроки', icon: 'grid' }] : []),
    { to: '/profile', label: 'Профиль', icon: 'user' },
    ...(user.role==='learner'?[]:[{ to: '/help', label: 'Как пользоваться', icon: 'book' }]),
  ];
  return (
    <>
      <div className="page-head"><h1 className="page-title">Ещё</h1></div>
      <nav className="panel more-menu" aria-label="Остальные разделы">
        {[...new Map(items.map(i=>[i.to,i])).values()].map((i) => (
          <Link key={i.to} to={i.to}>
            <Icon name={i.icon} size={20} />
            <span>{i.label}</span>
            {counts[i.countKey] > 0 && <span className="count">{counts[i.countKey]}</span>}
          </Link>
        ))}
        <button type="button" onClick={logout}><Icon name="logout" size={20} /><span>Выйти</span></button>
      </nav>
      <p className="small muted" style={{ marginTop: 14 }}>{user.full_name}, логин {user.login}</p>
    </>
  );
}
