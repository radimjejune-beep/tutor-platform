import { EXERCISE_STYLES, exerciseStyle } from './styles.js';
import './play-styles.css';

export default function StylePicker({ value, onChange, compact = false }) {
  return <fieldset className={`play-style-picker${compact ? ' compact' : ''}`}>
    <legend>{compact ? 'Оформление упражнения' : 'Как будет выглядеть задание'}</legend>
    {!compact && <p>Выберите стиль и проверьте его в предпросмотре. Содержание и правила проверки останутся прежними.</p>}
    <div className="play-style-options">{EXERCISE_STYLES.map(style => <button key={style.id} type="button" data-style={style.id} aria-pressed={exerciseStyle(value) === style.id} onClick={() => onChange(style.id)}>
      <span className="play-style-swatch" aria-hidden="true"><i /><i /><i /></span>
      <strong>{style.label}</strong>{!compact && <span>{style.description}</span>}
    </button>)}</div>
  </fieldset>;
}
