import { useState } from 'react';
import { Modal, useLoad, Spinner, ErrorBox } from '../ui';
import { time, dayMonth, weekday, dayKey } from '../format';
import { api } from '../api';
import { openings } from '../workday.js';

export default function Openings({ week, onClose, onSelect }) {
  const [duration, setDuration] = useState(60);
  const [range, setRange] = useState('9-21');
  const [start, end] = range.split('-').map(Number);
  const until = new Date(week);
  until.setDate(week.getDate() + 7);
  // Include lessons starting on Sunday night and all subjects, even with a filter active.
  const list = useLoad(
    () =>
      Promise.all([
        api.lessons({ from: new Date(+week - 86400000).toISOString(), to: until.toISOString() }),
        api.bookingSettings(),
      ]),
    [+week],
  );
  const days = new Map();
  for (const slot of list.data ? openings(list.data[0], week, duration, start, end) : []) {
    if (list.data[1].closed_dates?.includes(dayKey(slot))) continue;
    const label = weekday(slot) + ' · ' + dayMonth(slot);
    if (!days.has(label)) days.set(label, []);
    days.get(label).push(slot);
  }
  return (
    <Modal title="Свободное время" onClose={onClose}>
      <div className="lf-flow">
        <p className="small muted">
          По всем занятиям недели с {dayMonth(week)}. Начало каждые полчаса по времени устройства. Исключены
          даты отпуска и выходные из настроек записи. Личные дела не учитываются.
        </p>
        <div className="lf-spread">
          <label>
            Длительность
            <select className="input" value={duration} onChange={(e) => setDuration(+e.target.value)}>
              {[30, 45, 60, 75, 90, 120].map((d) => (
                <option key={d} value={d}>
                  {d} мин
                </option>
              ))}
            </select>
          </label>
          <label>
            Время дня
            <select className="input" value={range} onChange={(e) => setRange(e.target.value)}>
              {['9-21', '7-12', '12-17', '17-23', '0-24'].map((r) => (
                <option key={r} value={r}>
                  {r.replace('-', ':00 – ')}:00
                </option>
              ))}
            </select>
          </label>
        </div>
        {list.loading ? (
          <Spinner />
        ) : list.error ? (
          <ErrorBox error={list.error} onRetry={list.reload} />
        ) : days.size ? (
          [...days].map(([label, slots], i) => (
            <details key={label} open={!i} className="lf-disclosure">
              <summary>{label}</summary>
              <div className="row wrap" style={{ gap: 6 }}>
                {slots.map((slot) => (
                  <button
                    className="btn btn-secondary btn-sm"
                    key={+slot}
                    onClick={() => onSelect(slot, duration)}
                  >
                    {time(slot)}
                  </button>
                ))}
              </div>
            </details>
          ))
        ) : (
          <p>На этой неделе подходящих окон нет. Попробуйте другой период.</p>
        )}
      </div>
    </Modal>
  );
}
