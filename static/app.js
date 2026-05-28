// ============ CONFIG ============
const CACHE_RUTINAS_KEY = 'cache_rutinas';
const CACHE_ONERMS_KEY = 'cache_onerms';
const TIMER_DEFAULT = 90;
const COMENTARIO_MAX = 150;
const ONE_RM_KEYS = ["Snatch","Clean & Jerk","Clean","Jerk","Push Press","Press","Front","Back"];

// ============ STATE ============
const state = {
  view: 'actual',
  rutinas: { actual: null, anterior: null },
  oneRms: {},
  currentDay: 0,
  editingComentarioId: null,
};

// ============ STORAGE ============
function loadCache() {
  try {
    const r = localStorage.getItem(CACHE_RUTINAS_KEY);
    const o = localStorage.getItem(CACHE_ONERMS_KEY);
    if (r) state.rutinas = JSON.parse(r);
    if (o) state.oneRms = JSON.parse(o);
  } catch(e) { console.warn('No cache disponible'); }
  // Inicializar 1RMs faltantes en null
  for (const k of ONE_RM_KEYS) {
    if (!(k in state.oneRms)) state.oneRms[k] = null;
  }
}
function saveCache() {
  try {
    localStorage.setItem(CACHE_RUTINAS_KEY, JSON.stringify(state.rutinas));
    localStorage.setItem(CACHE_ONERMS_KEY, JSON.stringify(state.oneRms));
  } catch(e) {}
}

// ============ PULL FROM BACKEND ============
async function pullFromBackend({ silent = true } = {}) {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const r = await fetch('/api/pull', { signal: controller.signal });
    clearTimeout(timeoutId);
    if (!r.ok) return false;
    const data = await r.json();
    if (!data.days || data.days.length === 0) return false;

    // Asegurar que existe una rutina actual
    if (!state.rutinas.actual) state.rutinas.actual = { dias: [] };

    let added = 0, replaced = 0;
    for (const newDay of data.days) {
      const result = mergeDay(newDay);
      if (result === 'added') added++;
      else if (result === 'replaced') replaced++;
    }
    state.rutinas.actual.dias.sort((a, b) => a.dia - b.dia);
    saveCache();
    render();
    if (!silent) {
      const msgs = [];
      if (added) msgs.push(`${added} día(s) nuevo(s)`);
      if (replaced) msgs.push(`${replaced} actualizado(s)`);
      showToast(`✓ ${msgs.join(' · ')}`);
    } else if (added || replaced) {
      const msgs = [];
      if (added) msgs.push(`${added} día(s) nuevo(s)`);
      if (replaced) msgs.push(`${replaced} actualizado(s)`);
      showToast(`✓ ${msgs.join(' · ')}`);
    }
    return true;
  } catch(e) {
    if (!silent) showToast('Sin conexión con el backend');
    return false;
  }
}

function mergeDay(newDay) {
  // Asigna IDs locales estables: `dia_<diaNum>_ej_<orden>`
  newDay.ejercicios.forEach((ej, i) => {
    ej.id = `dia_${newDay.dia}_ej_${i}`;
    if (!('comentario' in ej)) ej.comentario = '';
  });

  const rutina = state.rutinas.actual;
  const idx = rutina.dias.findIndex(d => d.dia === newDay.dia);
  if (idx < 0) {
    rutina.dias.push(newDay);
    return 'added';
  }
  // Existe ese día: preservar comentarios donde nombre y orden coinciden
  const oldDay = rutina.dias[idx];
  newDay.ejercicios.forEach((newEj, i) => {
    const oldEj = oldDay.ejercicios[i];
    if (oldEj && oldEj.nombre === newEj.nombre && oldEj.comentario) {
      newEj.comentario = oldEj.comentario;
    }
  });
  rutina.dias[idx] = newDay;
  return 'replaced';
}

// ============ LOCAL ACTIONS ============
function editOneRm(key, value) {
  const num = parseFloat(value);
  state.oneRms[key] = isNaN(num) ? null : num;
  saveCache();
  renderExercises();
  renderOneRmTable();
}

function findEjercicio(ejercicioId) {
  for (const view of ['actual', 'anterior']) {
    const r = state.rutinas[view];
    if (!r) continue;
    for (const dia of r.dias) {
      for (const ej of dia.ejercicios) {
        if (ej.id === ejercicioId) return ej;
      }
    }
  }
  return null;
}

function saveComentario(ejercicioId, texto) {
  const ej = findEjercicio(ejercicioId);
  if (!ej) return;
  ej.comentario = (texto || '').slice(0, COMENTARIO_MAX);
  saveCache();
  state.editingComentarioId = null;
  renderExercises();
}

function startEditComentario(ejercicioId) {
  state.editingComentarioId = ejercicioId;
  renderExercises();
  setTimeout(() => {
    const ta = document.querySelector(`[data-comentario-textarea="${ejercicioId}"]`);
    if (ta) { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); }
  }, 0);
}

function cancelEditComentario() {
  state.editingComentarioId = null;
  renderExercises();
}

function onComentarioInput(ejercicioId, el) {
  const counter = document.querySelector(`[data-counter="${ejercicioId}"]`);
  if (!counter) return;
  const len = el.value.length;
  counter.textContent = `${len}/${COMENTARIO_MAX}`;
  counter.classList.toggle('warning', len > COMENTARIO_MAX * 0.85);
  counter.classList.toggle('danger', len >= COMENTARIO_MAX);
}

// ============ VIEWS / NAV ============
function switchView(view) {
  if (!state.rutinas[view]) return;
  state.view = view;
  state.currentDay = 0;
  document.querySelectorAll('.view-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.view === view);
  });
  document.getElementById('weekLabel').textContent =
    view === 'actual' ? 'Semana actual' : 'Semana anterior';
  render();
}

function selectDay(i) {
  state.currentDay = i;
  render();
}

function toggleOneRm() {
  document.getElementById('onermPanel').classList.toggle('open');
}

// ============ RENDER ============
function render() {
  const rutina = state.rutinas[state.view];
  const hasAnterior = !!state.rutinas.anterior;
  document.getElementById('viewTabs').style.display = hasAnterior ? 'flex' : 'none';

  if (!rutina || !rutina.dias || rutina.dias.length === 0) {
    document.getElementById('emptyState').style.display = 'block';
    document.getElementById('dayTabs').innerHTML = '';
    document.getElementById('exercisesContainer').innerHTML = '';
    document.getElementById('dayTitle').innerHTML = '—';
    renderOneRmTable();
    return;
  }
  document.getElementById('emptyState').style.display = 'none';

  if (state.currentDay >= rutina.dias.length) state.currentDay = 0;

  renderDayTabs(rutina);
  renderHeader(rutina);
  renderOneRmTable();
  renderExercises();
}

function renderDayTabs(rutina) {
  const c = document.getElementById('dayTabs');
  c.innerHTML = rutina.dias.map((d, i) =>
    `<button class="day-tab ${i === state.currentDay ? 'active' : ''}" onclick="selectDay(${i})">${d.nombre_dia.slice(0,3)} · D${d.dia}</button>`
  ).join('');
}

function renderHeader(rutina) {
  const d = rutina.dias[state.currentDay];
  document.getElementById('dayTitle').innerHTML =
    `DIA <span class="accent">${d.dia}</span> · ${d.nombre_dia}`;
}

function renderOneRmTable() {
  const t = document.getElementById('onermTable');
  t.innerHTML = ONE_RM_KEYS.map(key => `
    <div class="onerm-row">
      <span class="name">${key}</span>
      <div class="input-wrap">
        <input type="number" inputmode="decimal" step="0.5"
          value="${state.oneRms[key] ?? ''}"
          onchange="editOneRm('${escapeAttr(key)}', this.value)"
          placeholder="—">
        <span class="unit">KG</span>
      </div>
    </div>
  `).join('');
  const filled = ONE_RM_KEYS.filter(k => state.oneRms[k] != null).length;
  document.getElementById('onermCount').textContent = `${filled}/${ONE_RM_KEYS.length}`;
}

function renderExercises() {
  const rutina = state.rutinas[state.view];
  if (!rutina || !rutina.dias.length) {
    document.getElementById('exercisesContainer').innerHTML = '';
    return;
  }
  const d = rutina.dias[state.currentDay];
  document.getElementById('exercisesContainer').innerHTML =
    d.ejercicios.map(ej => renderExercise(ej)).join('');
}

function renderExercise(ej) {
  const ref = ej.referencia_1rm;
  const refValue = ref ? state.oneRms[ref] : null;

  let setsHtml = '';
  if (ej.sets && ej.sets.length) {
    const rows = ej.sets.map(s => {
      let weight = '—'; let empty = true;
      if (refValue != null) {
        const w = Math.round((s.pct / 100) * refValue * 2) / 2;
        weight = w.toString();
        empty = false;
      }
      const seriesLabel = s.series === 1 ? 'serie' : 'series';
      return `
        <div class="set-row">
          <span class="pct">${s.pct}%</span>
          <span class="reps">${s.reps} reps</span>
          <span class="series">× ${s.series} ${seriesLabel}</span>
          <span class="weight ${empty ? 'empty' : ''}">${weight}<span class="kg">kg</span></span>
        </div>`;
    }).join('');
    setsHtml = `
      <div class="sets">
        <div class="sets-header">
          <span>%</span><span>REPS</span><span>SERIES</span><span class="col-weight">PESO</span>
        </div>
        ${rows}
      </div>`;
  }

  let freeHtml = '';
  if (ej.texto_libre) {
    const lines = ej.texto_libre.split('\n');
    const first = lines.shift();
    freeHtml = `
      <div class="ex-freetext">
        <span class="first-line">${escapeHtml(first)}</span>${escapeHtml(lines.join('\n'))}
      </div>`;
  }

  let notesHtml = '';
  if (ej.notas && ej.notas.trim()) {
    notesHtml = `<div class="ex-notes">${escapeHtml(ej.notas)}</div>`;
  }

  let metaHtml = '';
  if (ref) {
    metaHtml = `
      <div class="ex-meta">
        <span class="ref-tag">REF · ${escapeHtml(ref)}</span>
        <span class="ref-value">${refValue != null ? `1RM ${refValue} kg` : '1RM no definido'}</span>
      </div>`;
  } else if (ej.texto_libre) {
    metaHtml = `<div class="ex-meta"><span class="ref-tag">ACCESORIO</span></div>`;
  }

  const isEditing = state.editingComentarioId === ej.id;
  const hasComment = ej.comentario && ej.comentario.trim();
  let comentarioHtml;
  if (isEditing) {
    const initial = ej.comentario || '';
    comentarioHtml = `
      <div class="comentario-area">
        <div class="comentario-edit">
          <textarea data-comentario-textarea="${ej.id}" maxlength="${COMENTARIO_MAX}"
            oninput="onComentarioInput('${escapeAttr(ej.id)}', this)"
            placeholder="¿Cómo te fue? Máx ${COMENTARIO_MAX} caracteres.">${escapeHtml(initial)}</textarea>
          <div class="comentario-meta">
            <span class="counter" data-counter="${ej.id}">${initial.length}/${COMENTARIO_MAX}</span>
            <div class="comentario-edit-actions">
              <button class="t-btn" onclick="cancelEditComentario()">Cancelar</button>
              <button class="t-btn primary" onclick="saveComentario('${escapeAttr(ej.id)}', document.querySelector('[data-comentario-textarea=&quot;${ej.id}&quot;]').value)">Guardar</button>
            </div>
          </div>
        </div>
      </div>`;
  } else if (hasComment) {
    comentarioHtml = `
      <div class="comentario-area">
        <div class="comentario-display" onclick="startEditComentario('${escapeAttr(ej.id)}')">
          <p>${escapeHtml(ej.comentario)}</p>
        </div>
      </div>`;
  } else {
    comentarioHtml = `
      <div class="comentario-area">
        <button class="comentario-empty" onclick="startEditComentario('${escapeAttr(ej.id)}')">
          + Comentario
        </button>
      </div>`;
  }

  return `
    <div class="exercise">
      <div class="ex-header">
        <div class="ex-name">${escapeHtml(ej.nombre)}</div>
        ${metaHtml}
      </div>
      ${setsHtml}
      ${freeHtml}
      ${notesHtml}
      ${comentarioHtml}
    </div>
  `;
}

// ============ MENU / MODAL ============
function toggleMenu() { document.getElementById('menuOverlay').classList.toggle('open'); }
function closeMenu() { document.getElementById('menuOverlay').classList.remove('open'); }

function openPasteModal() {
  closeMenu();
  document.getElementById('pasteText').value = '';
  document.getElementById('pasteResult').className = 'modal-result';
  document.getElementById('pasteResult').textContent = '';
  document.getElementById('pasteModal').classList.add('open');
}
function closePasteModal() { document.getElementById('pasteModal').classList.remove('open'); }

async function submitPaste() {
  const text = document.getElementById('pasteText').value;
  const resultEl = document.getElementById('pasteResult');
  if (!text.trim()) return;

  // Soportar varios mensajes juntos: split por inicio de "📌 DIA"
  const messages = text.split(/(?=📌\s*_*\s*DIA)/).map(s => s.trim()).filter(Boolean);
  const results = [];
  let ok = 0, fail = 0;
  for (const msg of messages) {
    try {
      const r = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msg }),
      });
      const data = await r.json();
      if (r.ok) {
        // Merge directo al estado local (sin pasar por el buffer del backend)
        if (!state.rutinas.actual) state.rutinas.actual = { dias: [] };
        const action = mergeDay(data);
        state.rutinas.actual.dias.sort((a, b) => a.dia - b.dia);
        results.push(`✓ DIA ${data.dia} (${data.nombre_dia}): ${data.ejercicios.length} ejercicios [${action}]`);
        ok++;
      } else {
        results.push(`✗ Error: ${data.detail}`);
        fail++;
      }
    } catch(e) {
      results.push(`✗ Error de red: ${e.message}`);
      fail++;
    }
  }
  resultEl.textContent = results.join('\n');
  resultEl.className = 'modal-result show ' + (fail === 0 ? 'success' : 'error');
  if (ok > 0) { saveCache(); render(); }
}

function confirmNuevaSemana() {
  closeMenu();
  if (!state.rutinas.actual || !state.rutinas.actual.dias.length) {
    showToast('No hay rutina actual para archivar');
    return;
  }
  if (!confirm('¿Empezar nueva semana? La rutina actual pasa a "anterior" y la anterior previa se descarta.')) return;
  state.rutinas.anterior = state.rutinas.actual;
  state.rutinas.actual = { dias: [] };
  state.view = 'actual';
  state.currentDay = 0;
  saveCache();
  render();
  showToast('Nueva semana iniciada');
}

// ============ EXPORT ============
function exportFeedback() {
  closeMenu();
  const rutina = state.rutinas[state.view];
  if (!rutina || !rutina.dias.length) { showToast('No hay rutina cargada'); return; }
  const lines = ['📝 Feedback semana', ''];
  let total = 0;
  for (const dia of rutina.dias) {
    const conNota = dia.ejercicios.filter(e => e.comentario && e.comentario.trim());
    if (!conNota.length) continue;
    lines.push(`📌 DIA ${dia.dia} · ${dia.nombre_dia}`);
    for (const ej of conNota) {
      lines.push(`• ${ej.nombre}: ${ej.comentario}`);
      total++;
    }
    lines.push('');
  }
  if (total === 0) { showToast('No hay comentarios para exportar'); return; }
  const text = lines.join('\n').trim();
  if (navigator.share) {
    navigator.share({ text }).catch(() => copyText(text));
  } else {
    copyText(text);
  }
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copiado al portapapeles');
  } catch(e) {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta);
    ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
    showToast('Copiado al portapapeles');
  }
}

// ============ TOAST ============
let toastTimer = null;
function showToast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2500);
}

// ============ TIMER ============
const timerState = { remaining: TIMER_DEFAULT, running: false, intervalId: null };

function formatTime(s) {
  const m = Math.floor(s / 60); const sec = s % 60;
  return `${m.toString().padStart(2,'0')}:${sec.toString().padStart(2,'0')}`;
}
function renderTimer() {
  const d = document.getElementById('timerDisplay');
  d.textContent = formatTime(Math.max(0, timerState.remaining));
  d.className = 'timer-display';
  if (timerState.remaining <= 0) d.classList.add('done');
  else if (timerState.running && timerState.remaining <= 10) d.classList.add('warning');
  else if (timerState.running) d.classList.add('running');
}
function toggleTimer() { if (timerState.running) pauseTimer(); else startTimer(); }
function startTimer() {
  if (timerState.remaining <= 0) timerState.remaining = TIMER_DEFAULT;
  timerState.running = true;
  timerState.intervalId = setInterval(() => {
    timerState.remaining--;
    if (timerState.remaining <= 0) {
      pauseTimer(); beep();
      if (navigator.vibrate) navigator.vibrate([200,100,200]);
    }
    renderTimer();
  }, 1000);
  renderTimer();
}
function pauseTimer() {
  timerState.running = false;
  if (timerState.intervalId) clearInterval(timerState.intervalId);
  timerState.intervalId = null;
  renderTimer();
}
function resetTimer() { pauseTimer(); timerState.remaining = TIMER_DEFAULT; renderTimer(); }
function adjustTimer(d) { timerState.remaining = Math.max(0, timerState.remaining + d); renderTimer(); }

let audioCtx = null;
function beep() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(t => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = 880; osc.type = 'sine';
      gain.gain.setValueAtTime(0.3, audioCtx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + t + 0.2);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + t);
      osc.stop(audioCtx.currentTime + t + 0.2);
    });
  } catch(e) {}
}

// ============ UTILS ============
function escapeHtml(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function escapeAttr(s) {
  return String(s).replace(/'/g,'&#39;').replace(/"/g,'&quot;');
}

// ============ SERVICE WORKER ============
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(e => console.warn('SW fail', e));
  });
}

// ============ INIT ============
loadCache();
render();
renderTimer();
// Pull silencioso al abrir (no bloquea UI)
pullFromBackend({ silent: true });

window.addEventListener('online', () => pullFromBackend({ silent: true }));
window.addEventListener('focus', () => pullFromBackend({ silent: true }));
