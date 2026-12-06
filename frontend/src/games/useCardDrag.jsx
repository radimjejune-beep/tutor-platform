import { useEffect, useRef, useState } from 'react';

// Pointer Events work with mouse, pen and touch. Ordinary buttons remain the
// keyboard/tap alternative; no answer is changed until a valid drop occurs.
export default function useCardDrag({ disabled, onDrop }) {
  const ref = useRef(null), current = useRef({ disabled, onDrop }), cleanup = useRef(null);
  current.current = { disabled, onDrop };
  const [announcement, announce] = useState('');
  useEffect(() => () => cleanup.current?.(), []);
  useEffect(() => { if (disabled) cleanup.current?.(); }, [disabled]);
  const onPointerDown = event => {
    if (current.current.disabled || event.isPrimary === false || event.button !== 0 || cleanup.current) return;
    const source = event.target.closest('[data-lf-drag]'), root = ref.current;
    if (!source || !root?.contains(source) || source.disabled) return;
    const id = event.pointerId, x = event.clientX, y = event.clientY, value = source.dataset.lfDrag;
    let moving = false, ghost = null, target = null, capture = false;
    const label = source.textContent.trim().slice(0, 120);
    const suppressClick = e => { if (!e.detail) return; e.preventDefault(); e.stopPropagation(); removeSuppression(); };
    let suppressionTimer;
    const removeSuppression = () => { document.removeEventListener('click', suppressClick, true); document.removeEventListener('pointerdown', removeSuppression, true); clearTimeout(suppressionTimer); };
    const finish = () => {
      document.removeEventListener('pointermove', move, true); document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', cancel, true); window.removeEventListener('keydown', key, true);
      source.classList.remove('lf-dragging'); target?.classList.remove('lf-drop-over'); ghost?.remove();
      if (capture) { try { source.releasePointerCapture(id); } catch { /* pointer already released */ } }
      cleanup.current = null;
    };
    const cancel = e => { if (e?.pointerId !== undefined && e.pointerId !== id) return; const active = moving; finish(); if (active) announce('Перетаскивание отменено. Ответ не изменён.'); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); } };
    const move = e => {
      if (e.pointerId !== id) return;
      if (current.current.disabled) { cancel(); return; }
      if (!moving && Math.hypot(e.clientX - x, e.clientY - y) < 8) return;
      e.preventDefault();
      if (!moving) {
        moving = true; source.classList.add('lf-dragging');
        try { source.setPointerCapture(id); capture = true; } catch { /* document listeners still track the pointer */ }
        const computed = getComputedStyle(source);
        ghost = document.createElement('div'); ghost.className = 'lf-drag-ghost'; ghost.textContent = label; ghost.setAttribute('aria-hidden', 'true');
        Object.assign(ghost.style, { color: computed.color, background: computed.backgroundColor, borderColor: computed.borderColor, font: computed.font, maxWidth: Math.min(320, innerWidth - 32) + 'px' });
        document.body.appendChild(ghost); announce(`Переносим: ${label}. Отпустите на подсвеченном месте. Escape — отмена.`);
      }
      ghost.style.left = Math.min(innerWidth - ghost.offsetWidth - 8, Math.max(8, e.clientX - ghost.offsetWidth / 2)) + 'px';
      ghost.style.top = Math.min(innerHeight - ghost.offsetHeight - 8, Math.max(8, e.clientY - ghost.offsetHeight / 2)) + 'px';
      const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-lf-drop]');
      const next = hit && root.contains(hit) ? hit : null;
      if (next !== target) { target?.classList.remove('lf-drop-over'); target = next; target?.classList.add('lf-drop-over'); }
    };
    const up = e => {
      if (e.pointerId !== id) return;
      const destination = target?.dataset.lfDrop, dropLabel = target?.getAttribute('aria-label') || 'выбранное место';
      if (moving) { document.addEventListener('click', suppressClick, true); document.addEventListener('pointerdown', removeSuppression, {capture:true,once:true}); suppressionTimer = setTimeout(removeSuppression, 400); }
      finish();
      if (moving && destination !== undefined && !current.current.disabled) {
        const accepted = current.current.onDrop(value, destination);
        announce(accepted === false ? 'Это место не подходит. Ответ не изменён.' : `${label}: ${dropLabel}.`);
      } else if (moving) announce('Карточка возвращена. Ответ не изменён.');
    };
    document.addEventListener('pointermove', move, { capture: true, passive: false }); document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', cancel, true); window.addEventListener('keydown', key, true);
    cleanup.current = finish;
  };
  return { ref, onPointerDown, announcement };
}
