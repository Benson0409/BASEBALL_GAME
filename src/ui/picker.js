// 下拉選單：按鈕加上自己畫的清單。電腦貼著按鈕展開，手機改成置中的大面板
// options 每項是 [值, 名稱, { note 補充說明, dot 色塊 }]
let open = null, seq = 0;
const mk = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text != null) e.textContent = text; return e; };
export const closePicker = () => open?.(false);
export function picker(options, value, onChange, accessible) {
  const btn = mk('button', 'mn-select'), dot = mk('i', 'mn-dot'), text = mk('span', 'mn-select-text'); btn.type = 'button'; btn.append(dot, text); btn.setAttribute('role', 'combobox'); btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
  let i = Math.max(0, options.findIndex(([id]) => id === value)), label = accessible || '';
  const paint = () => { const [, name, x] = options[i] || [null, '—']; text.textContent = name; dot.hidden = !x?.dot; if (x?.dot) dot.style.background = x.dot; if (label) btn.setAttribute('aria-label', `${label}：${name}`); };
  btn.setLabel = t => { if (!accessible) { label = t; paint(); } }; btn.pick = id => { const n = options.findIndex(o => String(o[0]) === String(id)); if (n >= 0) choose(n); };
  const choose = n => { closePicker(); if (n === i || !options[n]) return; i = n; paint(); onChange(options[i][0]); };
  const show = () => {
    closePicker(); const root = btn.closest('.mn-root'); if (!root) return; const id = `mn-pick-${++seq}`, sheet = document.documentElement.classList.contains('touch') && innerHeight < 560;
    const back = mk('div', 'mn-pick-back' + (sheet ? ' sheet' : '')), box = mk('div', 'mn-pick'), list = mk('div', 'mn-pick-list'); list.id = id; list.setAttribute('role', 'listbox'); if (label) list.setAttribute('aria-label', label);
    if (sheet && label) box.append(mk('h2', 'mn-pick-title', label));
    const items = options.map(([, name, x], n) => { const e = mk('div', 'mn-pick-item'); e.id = `${id}-${n}`; e.setAttribute('role', 'option'); e.setAttribute('aria-selected', String(n === i)); if (x?.dot) { const d = mk('i', 'mn-dot'); d.style.background = x.dot; e.append(d); } e.append(mk('span', 'mn-pick-name', name)); if (x?.note) e.append(mk('small', '', x.note)); e.addEventListener('click', ev => { ev.preventDefault(); choose(n); btn.focus({ preventScroll: true }); }); e.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse') at(n, false); }); list.append(e); return e; });
    if (options.length > 8) box.classList.add('many'); box.append(list); back.append(box); root.append(back);
    let cur = i, typed = '', typedAt = 0; const at = (n, scroll = true) => { items[cur]?.classList.remove('at'); cur = Math.max(0, Math.min(items.length - 1, n)); items[cur].classList.add('at'); btn.setAttribute('aria-activedescendant', items[cur].id); if (scroll) items[cur].scrollIntoView({ block: 'nearest' }); };
    const place = () => {
      if (sheet) return; const r = btn.getBoundingClientRect(), z = parseFloat(getComputedStyle(root).getPropertyValue('--mz')) || 1; box.style.zoom = z; if (!r.width) return closePicker();
      const gap = 6, below = innerHeight - r.bottom - 14, above = r.top - 14, need = Math.min(box.scrollHeight * z, 420 * z), up = below < need && above > below, w = Math.max(r.width, 190 * z), left = Math.max(8, Math.min(r.right - w, r.left), Math.min(r.left, innerWidth - w - 8));
      box.style.minWidth = w / z + 'px'; box.style.left = Math.min(left, innerWidth - w - 8) / z + 'px'; list.style.maxHeight = Math.max(120, Math.min(420 * z, (up ? above : below) - gap)) / z + 'px'; box.style.top = up ? 'auto' : (r.bottom + gap) / z + 'px'; box.style.bottom = up ? (innerHeight - r.top + gap) / z + 'px' : 'auto'; box.classList.toggle('up', up);
    };
    const key = e => {
      const k = e.key; if (k === 'Tab') return closePicker(); const go = { ArrowDown: cur + 1, ArrowUp: cur - 1, Home: 0, End: items.length - 1, PageDown: cur + 6, PageUp: cur - 6 }[k];
      if (go != null) at(go); else if (k === 'Enter' || k === ' ') choose(cur); else if (k === 'Escape') closePicker(); else if (k.length === 1) { const now = performance.now(); typed = now - typedAt > 700 ? k : typed + k; typedAt = now; const n = options.findIndex(o => o[1].toLowerCase().startsWith(typed.toLowerCase())); if (n >= 0) at(n); return; } else return; e.preventDefault(); e.stopPropagation();
    };
    const away = e => { if (e.target === back) { e.preventDefault(); closePicker(); } }, scroll = e => { if (!box.contains(e.target)) closePicker(); };
    open = () => { open = null; back.remove(); btn.setAttribute('aria-expanded', 'false'); btn.removeAttribute('aria-activedescendant'); btn.removeAttribute('aria-controls'); btn.removeEventListener('keydown', key); removeEventListener('resize', closePicker); root.removeEventListener('scroll', scroll, true); };
    back.addEventListener('click', away); btn.addEventListener('keydown', key); addEventListener('resize', closePicker); btn.setAttribute('aria-expanded', 'true'); btn.setAttribute('aria-controls', id); place(); at(i); btn.focus({ preventScroll: true }); root.addEventListener('scroll', scroll, true);
  };
  btn.addEventListener('click', () => (btn.getAttribute('aria-expanded') === 'true' ? closePicker() : show())); btn.addEventListener('keydown', e => { if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && btn.getAttribute('aria-expanded') !== 'true') { e.preventDefault(); show(); } });
  paint(); return btn;
}
