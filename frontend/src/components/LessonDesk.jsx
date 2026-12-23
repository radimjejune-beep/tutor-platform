import { useState, useEffect } from 'react';
import TeachingNotes from './TeachingNotes.jsx';
import { api } from '../api';
import { useSubmit, useToast, readDraft, writeDraft, clearDraft, Link } from '../ui';
import { lessonOutline, stages } from '../workday.js';

export const deskKey = (id) => 'lesson-desk:' + id;
export function useLessonDesk(id, tutor) {
  const key = deskKey(id);
  const [entry, setEntry] = useState(() => ({ key, value: tutor ? readDraft(key)?.value || {} : {} }));
  const data = entry.key === key ? entry.value : tutor ? readDraft(key)?.value || {} : {};
  function change(patch) {
    setEntry((old) => ({ key, value: { ...(old.key === key ? old.value : data), ...patch } }));
  }
  useEffect(() => {
    if (tutor && entry.key === key && Object.keys(entry.value).length) writeDraft(key, entry.value);
  }, [entry, tutor, key]);
  function reset() {
    clearDraft(key);
    setEntry({ key, value: {} });
  }
  return { data, change, reset };
}

function LessonTimer({ minutes, clock, change }) {
  const [now, setNow] = useState(Date.now);
  const [phase, setPhase] = useState(0);
  const plan = stages(minutes);
  const deadline = clock?.end;
  const remain = deadline
    ? Math.max(0, Math.ceil((deadline - now) / 1000))
    : (clock?.left ?? plan[phase][1] * 60);
  useEffect(() => {
    if (!deadline || !remain) return;
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, [deadline, remain > 0]);
  return (
    <div className="lf-timer">
      <div className="lf-phases">
        {plan.map(([title, n], i) => (
          <button
            type="button"
            key={title}
            aria-pressed={(clock?.index ?? phase) === i}
            onClick={() => {
              setPhase(i);
              change({ clock: { index: i, left: n * 60 } });
            }}
          >
            {title}
            <small>{n} мин</small>
          </button>
        ))}
      </div>
      <div className="lf-spread">
        <time role="timer">
          {String(Math.floor(remain / 60)).padStart(2, '0')}:{String(remain % 60).padStart(2, '0')}
        </time>
        <button
          className="btn btn-secondary btn-sm"
          onClick={() => {
            const index = clock?.index ?? phase;
            setNow(Date.now());
            change({
              clock:
                deadline && remain
                  ? { index, left: remain }
                  : { index, end: Date.now() + (remain || plan[index][1] * 60) * 1000 },
            });
          }}
        >
          {!remain ? 'Ещё раз' : deadline ? 'Пауза' : 'Старт'}
        </button>
      </div>
      <span className="small muted" role="status">
        {remain ? 'Выберите этап, чтобы настроить таймер.' : 'Этап завершён. Перейдите к следующему.'}
      </span>
    </div>
  );
}
function QuickWord({ lesson, desk }) {
  const [term, setTerm] = useState(''),
    [translation, setTranslation] = useState('');
  const [repeat, setRepeat] = useState(false);
  const toast = useToast();
  const save = useSubmit(async () => {
    const word = term.trim();
    const r = await api.addWords(
      lesson.student_id,
      [{ term: word, translation: translation.trim() || null }],
      lesson.subject || undefined,
      repeat || undefined,
    );
    if (r.added || repeat) desk.change({ words: [...new Set([...(desk.data.words || []), word])] });
    toast(repeat ? 'Карточка на повторении' : r.added ? 'Карточка добавлена ученику' : 'Карточка обновлена');
    setRepeat(false);
    setTerm('');
    setTranslation('');
  });
  return (
    <form className="lf-flow" onSubmit={save.submit}>
      <div className="lf-spread">
        <b>В карточки ученика</b>
        <button
          type="button"
          className="btn btn-quiet btn-sm"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const selection = window.getSelection()?.toString().trim();
            if (selection) setTerm(selection.slice(0, 200));
            else toast('Сначала выделите слово на странице');
          }}
        >
          Из выделения
        </button>
      </div>
      <input
        className="input"
        value={term}
        aria-label="Слово или понятие"
        placeholder="Слово или понятие"
        maxLength={200}
        disabled={save.busy}
        onChange={(e) => setTerm(e.target.value)}
      />
      <input
        className="input"
        value={translation}
        aria-label="Перевод или определение"
        placeholder={repeat ? 'Обязательно для повторения' : 'Перевод или определение'}
        maxLength={300}
        disabled={save.busy}
        onChange={(e) => setTranslation(e.target.value)}
      />
      <label className="check">
        <input
          type="checkbox"
          checked={repeat}
          disabled={save.busy}
          onChange={(e) => setRepeat(e.target.checked)}
        />
        Повторить ошибку
      </label>
      {repeat && (
        <small>
          Начать повторение с сегодняшнего дня. После верных ответов интервалы составят 1, 3 и 7 дней. У
          существующей карточки прогресс сбросится.
        </small>
      )}
      {save.error && <p role="alert">{save.error}</p>}
      <button
        type="submit"
        className="btn btn-secondary btn-sm"
        disabled={!term.trim() || save.busy || (repeat && !translation.trim())}
      >
        {repeat ? 'На повторение' : 'Добавить в карточки'}
      </button>
      {desk.data.words?.length > 0 && <small>{desk.data.words.join(' · ')}</small>}
    </form>
  );
}

export default function LessonDesk({ lesson: l, desk, finish }) {
  const { data, change } = desk;
  const { done, pending } = lessonOutline(l, data);
  const [open, setOpen] = useState(false);
  return (
    <section className="lf-desk">
      <button type="button" className="lf-toggle" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>
          <small>Только преподавателю</small>
          <strong>План занятия</strong>
        </span>
        <span>
          {l.items.length ? done.length + ' из ' + l.items.length + ' · ' : ''}
          {open ? 'Свернуть' : 'Открыть'} <b aria-hidden="true">{open ? '−' : '+'}</b>
        </span>
      </button>
      {open && (
        <div className="lf-desk-body">
          <div className="lf-flow">
            <LessonTimer minutes={l.duration_min} clock={data.clock} change={change} />
            <TeachingNotes student={{ id: l.student_id, full_name: l.student_name, subject: l.subject }} />
            {l.private_notes && <p className="small lf-private">{l.private_notes}</p>}
            <label className="lf-flow">
              <b>Для следующего урока</b>
              <textarea
                className="textarea"
                maxLength={Math.max(0, 4998 - (l.private_notes || '').length)}
                placeholder="Частые ошибки, что повторить…"
                value={data.note || ''}
                onChange={(e) => change({ note: e.target.value })}
              />
            </label>
            <small className="muted">
              Черновик в этом браузере. Заметка попадёт только в ваше поле при завершении урока.
            </small>
          </div>
          <div className="lf-flow">
            <b>Что успели пройти</b>
            {!l.items.length && (
              <p className="small muted">Добавьте материалы из библиотеки ниже. Они появятся здесь.</p>
            )}
            {l.items.map((item) => (
              <label key={item.id} className="lf-task">
                <input
                  type="checkbox"
                  checked={!!data.checked?.[item.id]}
                  onChange={(e) => change({ checked: { ...data.checked, [item.id]: e.target.checked } })}
                />
                {item.title || 'Упражнение'}
              </label>
            ))}
            {pending.length > 0 && (
              <Link
                className="small"
                to={`/homework/new?lesson=${l.id}&subject=${encodeURIComponent(l.subject || '')}&student=${l.student_id}&items=${pending.map((i) => i.id).join(',')}`}
              >
                В черновик ДЗ · {pending.length}
              </Link>
            )}
            <button type="button" className="btn" onClick={finish}>
              Подвести итоги
            </button>
            <small className="muted">
              Отмеченные задания и новые карточки войдут в текст. Вы сможете его отредактировать.
            </small>
          </div>
          <QuickWord lesson={l} desk={desk} />
        </div>
      )}
    </section>
  );
}
