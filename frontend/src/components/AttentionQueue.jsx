import { useState } from 'react';
import { Icon, Link } from '../ui';
import { dayMonth, time, rub } from '../format';

function Group({ title, icon, items, render, more }) {
  const [expanded, setExpanded] = useState(false);
  if (!items.length) return null;
  return (
    <details className="queue-group">
      <summary>
        <Icon name={icon} />
        <span>{title}</span>
        <b>{items.length}</b>
        <Icon name="chevron-right" size={16} />
      </summary>
      <div className="queue-list">
        {items.slice(0, expanded ? items.length : 4).map(render)}
        {items.length > 4 && (
          <button
            type="button"
            className="queue-more"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? 'Свернуть список' : 'Ещё ' + (items.length - 4)}
          </button>
        )}
        {more}
      </div>
    </details>
  );
}

function Item({ name, detail, action, to, onClick }) {
  const body = (
    <>
      <span>
        <strong>{name}</strong>
        <small>{detail}</small>
      </span>
      <span>{action}</span>
    </>
  );
  return to ? (
    <Link className="queue-item" to={to}>
      {body}
    </Link>
  ) : (
    <button className="queue-item" type="button" onClick={onClick}>
      {body}
    </button>
  );
}

export default function AttentionQueue({ attention, onLesson }) {
  const { homework_to_check: work, unmarked_lessons: lessons, payments } = attention;
  const count = work.length + lessons.length + payments.length;
  return (
    <section className="daylight-attention" aria-label="Требует внимания">
      <h2>Требует внимания</h2>
      {!count && <p>Всё в порядке. Срочных дел пока нет.</p>}
      <div className="queue-groups">
        <Group
          title="Проверить работы"
          icon="book"
          items={work}
          more={
            <Link className="queue-more" to="/homework?status=submitted">
              Все работы на проверке →
            </Link>
          }
          render={(h) => (
            <Item
              key={h.id}
              name={h.student_name}
              detail={h.title}
              action="Проверить"
              to={`/homework/${h.assignment_id}/review/${h.id}`}
            />
          )}
        />
        <Group
          title="Отметить занятия"
          icon="clock"
          items={lessons}
          render={(l) => (
            <Item
              key={l.id}
              name={l.student_name}
              detail={[dayMonth(l.starts_at) + ' в ' + time(l.starts_at), l.subject, l.topic]
                .filter(Boolean)
                .join(' · ')}
              action="Открыть"
              onClick={() => onLesson(l)}
            />
          )}
        />
        <Group
          title="Проверить оплаты"
          icon="wallet"
          items={payments}
          render={(p) => (
            <Item
              key={p.student_id}
              name={p.student_name}
              detail={
                p.balance < 0
                  ? 'К оплате ' + rub(-p.balance)
                  : p.lessons_remaining == null
                    ? 'Проверить абонемент'
                    : 'Осталось занятий — ' + p.lessons_remaining
              }
              to={`/students/${p.student_id}/finance`}
              action="К оплатам"
            />
          )}
        />
      </div>
    </section>
  );
}
