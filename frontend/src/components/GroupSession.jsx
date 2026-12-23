import { useState } from 'react';
import { api } from '../api';
import { Modal, Link, useLoad, Spinner, ErrorBox, useToast, useSubmit } from '../ui';
import { LESSON_STATUS, rub, time } from '../format';
import { GroupFinishModal } from './GroupLesson';

export function GroupSessionButton({ lesson, onDone, label = 'Отменить занятие' }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && (
        <GroupSession
          lesson={lesson}
          confirmFirst
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            onDone();
          }}
        />
      )}
    </>
  );
}

export default function GroupSession({ lesson, confirmFirst = false, onClose, onDone, onIndividual }) {
  const id = lesson.group_id;
  const data = useLoad(() => api.groupSession(id, lesson.starts_at), [id, lesson.starts_at]);
  const [mode, setMode] = useState(confirmFirst ? 'cancel' : 'view');
  const toast = useToast(),
    s = data.data;
  const save = useSubmit(async () => {
    const result = await api.cancelGroupLesson(id, s.starts_at, s.revision);
    if (result.subscriptions == null) throw Error('Сервер ещё обновляется. Проверьте статус занятия.');
    toast(
      result.cancelled
        ? [
            'Занятие отменено',
            result.subscriptions ? 'Возвращено в абонементы — ' + result.subscriptions : '',
            result.amount ? 'Сняты начисления на ' + rub(result.amount) : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : 'Занятие уже отменено',
    );
    onDone();
  });
  if (s && mode === 'finish')
    return (
      <GroupFinishModal
        groupId={id}
        session={{ ...s, summary: lesson.summary, private_notes: lesson.private_notes }}
        onClose={() => setMode('view')}
        onDone={onDone}
      />
    );
  const cancel = mode === 'cancel';
  const date = new Date(lesson.starts_at);
  const when =
    date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) + ' · ' + time(date);
  return (
    <Modal
      title={cancel ? 'Отменить занятие для всей группы?' : 'Занятие группы'}
      onClose={() => {
        if (!save.busy) onClose();
      }}
    >
      {data.loading ? (
        <Spinner />
      ) : data.error ? (
        <ErrorBox error={data.error} onRetry={data.reload} />
      ) : (
        <div className="lf-session">
          <div className="lf-stamp">
            <strong>{s.group_name}</strong>
            <span>{when}</span>
            {s.topic && <span>{s.topic}</span>}
          </div>
          {!s.students.length ? (
            <p>Занятие уже отменено.</p>
          ) : (
            <>
              {cancel && (
                <p>
                  Изменится только эта встреча. Участники получат уведомление. Задания, оплаченные суммы и
                  пройденные темы останутся без изменений.
                </p>
              )}
              {s.students.map((m) => (
                <div className="lf-impact" key={m.lesson_id}>
                  <span>
                    <b>{m.student_name}</b>
                    <small>{LESSON_STATUS[m.status]?.label}</small>
                  </span>
                  {cancel ? (
                    <strong>
                      {m.subscription
                        ? 'Вернётся 1 занятие'
                        : m.amount
                          ? 'Снять начисление ' + rub(m.amount)
                          : 'Без списания'}
                    </strong>
                  ) : (
                    onIndividual && (
                      <button className="btn btn-secondary btn-sm" onClick={() => onIndividual(m.lesson_id)}>
                        Карточка
                      </button>
                    )
                  )}
                </div>
              ))}
              {cancel && (
                <p className="small muted">
                  Пересчёт меняет учёт занятий и баланс в кабинете. Деньги на карту автоматически не
                  переводятся.
                </p>
              )}
              {save.error && (
                <div role="alert" className="alert">
                  {save.error}
                </div>
              )}
              <div className="modal-actions">
                {cancel ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={save.busy}
                      onClick={confirmFirst ? onClose : () => setMode('view')}
                    >
                      Оставить занятие
                    </button>
                    {save.error ? (
                      <button
                        className="btn"
                        onClick={() => {
                          data.reload().then(() => save.setError(''));
                        }}
                      >
                        Сверить данные заново
                      </button>
                    ) : (
                      <button className="btn" disabled={save.busy} onClick={save.submit}>
                        {save.busy ? 'Пересчитываем…' : 'Подтвердить отмену'}
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <Link className="btn btn-secondary" to={`/groups/${id}`}>
                      К группе
                    </Link>
                    <Link className="btn btn-secondary" to={`/lesson/${s.students[0].lesson_id}`}>
                      Комната
                    </Link>
                    {s.students.some((m) => m.status === 'scheduled') && (
                      <button className="btn" onClick={() => setMode('finish')}>
                        Завершить
                      </button>
                    )}
                    <button className="btn btn-quiet" onClick={() => setMode('cancel')}>
                      Отменить занятие
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
