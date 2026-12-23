import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './DaylightIcon.jsx';
import { journalWeek, shiftDay } from '../journal-calendar.js';
import { dayMonth } from '../format';
export default function JournalWeek({ date, onChange, today }) {
  const dates = journalWeek(date),
    selected = useRef(null),
    root = useRef(null),
    [line, setLine] = useState({ x: 0, top: 62, height: 48 });
  const labels = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  useLayoutEffect(() => {
    const measure = () => {
      if (selected.current && root.current) {
        const a = selected.current.getBoundingClientRect(),
          b = root.current.getBoundingClientRect(),
          agenda = root.current
            .closest('.teacher-journal')
            ?.querySelector('.journal-book')
            ?.getBoundingClientRect();
        setLine({
          x: a.left + a.width / 2 - b.left,
          top: a.bottom - b.top,
          height: Math.max(0, (agenda?.top ?? a.bottom + 48) - a.bottom),
          reversed:
            a.left + a.width / 2 - b.left <
            parseFloat(getComputedStyle(root.current).getPropertyValue('--agenda-spine')),
        });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root.current);
    observer.observe(root.current.closest('.teacher-journal'));
    document.fonts.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [date]);
  useEffect(() => {
    const el = selected.current,
      list = root.current?.querySelector('.daylight-week-days');
    if (!el || !list) return;
    const a = el.getBoundingClientRect(),
      b = list.getBoundingClientRect();
    if (a.left < b.left) list.scrollLeft -= b.left - a.left;
    if (a.right > b.right) list.scrollLeft += a.right - b.right;
  }, [date]);
  const keys = (e, index) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const valid = dates
        .map((d, i) => (d >= '2000-01-01' && d <= '2099-12-31' ? i : -1))
        .filter((i) => i >= 0),
      at = valid.indexOf(index),
      next =
        e.key === 'Home'
          ? valid[0]
          : e.key === 'End'
            ? valid.at(-1)
            : valid[(at + (e.key === 'ArrowRight' ? 1 : valid.length - 1)) % valid.length];
    if (next === undefined) return;
    onChange(dates[next]);
    requestAnimationFrame(() =>
      root.current?.querySelector(`[data-day="${dates[next]}"]`)?.focus({ preventScroll: true }),
    );
  };
  return (
    <div
      className="daylight-week"
      ref={root}
      style={{
        '--day-origin': `${line.x}px`,
        '--day-start': `${line.top}px`,
        '--day-height': `${line.height}px`,
      }}
    >
      <div className="daylight-week-range">
        <button
          className="icon-btn"
          type="button"
          aria-label="Предыдущая неделя"
          disabled={shiftDay(date, -7) < '2000-01-01'}
          onClick={() => onChange(shiftDay(date, -7))}
        >
          <Icon name="back" size={18} />
        </button>
        <span>
          {dayMonth(new Date(dates[0] + 'T12:00:00'))} — {dayMonth(new Date(dates[6] + 'T12:00:00'))}
        </span>
        <button
          className="icon-btn"
          type="button"
          aria-label="Следующая неделя"
          disabled={shiftDay(date, 7) > '2099-12-31'}
          onClick={() => onChange(shiftDay(date, 7))}
        >
          <Icon name="chevron-right" size={18} />
        </button>
      </div>
      <div
        className="daylight-week-days"
        role="group"
        aria-label="Дни недели"
        onScroll={() => {
          if (selected.current && root.current) {
            const a = selected.current.getBoundingClientRect(),
              b = root.current.getBoundingClientRect(),
              agenda = root.current
                .closest('.teacher-journal')
                ?.querySelector('.journal-book')
                ?.getBoundingClientRect();
            setLine({
              x: a.left + a.width / 2 - b.left,
              top: a.bottom - b.top,
              height: Math.max(0, (agenda?.top ?? a.bottom + 48) - a.bottom),
              reversed:
                a.left + a.width / 2 - b.left <
                parseFloat(getComputedStyle(root.current).getPropertyValue('--agenda-spine')),
            });
          }
        }}
      >
        {dates.map((d, i) => (
          <button
            ref={d === date ? selected : undefined}
            data-day={d}
            className={d === date ? 'selected' : ''}
            key={d}
            type="button"
            disabled={d < '2000-01-01' || d > '2099-12-31'}
            aria-pressed={d === date}
            aria-current={d === today ? 'date' : undefined}
            onClick={() => onChange(d)}
            onKeyDown={(e) => keys(e, i)}
          >
            <span>{labels[i]}</span> <b>{Number(d.slice(-2))}</b>
            <span className="sr-only">
              {' ' + dayMonth(new Date(d + 'T12:00:00')).replace(/^\d+\s*/, '')}
            </span>
          </button>
        ))}
      </div>
      <span
        className={`daylight-day-connection ${line.reversed ? 'reversed' : ''}`}
        aria-hidden="true"
      />
    </div>
  );
}
