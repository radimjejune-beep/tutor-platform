import { useState } from 'react';
import { useLoad, useSubmit, useToast, Spinner, ErrorBox, Modal } from '../ui';
import { api } from '../api';

export default function TeachingNotes({ student }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(true)}>
        Мои заметки по предмету
      </button>
      {open && (
        <Modal title={student.full_name + ' · ' + student.subject} onClose={() => setOpen(false)}>
          <Load student={student} close={() => setOpen(false)} />
        </Modal>
      )}
    </>
  );
}
function Load({ student, close }) {
  const data = useLoad(() => api.teachingNotes(student.id, student.subject), [student.id, student.subject]);
  if (data.loading) return <Spinner />;
  if (data.error) return <ErrorBox error={data.error} onRetry={data.reload} />;
  return <Edit student={student} initial={data.data} close={close} />;
}
function Edit({ student, initial, close }) {
  const [f, set] = useState(initial);
  const toast = useToast();
  const save = useSubmit(async () => {
    await api.saveTeachingNotes(student.id, student.subject, f);
    toast('Заметки сохранены');
    close();
  });
  return (
    <form onSubmit={save.submit} className="lf-flow">
      <p className="small muted">
        Только для вас. У каждого предмета свои записи. В отчёт для семьи они не попадут.
      </p>
      {Object.entries({
        goal: 'Цель занятий',
        interests: 'Интересы и удачные примеры',
        difficulties: 'Что вызывает трудности',
      }).map(([k, label]) => (
        <label key={k} className="lf-flow">
          {label}
          <textarea
            value={f[k]}
            className="textarea"
            maxLength={1500}
            onChange={(e) => set({ ...f, [k]: e.target.value })}
          />
        </label>
      ))}
      {save.error && (
        <p role="alert" className="alert">
          {save.error}
        </p>
      )}
      <div className="modal-actions">
        <button className="btn btn-secondary" type="button" onClick={close}>
          Закрыть
        </button>
        <button className="btn" disabled={save.busy}>
          Сохранить
        </button>
      </div>
    </form>
  );
}
