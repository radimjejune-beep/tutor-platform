// components/Notifications.jsx — колокольчик: счётчик непрочитанных и список уведомлений
import { useContext, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {NotificationContext} from './NotificationCenter.jsx';
import { Icon, navigate, Spinner } from '../ui';
import { relativeDay, time } from '../format';

export default function NotificationBell({ path, compact }) {
  const {unread,items,error,openId,setOpenId,loadItems,readOne,readAll,marking}=useContext(NotificationContext);
  const bellId=useId(),open=openId===bellId,setOpen=value=>setOpenId(value?bellId:null);
  const [pos, setPos] = useState(null); // в боковом меню окно ставим поверх страницы, чтобы меню его не обрезало
  const box = useRef(null);
  const panel = useRef(null);
  // Панель выносим в body: так её не обрежет прокрутка или анимация меню
  const wrap = (node) => (compact ? node : createPortal(node, document.body));

  // Закрыть по клику мимо и по Escape
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => box.current && !box.current.contains(e.target) && !(panel.current && panel.current.contains(e.target)) && setOpen(false);
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const toggle = () => {
    if (!open) {
      loadItems();
    }
    if (!open && !compact && box.current) {
      const r = box.current.getBoundingClientRect();
      const width = Math.min(380, window.innerWidth - 32);
      setPos({ position: 'fixed', top: Math.min(r.bottom + 6, window.innerHeight - 200), left: Math.max(16, Math.min(r.left, window.innerWidth - width - 16)), width });
    }
    setOpen(!open);
  };

  const go = (n) => {
    if (!n.read_at) {
      readOne(n);
    }
    setOpen(false);
    if (n.link) navigate(n.link);
  };
  return (
    <div className={`bell ${compact ? 'compact' : ''}`} ref={box}>
      <button className={compact ? 'icon-btn' : 'bell-btn'} onClick={toggle} aria-expanded={open} aria-label={`Уведомления${unread ? `: ${unread} новых` : ''}`}>
        <Icon name="bell" size={compact ? 20 : 18} />
        {!compact && <span>Уведомления</span>}
        {unread > 0 && <span className="bell-count">{unread > 99 ? '99+' : unread}</span>}
      </button>
      {open && (
        wrap(<div className="bell-panel" role="dialog" aria-label="Уведомления" ref={panel} style={!compact && pos ? pos : undefined}>
          <div className="bell-head">
            <span className="meta-label">Уведомления</span>
            {unread > 0 && <button className="btn btn-quiet btn-sm" disabled={marking} onClick={readAll}>{marking?'Отмечаем…':'Прочитать все'}</button>}
          </div>
          <div className="bell-list">
            {!items && !error && <Spinner />}
            {error && <div className="bell-empty" role="alert"><p>{error}</p><button className="btn btn-outline btn-sm" onClick={loadItems}>Попробовать ещё раз</button></div>}
            {items && !items.length && <div className="bell-empty">Пока ничего нового. Здесь появятся задания, оценки, переносы и итоги уроков.</div>}
            {(items || []).map((n) => (
              <button key={n.id} className={`bell-item ${n.read_at ? '' : 'unread'}`} onClick={() => go(n)}>
                <span className="bell-title">{n.title}</span>
                {n.body && <span className="bell-body" title={n.body}>{n.body}</span>}
                <span className="bell-when">{relativeDay(n.created_at)}, {time(n.created_at)}</span>
              </button>
            ))}
          </div>
        </div>)
      )}
    </div>
  );
}
