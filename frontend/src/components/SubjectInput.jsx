// components/SubjectInput.jsx — предмет: выбрать из списка или написать свой
import {useRef} from 'react';
import { SUBJECTS } from '../subjects';
import SmartSelect from './SmartSelect.jsx';

export default function SubjectInput({ value, onChange, required, placeholder = 'Начните вводить или выберите', ...controlProps }) {
  const anchor=useRef(null);
  return (
    <span className="subject-combo" ref={anchor}>
      <input {...controlProps} className="input" value={value} onChange={(e) => onChange(e.target.value)} required={required} placeholder={placeholder} maxLength={100} onFocus={e=>{controlProps.onFocus?.(e);e.currentTarget.select();}} onKeyDown={e=>{controlProps.onKeyDown?.(e);if(e.altKey&&e.key==='ArrowDown'){e.preventDefault();anchor.current.querySelector('[role="combobox"]')?.click();}}}/>
      <span className="subject-choose"><SmartSelect anchorRef={anchor} aria-label="Выбрать предмет" className="select subject-trigger" disabled={controlProps.disabled} value={value} onChange={e=>onChange(e.target.value)}><option value="">Не выбран</option>{SUBJECTS.map(s=><option key={s} value={s}>{s}</option>)}</SmartSelect></span>
    </span>
  );
}

SubjectInput.fieldControl=true;
