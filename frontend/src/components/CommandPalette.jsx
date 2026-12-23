// components/CommandPalette.jsx — быстрый поиск и действия (Ctrl+K / ⌘K или «/»)
import {paymentIntent} from '../workday.js';
import { givenName } from '../format';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api';
import { Icon, navigate } from '../ui';
import { NewLessonModal, PaymentModal, StudentModal } from '../pages/tutor/modals';
import { useNavigationHistory } from './NavigationHistory';

const norm = (s) => s.toLowerCase().replace(/ё/g, 'е');

// Каждое слово запроса должно найтись в тексте команды
const match = (q, text) => norm(q).split(/\s+/).filter(Boolean).every((w) => norm(text).includes(w));

// Синонимы для умного поиска
const SYNONYMS = {
  'оплата': ['доход', 'финансы', 'деньги', 'платеж'],
  'урок': ['занятие', 'lesson'],
  'задание': ['homework', 'дз'],
  'ученик': ['student'],
  'расписание': ['уроки', 'schedule'],
  'словарь': ['слова', 'карточки', 'words'],
};

export const synonymMatch = (q, text) => {
  const value=norm(text);
  return norm(q).split(/\s+/).filter(Boolean).every(word=>{
    const groups=Object.entries(SYNONYMS).filter(([key,values])=>[key,...values].some(v=>v===word));
    return [word,...groups.flatMap(([key,values])=>[key,...values])].some(v=>value.includes(v));
  });
};

export function usePaletteHotkey(setOpen) {
  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable;
      if ((e.key === 'k' || e.key === 'K' || e.key === 'л' || e.key === 'Л') && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === '/' && !typing) {
        e.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [setOpen]);
}

export default function CommandPalette({ open, onClose, role, nav }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [data, setData] = useState({ students: [], groups: [] });
  const [modal, setModal] = useState(null);
  const input = useRef(null), dialog = useRef(null), close = useRef(onClose);
  close.current = onClose;
  const list = useRef(null);
  const tutor = role === 'tutor';
  const { recent } = useNavigationHistory();

  useEffect(() => {
    if (!open) return;
    setQ('');
    setSel(0);
    if (tutor) {
      Promise.all([api.students('active').catch(() => []), api.groups().catch(() => [])]).then(([students, groups]) => setData({ students, groups }));
    }
  }, [open, tutor]);

  useLayoutEffect(() => {
    if (!open || modal || !dialog.current) return;
    const node=dialog.current, previous=document.activeElement;
    input.current?.focus();
    const controls=()=>[...node.querySelectorAll('input,button,a[href],[tabindex]')].filter(e=>!e.disabled&&e.tabIndex>=0&&e.getClientRects().length);
    const key=e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close.current();}
      if(e.key==='Tab'){
        const list=controls(), first=list[0],last=list.at(-1);
        if(!list.length){e.preventDefault();node.focus();}
        else if(e.shiftKey&&(document.activeElement===first||!node.contains(document.activeElement))){e.preventDefault();last.focus();}
        else if(!e.shiftKey&&(document.activeElement===last||!node.contains(document.activeElement))){e.preventDefault();first.focus();}
      }
    };
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('keydown',key);if(previous?.isConnected)previous.focus({preventScroll:true});};
  },[open,modal]);

  const commands = useMemo(() => {
    const go = (to) => () => navigate(to);
    const out = [];

    // Недавние страницы (только если есть история и нет запроса)
    if (!q.trim() && recent.length > 0) {
      const recentItems = recent.slice(0, 5).map(path => {
        const navItem = nav.find(n => n.to === path || path.startsWith(n.to + '/'));
        if (navItem) {
          return { group: 'Недавние', icon: navItem.icon, label: navItem.label, run: go(path), path };
        }
        return null;
      }).filter(Boolean);
      out.push(...recentItems);
    }

    out.push({group:'Разделы',icon:'layers',label:'Мои курсы',keywords:'купленные назначенные практика',run:go('/marketplace/mine')});
    if(tutor)out.push({group:'Разделы',icon:'grid',label:'Курсы Lessonfold',keywords:'магазин витрина маркетплейс',run:go('/marketplace')});
    // Разделы
    for (const n of nav) out.push({ group: 'Разделы', icon: n.icon, label: n.label, run: go(n.to) });

    if (tutor) {
      out.push(
        { group: 'Действия', icon: 'plus', label: 'Новое занятие', run: () => setModal({ type: 'lesson' }), keywords: 'урок lesson создать' },
        { group: 'Действия', icon: 'book', label: 'Новое задание', run: go('/homework/new'), keywords: 'дз homework' },
        { group: 'Действия', icon: 'users', label: 'Новый ученик', run: () => setModal({ type: 'student' }), keywords: 'student' },
        { group: 'Действия', icon: 'users', label: 'Группы', run: go('/groups') },
        { group: 'Действия', icon: 'library', label: 'Новое упражнение', run: go('/library/new?kind=game') },
        { group: 'Действия', icon: 'play', label: 'Загрузить HTML-урок', run: go('/library/new?kind=html') },
      );
      for (const s of data.students) {
        const first = s.full_name;
        out.push(
          { group: 'Ученики', icon: 'users', label: s.full_name, hint: [s.level, s.textbook].filter(Boolean).join(', '), run: go(`/students/${s.id}`), keywords: s.login },
          { group: 'Ученики', icon: 'plus', label: `Занятие: ${first}`, run: () => setModal({ type: 'lesson', studentId: s.id }), secondary: true, keywords: 'урок lesson' },
          { group: 'Ученики', icon: 'book', label: `Задание: ${first}`, run: go(`/homework/new?student=${s.id}`), secondary: true, keywords: 'дз homework' },
          { group: 'Ученики', icon: 'wallet', label: `Оплата: ${first}`, run: () => setModal({ type: 'payment', student: s }), secondary: true, keywords: 'деньги финансы' },
          { group: 'Ученики', icon: 'cards', label: `Словарь: ${first}`, run: go(`/students/${s.id}/words`), secondary: true, keywords: 'слова карточки' },
          { group: 'Ученики', icon: 'layers', label: `Курс: ${first}`, run: go(`/students/${s.id}/course`), secondary: true },
        );
      }
      for (const g of data.groups) {
        out.push({ group: 'Группы', icon: 'users', label: g.name, hint: g.members.map((m) => givenName(m.full_name)).join(', '), run: go(`/groups/${g.id}`) });
      }
    } else {
      out.push(
        { group: 'Действия', icon: 'play', label: 'Повторить слова', run: go('/words'), keywords: 'словарь карточки' },
        { group: 'Действия', icon: 'calendar', label: 'Записаться или перенести занятие', run: go('/schedule'), keywords: 'урок расписание' },
      );
    }
    return out;
  }, [nav, tutor, data, q, recent]);

  // Умный поиск с синонимами
  const shown = useMemo(() => {
    if (!q.trim()) {
      return commands.filter((c) => !c.secondary && (c.group === 'Недавние' || c.group !== 'Ученики' && c.group !== 'Группы'));
    }

    const pay=tutor&&paymentIntent(q);
    if(pay)return data.students.filter(s=>match(pay.name,s.full_name)).map(s=>({
      label:'Оплата: '+s.full_name+' · '+pay.amount+' ₽', group:'Проверить перед сохранением', hint:s.subject||s.login,icon:'wallet',
      run:()=>setModal({type:'payment',student:s,amount:pay.amount})
    }));
    const list2 = commands.filter((c) => {
      const searchText = `${c.label} ${c.hint || ''} ${c.keywords || ''}`;
      return synonymMatch(q, searchText);
    });
    return list2.slice(0, 40);
  }, [q, commands,tutor,data]);

  useEffect(() => {
    setSel(0);
    if (list.current) list.current.scrollTop=0;
  }, [q]);
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const run = (c) => {
    if (!c) return;
    const keepOpenForModal = ['Новое занятие', 'Новый ученик'].includes(c.label) || /^(Занятие|Оплата): /.test(c.label);
    c.run();
    if (!keepOpenForModal) onClose();
  };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((i) => Math.min(i + 1, shown.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); run(shown[sel]); }
  };

  const closeModal = () => { setModal(null); onClose(); };

  if (!open && !modal) return null;
  let lastGroup = null;
  return (
    <>
      {open && !modal && (
        <div className="overlay palette-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
          <div ref={dialog} tabIndex={-1} className="palette" role="dialog" aria-modal="true" aria-label="Быстрый поиск">
            <div className="palette-input">
              <Icon name="search" size={18} />
              <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey} id="palette-q"
                placeholder={tutor ? 'Ученик, группа или действие: «оплата Анна 1500», «задание»' : 'Куда перейти?'} aria-label="Поиск" autoComplete="off" />
              <kbd>Esc</kbd>
            </div>
            <div className="palette-list" ref={list} role="listbox" aria-label="Результаты поиска">
              {!shown.length && <div className="palette-empty">Ничего не нашлось</div>}
              {shown.map((c, i) => {
                const head = c.group !== lastGroup ? (lastGroup = c.group) : null;
                return (
                  <div key={`${c.group}-${c.label}-${i}`}>
                    {head && <div className="palette-group">{head}</div>}
                    <button role="option" aria-selected={i === sel} className="palette-item" onClick={() => run(c)}>
                      <Icon name={c.icon} size={17} />
                      <span className="palette-label">{c.label}</span>
                      {c.hint && <span className="palette-hint">{c.hint}</span>}
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="palette-foot">↑ ↓ выбрать · Enter открыть · Ctrl K или / из любого места</div>
          </div>
        </div>
      )}
      {modal?.type === 'lesson' && <NewLessonModal studentId={modal.studentId} onClose={closeModal} onSaved={() => { closeModal(); navigate('/schedule'); }} />}
      {modal?.type === 'student' && <StudentModal onClose={closeModal} onSaved={(s) => { closeModal(); navigate(`/students/${s.id}/access`); }} />}
      {modal?.type === 'payment' && (
        <PaymentModal initialAmount={modal.amount} student={modal.student} onClose={closeModal} onSaved={closeModal} />
      )}
    </>
  );
}
