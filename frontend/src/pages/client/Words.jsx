import PersonalWordModal from '../../components/PersonalWordModal';
// pages/client/Words.jsx — словарь ученика: наборы карточек от преподавателя, личный словарь,
// свои слова (вставкой списком) и самостоятельная тренировка в любое время
import { useState } from 'react';
import { api } from '../../api';
import { useLoad, Spinner, ErrorBox, Empty, Icon, Link, Modal, useToast } from '../../ui';
import { FlashSession, VocabList, VocabStats, wordsWord } from '../../components/Vocab';
import { VoicePicker } from '../../components/VoiceUi';
import VocabPractice from '../../components/VocabPractice';
import Study, { wordsCount } from '../../components/Study';
import WordPaste from '../../components/WordPaste';
import { SetProgress } from './SetStudy';
import { useSubject } from '../../subjects';
import { shortDate, plural, givenName } from '../../format';

export default function Words({ student, isParent }) {
  const data = useLoad(() => Promise.all([api.vocab(student.id,student.subject), api.mySets(student.id,student.subject).catch(() => []), api.practiceActivity(student.id,student.subject).catch(() => null)]), [student.id,student.subject]);
  const [session, setSession] = useState(false);
  const [adding, setAdding] = useState(false);
  const subj = useSubject(student.subject);
  const name = givenName(student.full_name);

  if (data.loading) return <Spinner />;
  if (data.error) return <ErrorBox error={data.error} onRetry={data.reload} />;
  const [{ items, stats, can_manage_personal }, sets, activity] = data.data;
  const canAdd=can_manage_personal??!isParent;
  const close = () => { setSession(false); data.reload(); };
  const studyWords = items.filter((w) => w.translation).map((w) => ({ key: String(w.id), id: w.id, term: w.term, translation: w.translation, example: w.example, level: w.box >= 4 ? 3 : w.box >= 2 ? 2 : w.box >= 1 ? 1 : 0 }));

  const onFinishVocab = async (mode, results, sec) => {
    await api.savePractice({ student_id: student.id, mode, duration_sec: sec, results: results.map((r) => ({ id: Number(r.key), ok: r.ok })) });
    return 'Сохранено. Слова с ошибками вернутся в повторение завтра.';
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">{subj.vocabTitle}</h1>
          <div className="lead">
            {isParent ? `Наборы от преподавателя и ${subj.isLang ? 'слова' : 'термины'}, которые учит ${name}.` : `Учи в любое время: наборы от преподавателя, свои ${subj.isLang ? 'слова' : 'термины'} и повторение.`}
          </div>
        </div>
        <div className="row wrap"><Link className="btn btn-secondary" to="/word-check">Онлайн-проверка</Link>{canAdd&&<button className="btn" onClick={() => setAdding(true)}><Icon name="plus" /> {subj.isLang ? 'Добавить слово' : 'Добавить термин'}</button>}</div>
      </div>

      {session ? (
        <section className="panel">
          <div className="row-between" style={{ marginBottom: 12 }}>
            <h2 className="section-title">{session === 'study' ? `${subj.myVocab} целиком` : session === 'practice' ? 'Тренировка' : 'Повторение'}</h2>
            <button className="btn btn-quiet btn-sm" onClick={close}><Icon name="close" /> Закрыть</button>
          </div>
          {session === 'practice' && <VocabPractice studentId={student.id} subject={student.subject} count={12} onDone={close} />}
          {session === 'cards' && <FlashSession studentId={student.id} subject={student.subject} onDone={close} />}
          {session === 'study' && <Study words={studyWords} subject={student.subject} onFinish={onFinishVocab} />}
        </section>
      ) : (
        <>
          {activity?.week?.sessions > 0 && (
            <div className="practice-week">
              <Icon name="flag" size={18} />
              <span>За неделю: {activity.week.sessions} {plural(activity.week.sessions, 'тренировка', 'тренировки', 'тренировок')}, {activity.week.days} {plural(activity.week.days, 'день', 'дня', 'дней')} с занятиями, {activity.week.answers} {plural(activity.week.answers, 'ответ', 'ответа', 'ответов')}.</span>
            </div>
          )}

          <section className="panel">
            <div className="panel-head">
              <h2 className="section-title">Наборы карточек</h2>
              {sets.length > 0 && <span className="small muted">{sets.length} {plural(sets.length, 'набор', 'набора', 'наборов')}</span>}
            </div>
            {!sets.length && <p className="muted small" style={{ margin: 0 }}>Преподаватель пока не добавил наборы. Пока можно учить {subj.myVocab.toLowerCase()} ниже или добавить свои {subj.isLang ? 'слова' : 'термины'}.</p>}
            <div className="set-grid">
              {sets.map((s) => (
                <Link key={s.id} to={`/words/set/${s.id}`} className="set-card">
                  <span className="set-card-title">{s.title}</span>
                  <span className="small muted">{wordsCount(s.progress.total)}{s.last_practice ? ` · учил ${shortDate(s.last_practice)}` : ' · ещё не начат'}</span>
                  <SetProgress p={s.progress} />
                  <span className="set-card-go">{s.progress.learned === s.progress.total ? 'Повторить' : s.progress.new === s.progress.total ? 'Начать' : 'Продолжить'} <Icon name="play" size={14} /></span>
                </Link>
              ))}
            </div>
          </section>

          <section className="panel words-hero">
            <div>
              <h2 className="section-title" style={{ marginBottom: 12 }}>{subj.myVocab}</h2>
              <VocabStats stats={stats} />
              <VoicePicker />
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              {studyWords.length >= 2 && <button className="btn btn-secondary" style={{ height: 48 }} onClick={() => setSession('study')}>Учить все</button>}
              {stats.total >= 4 && <button className="btn btn-secondary" style={{ height: 48 }} onClick={() => setSession('practice')}>Тренировка</button>}
              {stats.due > 0 ? (
                <button className="btn" style={{ height: 48 }} onClick={() => setSession('cards')}><Icon name="play" /> Повторить {wordsWord(stats.due, subj.item)}</button>
              ) : (
                <div className="muted small">{stats.pending_translation?`Ожидают перевода: ${stats.pending_translation}`:stats.total ? 'На сегодня всё повторено' : ''}</div>
              )}
            </div>
          </section>

          <section className="panel">
            {items.length ? (
              <VocabList items={items} allowSelfEdit={canAdd} onChanged={data.reload} />
            ) : (
              <Empty title="Пока пусто">{subj.isLang ? 'Слова' : 'Термины'} появятся после урока и упражнений. Можно добавить свои кнопкой вверху.</Empty>
            )}
          </section>
        </>
      )}
      {adding && <PersonalWordModal student={student} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); data.reload(); }} />}
    </>
  );
}

