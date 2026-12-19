// Toolbar + one small floating panel per tool. The whole UI is generated from TOOLS in config.js.

const I = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="#2b2646" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICONS = {
  grass: I('<path fill="#b6e36a" d="M4 20c0-6 1-9 3-12 0 4 1 8 2 12zM9 20c0-7 1-12 3-16 1 4 2 9 2 16zM14 20c1-5 2-8 5-11-1 4-1 7 0 11z"/>'),
  flower: I('<path d="M12 22v-8"/><g fill="#fff"><circle cx="12" cy="5.5" r="2.6"/><circle cx="7.6" cy="8.8" r="2.6"/><circle cx="16.4" cy="8.8" r="2.6"/><circle cx="9.2" cy="13.6" r="2.6"/><circle cx="14.8" cy="13.6" r="2.6"/></g><circle cx="12" cy="10" r="2.2" fill="#ffd84a"/>'),
  plant: I('<path fill="#7fc45a" d="M4 18c-2-3 0-7 3-7 0-4 6-6 9-2 4-1 6 4 4 7 1 2-1 3-2 3H6c-1 0-2-.5-2-1z"/><path d="M9 13l1 2M14 11l-1 2"/>'),
  tree: I('<path fill="#a8763e" d="M10.5 21l.8-7h1.4l.8 7z"/><path fill="#7fc45a" d="M12 3c3 0 5 2 5 4 2 .5 3 2 3 4 0 3-3 4-5 3.5-1 1.5-5 1.5-6 0-2 .5-5-.5-5-3.5 0-2 1-3.5 3-4 0-2 2-4 5-4z"/>'),
  rock: I('<path fill="#cfc4f2" d="M3 19l2-7 5-4 6 1 5 6-1 4z"/><path fill="#9fd06a" stroke="none" d="M9 9l4-.5 3 1.5-3 1.5-4-1z"/><path d="M10 8l1 5-3 6M11 13l6 2"/>'),
  path: I('<path stroke="#2b2646" stroke-width="7" d="M7 21c8-4-4-9 9-18"/><path stroke="#e0a56a" stroke-width="4.5" d="M7 21c8-4-4-9 9-18"/>'),
  water: I('<path fill="#8fd8f0" d="M12 3c3 4.5 6 7.5 6 11a6 6 0 01-12 0c0-3.5 3-6.5 6-11z"/><path d="M9.5 14.500a2.5 2.5 0 002 2.5"/>'),
  terrain: I('<path fill="#c9b07a" d="M2 19c3-1 4-8 7-8s3 4 5 4 3-7 5-7 2 9 3 11z"/><path fill="#9fd06a" stroke="none" d="M6.3 13.5c1-2 1.7-2.500 2.7-2.500s1.800 1 2.500 2.200c-1.500-.5-3.500-.4-5.200.3z"/><path d="M2 19h20"/>'),
  eraser: I('<path fill="#f7a8b8" d="M4 15l9-9 6 6-9 9H7z"/><path fill="#fff" d="M4 15l4-4 6 6-4 4H7z"/>'),
  undo: I('<path d="M8 5L4 9l4 4"/><path d="M4 9h9a6 6 0 010 12h-3"/>'),
  glow: I('<path d="M9 5a3 3 0 016 0"/><path fill="#5a4a6a" d="M8 6h8l1 2H7z"/><path fill="#ffe08a" d="M8 8h8v10H8z"/><path fill="#5a4a6a" d="M7 18h10v2H7z"/><path d="M12 8v10"/>'),
  fireflies: I('<g fill="#fff6b0"><circle cx="7" cy="8" r="2.2"/><circle cx="16" cy="6" r="1.6"/><circle cx="14" cy="15" r="2.6"/><circle cx="6" cy="17" r="1.4"/></g><path d="M18 11l2-1M19 18l1.5 1M3 12l1.5.5"/>'),
  wind: I('<path d="M3 9h10a3 3 0 10-3-3M3 14h15a3 3 0 11-3 3M3 19h6"/>'),
  sky: I('<circle cx="12" cy="13" r="4.5" fill="#ffd84a"/><path d="M12 4v2.500M4.5 13H3M21 13h-1.500M6 7l1.5 1.500M18 7l-1.5 1.500M4 20h16"/>'),
  season: I('<path fill="#f2a04a" d="M5 19C4 11 9 5 19 5c0 10-6 15-14 14z"/><path d="M5 19c3-5 6-8 10-10M9 14h4M11 11v3"/>'),
  day: I('<circle cx="12" cy="12" r="4.5" fill="#ffd84a"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.5 12H21M5.6 5.600l1.8 1.800M16.6 16.600l1.8 1.800M5.6 18.400l1.8-1.800M16.6 7.400l1.8-1.8"/>'),
  night: I('<path fill="#f2e6a8" d="M19 14.500A8 8 0 019.5 5a7.5 7.5 0 109.5 9.500z"/><path d="M17 4v3M15.5 5.500h3"/>'),
  menu: I('<path fill="#a99ae6" d="M4 11h16l-3 5-3 1-2 4-2-4-3-1z"/><path fill="#8fd06a" d="M3 11c1-3 5-4 9-4s8 1 9 4z"/><path d="M12 7V4M12 4c1.5-1 3-1 4 0"/>'),
};

export function buildUI({ tools, params, env, onTool, onAction, onParam, onButton }) {
  const bar = document.getElementById('toolbar');
  const panel = document.getElementById('panel');
  const tip = document.getElementById('tip');
  const buttons = {};
  let open = null;

  const value = (tool, p) => (tool.env ? env[p.k] : params[tool.id][p.k]);

  function renderPanel(tool) {
    panel.innerHTML = '';
    for (const p of tool.params) {
      const row = document.createElement('div');
      row.className = 'row';
      row.innerHTML = `<span>${p.label}</span>`;
      if (p.type === 'slider') {
        const s = document.createElement('input');
        Object.assign(s, { type: 'range', min: p.min, max: p.max, step: 'any', value: value(tool, p) });
        s.setAttribute('aria-label', p.label);
        s.dataset.k = p.k;
        s.oninput = () => onParam(tool, p.k, +s.value);
        row.append(s);
      } else if (p.type === 'dots') {
        const g = document.createElement('div');
        g.className = 'dots';
        p.opts.forEach((o, i) => {
          const b = document.createElement('button');
          b.style.background = o.c;
          b.title = o.t || '';
          b.setAttribute('aria-label', o.t || `${p.label} ${i + 1}`);
          b.classList.toggle('on', value(tool, p) === i);
          b.onclick = () => { onParam(tool, p.k, i); renderPanel(tool); };
          g.append(b);
        });
        row.append(g);
      } else if (p.type === 'toggle') {
        const b = document.createElement('button');
        b.className = 'toggle' + (value(tool, p) ? ' on' : '');
        b.setAttribute('aria-label', p.label);
        b.setAttribute('aria-pressed', !!value(tool, p));
        b.onclick = () => { onParam(tool, p.k, !value(tool, p)); renderPanel(tool); };
        row.append(b);
      } else {
        row.innerHTML = '';
        const b = document.createElement('button');
        b.className = 'wide';
        b.textContent = p.label;
        b.onclick = () => onButton(p.k);
        row.append(b);
      }
      panel.append(row);
    }
    panel.hidden = false;
    // centre the panel above its button, clamped to the viewport
    const r = buttons[tool.id].getBoundingClientRect(), w = panel.offsetWidth;
    panel.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  }

  for (const tool of tools) {
    const b = document.createElement('button');
    b.className = 'tool';
    b.style.setProperty('--hue', tool.hue);
    b.innerHTML = ICONS[tool.id] || ICONS.day;
    b.setAttribute('aria-label', tool.label);
    b.onmouseenter = () => { tip.textContent = tool.label; tip.hidden = false; };
    b.onmouseleave = () => { tip.hidden = true; };
    b.onclick = () => {
      if (tool.action) return onAction(tool.id);
      if (open === tool && tool.env) return api.close(); // second click on a settings button closes it
      api.select(tool.id);
    };
    buttons[tool.id] = b;
    bar.append(b);
  }

  const api = {
    select(id) {
      const tool = tools.find((t) => t.id === id);
      open = tool;
      if (!tool.env) { // settings panels keep the current brush selected
        for (const t of tools) if (!t.env) buttons[t.id].classList.toggle('active', t === tool);
        onTool(tool);
      }
      for (const t of tools) if (t.env) buttons[t.id].classList.toggle('active', t === tool);
      renderPanel(tool);
    },
    close() {
      if (open?.env) { buttons[open.id].classList.remove('active'); panel.hidden = true; open = null; }
    },
    /** Keep an open slider in step with values changed elsewhere (keyboard, day cycle). */
    refresh() {
      if (!open) return;
      for (const s of panel.querySelectorAll('input')) {
        const p = open.params.find((q) => q.k === s.dataset.k);
        if (document.activeElement !== s) s.value = value(open, p);
      }
    },
    setNight(night) { buttons.daynight.innerHTML = night ? ICONS.night : ICONS.day; },
    toast(msg) {
      const t = document.getElementById('toast');
      t.textContent = msg;
      t.classList.add('show');
      clearTimeout(t._h);
      t._h = setTimeout(() => t.classList.remove('show'), 2600);
    },
  };
  return api;
}
