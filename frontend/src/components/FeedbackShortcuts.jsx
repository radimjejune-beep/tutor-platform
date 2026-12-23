import { useState } from 'react';
import { useToast } from '../ui';
const defaults = [
  'Хорошая работа! Объясни на уроке, как ты пришёл к ответу.',
  'Проверь выделенные места и пришли исправления.',
  'На следующем занятии разберём это вместе.',
];
export default function FeedbackShortcuts({ owner, feedback, setFeedback }) {
  const key = 'lf-phrases:' + owner;
  const toast = useToast();
  const [saved, setSaved] = useState(() => {
    try {
      const list = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(list)) return list.filter((s) => typeof s === 'string');
    } catch {}
    return [];
  });
  function store(list) {
    try {
      localStorage.setItem(key, JSON.stringify(list));
      setSaved(list);
    } catch {
      toast('Браузер не разрешил сохранить фразу', 'error');
    }
  }
  return (
    <details className="lf-disclosure">
      <summary>Быстрые фразы</summary>
      <div className="lf-flow">
        {[...saved, ...defaults].map((text) => (
          <div className="lf-phrase" key={text}>
            <button
              type="button"
              onClick={() => setFeedback((v) => [v.trimEnd(), text].filter(Boolean).join('\n'))}
            >
              {text}
            </button>
            {saved.includes(text) && (
              <button
                type="button"
                aria-label="Удалить фразу"
                onClick={() => store(saved.filter((s) => s !== text))}
              >
                ×
              </button>
            )}
          </div>
        ))}
        <span className="small muted">Шаблоны доступны в этом браузере. Сохраняйте общие фразы без имён.</span>
        <button
          className="btn btn-secondary btn-sm"
          type="button"
          disabled={
            !feedback.trim() ||
            feedback.trim().length > 250 ||
            saved.length >= 12 ||
            [...saved, ...defaults].includes(feedback.trim())
          }
          onClick={() => store([feedback.trim(), ...saved])}
        >
          Сохранить комментарий как фразу
        </button>
      </div>
    </details>
  );
}
