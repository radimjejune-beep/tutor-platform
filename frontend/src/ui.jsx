import {createPortal} from 'react-dom';
import {prepareWorkspaceScroll,setWorkspaceUser} from './workspace-state';
// ui.jsx — общие компоненты: роутер, иконки, модальные окна, уведомления, загрузка данных
import { Children, cloneElement, isValidElement, useId, createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';

/* ============================================================
   Простой роутер на #хэше: #/students/5 → ['students', '5']
   ============================================================ */
const getPath = () => window.location.hash.replace(/^#/, '') || '/';

// История переходов внутри кабинета: «Назад» возвращает туда, откуда пришли,
// а если страницу открыли по ссылке сразу, ведёт в родительский раздел
const visited = [getPath()];
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    const p = getPath();
    if (visited.length > 1 && visited[visited.length - 2] === p) visited.pop();
    else visited.push(p);
  });
}
export const goBack = (fallback = '/') => {
  if (visited.length > 1) window.history.back();
  else navigate(fallback);
};

export function useRoute() {
  const [path, setPath] = useState(getPath);
  useEffect(() => {
    const on = event => {
      prepareWorkspaceScroll(event);
      setPath(getPath());
    };
    window.addEventListener('hashchange', on);
    // Account changes remount this router. Reconcile any change before subscription.
    setPath(getPath());
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return path;
}

export const navigate = (to) => {
  window.location.hash = to;
};

export function Link({ to, className, children, ...rest }) {
  return (
    <a href={`#${to}`} className={className} {...rest}>
      {children}
    </a>
  );
}

// Keep the selected tab visible without moving the page vertically.
export function ScrollTabs({ children, label }) {
  const ref = useRef(null);
  const tabs = Children.toArray(children).filter(isValidElement);
  const selected = tabs.findIndex(child => child.props['aria-selected'] === true);
  useLayoutEffect(() => {
    const rail = ref.current;
    if (!rail) return;
    let stopped = false;
    const reveal = () => {
      if (stopped) return;
      const active = rail.querySelector('[aria-selected="true"]');
      if (!active) return;
      const box = rail.getBoundingClientRect(), item = active.getBoundingClientRect();
      if (item.left < box.left + 8) rail.scrollLeft -= box.left + 8 - item.left;
      else if (item.right > box.right - 8) rail.scrollLeft += item.right - box.right + 8;
    };
    reveal();
    document.fonts?.ready.then(reveal);
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reveal);
    observer?.observe(rail);
    if (!observer) window.addEventListener('resize', reveal);
    return () => { stopped = true; observer?.disconnect(); window.removeEventListener('resize', reveal); };
  }, [selected, tabs.length]);
  const keydown = event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const items = [...ref.current.querySelectorAll('[role="tab"]:not(:disabled)')];
    const index = items.indexOf(document.activeElement);
    if (index < 0 || !items.length) return;
    event.preventDefault();
    event.stopPropagation();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
    items[next].focus({ preventScroll: true });
    items[next].click();
  };
  return <div ref={ref} className="tabs" role="tablist" aria-label={label} onKeyDown={keydown}>
    {tabs.map((child, index) => cloneElement(child, { tabIndex: index === (selected < 0 ? 0 : selected) ? 0 : -1 }))}
  </div>;
}

/* ============================================================
   Загрузка данных: const { data, loading, error, reload } = useLoad(() => api.x(), [deps])
   ============================================================ */
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const fnRef = useRef(fn);
  const requestId = useRef(0);
  fnRef.current = fn;

  const load = useCallback(async (silent = false) => {
    const id = ++requestId.current;
    if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fnRef.current();
      if (id === requestId.current) setState({ data, loading: false, error: null });
    } catch (error) {
      if (id === requestId.current) setState({ data: null, loading: false, error });
    }
  }, []);

  useEffect(() => {
    load();
    return () => { requestId.current++; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const reload=useCallback(()=>load(true),[load]);
  return { ...state, reload };
}

/* ============================================================
   Уведомления
   ============================================================ */
const ToastContext = createContext(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef();
  const show = useCallback((text, type = 'ok') => {
    clearTimeout(timer.current);
    setToast({ text, type });
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className={`toast ${toast.type === 'error' ? 'error' : ''}`} role="status">
          {toast.text}
        </div>
      )}
    </ToastContext.Provider>
  );
}

/* ============================================================
   Модальное окно
   ============================================================ */
const modalStack = [];
let originalBodyOverflow = '';
export function Modal({ title, onClose, children, wide, drawer=false }) {
  const dialog = useRef(null), close = useRef(onClose), opener = useRef(document.activeElement);
  close.current = onClose;
  useEffect(() => {
    const node = dialog.current, previous = opener.current;
    if (!modalStack.length) { originalBodyOverflow = document.body.style.overflow; document.body.style.overflow = 'hidden'; }
    modalStack.push(node);
    const controls = () => [...node.querySelectorAll('button,a[href],input,select,textarea,[tabindex]')].filter(e => !e.disabled && e.tabIndex >= 0 && e.getClientRects().length);
    const frame = requestAnimationFrame(() => { if (modalStack.at(-1) === node && !node.contains(document.activeElement)) (node.querySelector('input:not([type=hidden]):not([disabled]),textarea:not([disabled]),select:not([disabled])') || controls()[0] || node).focus(); });
    const onKey = e => {
      if (modalStack.at(-1) !== node) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close.current(); }
      if (e.key === 'Tab') {
        const items = controls(), first = items[0], last = items.at(-1);
        if (!items.length) { e.preventDefault(); node.focus(); }
        else if (e.shiftKey && (document.activeElement === first || !node.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (document.activeElement === last || !node.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame); document.removeEventListener('keydown', onKey);
      const index = modalStack.indexOf(node); if (index >= 0) modalStack.splice(index, 1);
      if (!modalStack.length) document.body.style.overflow = originalBodyOverflow;
      if (previous?.isConnected && (!modalStack.length || modalStack.at(-1).contains(previous))) previous.focus();
    };
  }, []);
  const content = (
    <div className={`overlay ${drawer ? 'overlay-drawer' : ''}`} onMouseDown={e => e.target === e.currentTarget && close.current()}>
      <div ref={dialog} tabIndex={-1} className={`modal ${wide ? 'modal-wide' : ''} ${drawer ? 'modal-drawer' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head"><h2>{title}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Закрыть"><Icon name="close" /></button></div>
        {children}
      </div>
    </div>
  );
  return document.body ? createPortal(content, document.body) : content;
}

// Форма в модальном окне: сама показывает ошибку и блокирует кнопку на время сохранения
export function useSubmit(fn) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const submit = async (e) => {
    e?.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  return { busy, error, submit, setError };
}

/* ============================================================
   Мелкие компоненты
   ============================================================ */
export const Spinner = () => <div className="spinner" role="status" aria-label="Загрузка" />;

export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <div className="serif">{title}</div>
      {children && <div>{children}</div>}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </div>
  );
}

export function Badge({ tone, children }) {
  return <span className={`badge ${tone ? `badge-${tone}` : ''}`}>{children}</span>;
}

export function Field({ label, hint, children }) {
  const generated = useId();
  let controlId = null;
  const attach = nodes => Children.map(nodes, child => {
    if (!isValidElement(child) || controlId) return child;
    if (((typeof child.type === 'string' && ['input','select','textarea'].includes(child.type)) || child.type.fieldControl) && child.props.type !== 'hidden') {
      controlId = child.props.id || `field-${generated}`;
      return cloneElement(child, {id: controlId, ...(hint ? {'aria-describedby': [child.props['aria-describedby'], `hint-${generated}`].filter(Boolean).join(' ')} : {})});
    }
    if (typeof child.type === 'string' && child.props.children) return cloneElement(child, {}, attach(child.props.children));
    return child;
  });
  const content = attach(children);
  return <div className="field">{label && <label htmlFor={controlId || undefined}>{label}</label>}{content}{hint && <div className="hint" id={`hint-${generated}`}>{hint}</div>}</div>;
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="panel" role="alert">
      <Empty title="Не получилось загрузить" action={onRetry && <button type="button" className="btn btn-secondary" onClick={onRetry}>Обновить</button>}>
        {typeof error === 'string' ? error : error.message || 'Попробуйте ещё раз'}
      </Empty>
    </div>
  );
}

// Блок «Абонемент»: латунные отметки по числу оставшихся занятий
export function PassMarks({ total, remaining }) {
  const shown = Math.min(total, 24);
  const used = Math.max(0, total - remaining);
  return (
    <div className="pass" aria-label={`Осталось ${remaining} из ${total}`}>
      {Array.from({ length: shown }, (_, i) => (
        <i key={i} className={i < used ? 'used' : ''} />
      ))}
    </div>
  );
}

export function Bar({ value }) {
  return (
    <div className="bar" aria-hidden="true">
      <span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

/* ============================================================
   Иконки (линейные, 24×24)
   ============================================================ */
const PATHS = {
  'chevron-right':'m9 5 7 7-7 7',
  'chevron-down':'m5 9 7 7 7-7',
  x:'m6 6 12 12M18 6 6 18',
  home: 'M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z',
  calendar: 'M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z',
  users: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.15a3.5 3.5 0 0 1 0 6.7',
  book: 'M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7h6',
  chart: 'M4 20h16M7 16v-4M12 16V8M17 16v-7',
  wallet: 'M4 7a2 2 0 0 1 2-2h11v4M4 7v11a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2Zm12.5 7.5h.01',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  logout: 'M15 4h3a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-3M10 16l4-4-4-4M14 12H4',
  board: 'M4 5h16v11H4zM9 20h6M12 16v4',
  back: 'M15 18l-6-6 6-6',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4.5 20a7.5 7.5 0 0 1 15 0',
  bulb: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z',
  key: 'M14.5 9.5a4 4 0 1 1-1.2-2.8M14.5 9.5H20v3M17.5 9.5v2.5',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  trash: 'M5 7h14M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3',
  report: 'M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM9 12h6M9 16h6M13 3v5h5',
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  library: 'M4 4h4v16H4zM10 4h4v16h-4zM16.5 4.5l3.5 1-3.6 14.5-3.5-1z',
  video: 'M4 7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM16 10l5-3v10l-5-3',
  send: 'M21 3 10 14M21 3l-7 18-4-7-7-4z',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5',
  clip: 'm20 11.5-7.8 7.8a5 5 0 0 1-7-7l8.2-8.2a3.3 3.3 0 0 1 4.7 4.7l-8.2 8.2a1.7 1.7 0 0 1-2.4-2.4l7.5-7.5',
  quiz: 'M9 5h10M9 12h10M9 19h10M4.5 5l.8.8L7 4M4.5 12l.8.8L7 11M5 18.5h1.5',
  arrowUp: 'M12 19V5M6 11l6-6 6 6',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z',
  shield: 'M12 3 4.5 6v5.5c0 4.6 3.2 8.6 7.5 9.5 4.3-.9 7.5-4.9 7.5-9.5V6zM9 12l2 2 4-4',
  arrowDown: 'M12 5v14M6 13l6 6 6-6',
  layers: 'M12 4 3 8.5l9 4.5 9-4.5zM3 12.5l9 4.5 9-4.5M3 16.5l9 4.5 9-4.5',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  cards: 'M8 4h11a1 1 0 0 1 1 1v12M5 7h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z',
  sound: 'M5 9.5h3l4-3.5v12l-4-3.5H5zM16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11',
  play: 'M8 5.5v13l10-6.5z',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM20 20l-4-4',
  star: 'm12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
};

export function Icon({ name, size = 18 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      width={size}
      height={size}
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

/* ============================================================
   Черновики: незаконченная форма или ответ сохраняются в браузере и возвращаются при следующем открытии.
   Ключ включает пользователя, чтобы на общем компьютере черновики разных людей не смешивались.
   ============================================================ */
let draftUser = 'anon';
export const setDraftUser = (id) => { draftUser = id ? String(id) : 'anon'; setWorkspaceUser(id); };
const draftKey = (key) => `lf-draft:${draftUser}:${key}`;
const DRAFT_DAYS = 30;

export function readDraft(key) {
  try {
    const raw = localStorage.getItem(draftKey(key));
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || Date.now() - d.at > DRAFT_DAYS * 864e5) { localStorage.removeItem(draftKey(key)); return null; }
    return d;
  } catch { return null; }
}
export function writeDraft(key, value) {
  try { localStorage.setItem(draftKey(key), JSON.stringify({ at: Date.now(), value })); } catch { /* хранилище недоступно или переполнено */ }
}
export function clearDraft(key) {
  try { localStorage.removeItem(draftKey(key)); } catch { /* нет хранилища */ }
}
// Сохраняет value через паузу после последнего изменения. enabled=false — не сохранять (например, пока форма не тронута)
export function useDraftSave(key, value, enabled = true, delay = 500) {
  const owner=draftUser;
  const json = JSON.stringify(value);
  useEffect(() => {
    if (!key || !enabled) return undefined;
    const t=setTimeout(()=>{if(draftUser===owner)writeDraft(key,value);},delay);
    return () => clearTimeout(t);
  }, [key, json, enabled,owner]); // eslint-disable-line react-hooks/exhaustive-deps
}
// Плашка «Черновик восстановлен»
export function DraftNotice({ at, onReset, text = 'Восстановлен несохранённый черновик' }) {
  if (!at) return null;
  const d = new Date(at);
  const when = d.toDateString() === new Date().toDateString()
    ? `сегодня в ${d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  return (
    <div className="draft-notice" role="status">
      <Icon name="note" size={16} />
      <span>{text} ({when}).</span>
      {onReset && <button type="button" className="btn btn-quiet btn-sm" onClick={onReset}>Начать заново</button>}
    </div>
  );
}
