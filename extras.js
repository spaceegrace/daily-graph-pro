/* =========================================================
   Extras (loaded after app.js, before pond.js)
   - Settings tab: goals & units, your routines, gentle reminders,
     backup & restore
   - Streaks & frog badges (Today tab)
   - Doctor-visit PDF (History tab)
   Uses app.js globals: state, saveData, renderAll, h, $, dateKey,
   addDays, formatShortDate, pdfText, getGoals, fmtGlucose ...
   ========================================================= */

/* ---------- Small helpers ---------- */

function toast(text) {
  const area = $('#toastArea');
  if (!area) return;
  const t = h('div', { class: 'toast', role: 'status', text });
  area.append(t);
  setTimeout(() => t.classList.add('leaving'), 5000);
  setTimeout(() => t.remove(), 5600);
}

function refreshEverything() {
  renderAll();
  if (window.ProgressPond) window.ProgressPond.refresh();
}

const isMmolUnit = (unit) => unit === 'mmol/L';
const toUnitValue = (mg, unit) => isMmolUnit(unit) ? Math.round(mg / 18 * 10) / 10 : Math.round(mg);
const fromUnitValue = (v, unit) => isMmolUnit(unit) ? Math.round(v * 18) : Math.round(v);

/* =========================================================
   Settings: goals & units
   ========================================================= */

function fillGoalsForm() {
  const g = getGoals();
  $('#goalUnit').value = g.unit;
  $('#goalLow').value = toUnitValue(g.glucoseLow, g.unit);
  $('#goalHigh').value = toUnitValue(g.glucoseHigh, g.unit);
  $('#goalWater').value = g.water;
  $('#goalMovement').value = g.movement;
  $('#goalSleep').value = g.sleep;
  document.querySelectorAll('.unit-label').forEach(el => { el.textContent = `(${g.unit})`; });
}

function initGoals() {
  const form = $('#goalsForm');
  const unit = $('#goalUnit');
  let shownUnit = getGoals().unit;
  // Switching units converts the numbers already in the boxes.
  unit.addEventListener('change', () => {
    ['#goalLow', '#goalHigh'].forEach(sel => {
      const v = parseFloat($(sel).value);
      if (v > 0) $(sel).value = toUnitValue(fromUnitValue(v, shownUnit), unit.value);
    });
    shownUnit = unit.value;
    document.querySelectorAll('.unit-label').forEach(el => { el.textContent = `(${unit.value})`; });
  });
  form.addEventListener('submit', e => {
    e.preventDefault();
    const u = unit.value;
    const low = fromUnitValue(parseFloat($('#goalLow').value), u);
    const high = fromUnitValue(parseFloat($('#goalHigh').value), u);
    if (!(low > 0 && high > low)) { $('#goalsStatus').textContent = 'The high target must be above the low one.'; return; }
    state.settings.goals = {
      unit: u, glucoseLow: low, glucoseHigh: high,
      water: Math.max(1, Math.min(16, Math.round(+$('#goalWater').value || 8))),
      movement: Math.max(1, Math.round(+$('#goalMovement').value || 30)),
      sleep: Math.max(1, Math.round((+$('#goalSleep').value || 7) * 2) / 2)
    };
    saveData();
    fillGoalsForm();
    shownUnit = u;
    $('#goalsStatus').textContent = 'Saved 🐸';
    refreshEverything();
  });
  $('#goalsReset').addEventListener('click', () => {
    delete state.settings.goals;
    saveData();
    fillGoalsForm();
    shownUnit = getGoals().unit;
    $('#goalsStatus').textContent = 'Back to the defaults';
    refreshEverything();
  });
}

/* =========================================================
   Settings: your routines (categories + suggested tasks)
   ========================================================= */

function saveRoutines(list) {
  state.settings.routines = list;
  saveData();
  renderAll();
  renderRoutines();
}

function renderRoutines() {
  const box = $('#routinesList');
  if (!box) return;
  const list = routines().map(r => ({ name: r.name, suggestions: r.suggestions.slice() }));
  const counts = {};
  state.tasks.forEach(t => { counts[t.category] = (counts[t.category] || 0) + 1; });
  box.innerHTML = '';
  list.forEach((r, i) => {
    const name = h('input', { class: 'input grow', type: 'text', maxlength: '40', value: r.name, 'aria-label': `Name of ${r.name}` });
    name.addEventListener('change', () => {
      const next = name.value.trim();
      if (!next || next === r.name) { name.value = r.name; return; }
      if (list.some((x, j) => j !== i && x.name.toLowerCase() === next.toLowerCase())) { toast('You already have a category with that name.'); name.value = r.name; return; }
      state.tasks.forEach(t => { if (t.category === r.name) t.category = next; });
      list[i].name = next;
      saveRoutines(list);
    });
    const move = (dir) => {
      const j = i + dir;
      if (j < 0 || j >= list.length) return;
      [list[i], list[j]] = [list[j], list[i]];
      saveRoutines(list);
    };
    const remove = () => {
      if (list.length === 1) { toast('Keep at least one category.'); return; }
      const n = counts[r.name] || 0;
      if (!confirm(n ? `Delete "${r.name}" and its ${n} task${n === 1 ? '' : 's'} on today's list? History is kept.` : `Delete "${r.name}"?`)) return;
      state.tasks = state.tasks.filter(t => t.category !== r.name);
      list.splice(i, 1);
      saveRoutines(list);
    };
    const sugInput = h('input', { class: 'input grow', type: 'text', maxlength: '80', placeholder: 'Add a suggested task', 'aria-label': `Add a suggestion to ${r.name}` });
    const addSug = () => {
      const v = sugInput.value.trim();
      if (!v) return;
      if (!r.suggestions.some(x => x.toLowerCase() === v.toLowerCase())) list[i].suggestions.push(v);
      saveRoutines(list);
      const again = box.querySelectorAll('.routine')[i];
      if (again) again.querySelector('details').open = true;
    };
    sugInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addSug(); } });
    box.append(h('div', { class: 'routine' },
      h('div', { class: 'routine-head' },
        name,
        h('button', { class: 'btn tiny ghost', type: 'button', text: '↑', 'aria-label': `Move ${r.name} up`, disabled: i === 0, onclick: () => move(-1) }),
        h('button', { class: 'btn tiny ghost', type: 'button', text: '↓', 'aria-label': `Move ${r.name} down`, disabled: i === list.length - 1, onclick: () => move(1) }),
        h('button', { class: 'btn tiny ghost danger', type: 'button', text: 'Delete', onclick: remove })),
      h('details', {},
        h('summary', { text: `Suggested tasks (${r.suggestions.length})` }),
        h('ul', { class: 'suggestion-list' }, r.suggestions.map((sug, k) => h('li', {},
          h('span', { text: sug }),
          h('button', { class: 'icon-btn', type: 'button', text: '×', 'aria-label': `Remove suggestion ${sug}`, onclick: () => {
            list[i].suggestions.splice(k, 1);
            saveRoutines(list);
            const again = box.querySelectorAll('.routine')[i];
            if (again) again.querySelector('details').open = true;
          } })))),
        h('div', { class: 'add-task-row' }, sugInput, h('button', { class: 'btn small', type: 'button', text: 'Add', onclick: addSug })))));
  });
}

function initRoutines() {
  $('#addRoutineForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('#newRoutineName');
    const name = input.value.trim();
    if (!name) return;
    const list = routines().map(r => ({ name: r.name, suggestions: r.suggestions.slice() }));
    if (list.some(x => x.name.toLowerCase() === name.toLowerCase())) { toast('You already have a category with that name.'); return; }
    list.push({ name, suggestions: [] });
    input.value = '';
    saveRoutines(list);
  });
  $('#routinesReset').addEventListener('click', () => {
    if (!confirm('Go back to the original categories and suggestions? Tasks in your own categories stay on today\'s list.')) return;
    delete state.settings.routines;
    saveData();
    renderAll();
    renderRoutines();
  });
}

/* =========================================================
   Settings: gentle reminders
   ========================================================= */

function reminders() { return Array.isArray(state.settings.reminders) ? state.settings.reminders : []; }

function setReminders(list) {
  state.settings.reminders = list;
  saveData();
  renderReminders();
}

function renderReminders() {
  const box = $('#remindersList');
  if (!box) return;
  box.innerHTML = '';
  const list = reminders().slice().sort((a, b) => a.time.localeCompare(b.time));
  if (!list.length) box.append(h('p', { class: 'muted small', text: 'No reminders yet. Try "Check glucose" at 8:00 or "Drink water" at 14:00.' }));
  list.forEach(r => {
    const toggle = h('input', { type: 'checkbox', checked: r.on !== false, 'aria-label': `Turn ${r.text} on or off` });
    toggle.addEventListener('change', () => setReminders(reminders().map(x => x.id === r.id ? Object.assign({}, x, { on: toggle.checked }) : x)));
    box.append(h('div', { class: `reminder-row${r.on === false ? ' off' : ''}` },
      h('label', { class: 'reminder-label' }, toggle, h('strong', { text: formatClock(r.time) }), h('span', { text: r.text })),
      h('button', { class: 'icon-btn', type: 'button', text: '×', 'aria-label': `Delete reminder ${r.text}`, onclick: () => setReminders(reminders().filter(x => x.id !== r.id)) })));
  });
  renderNotifyStatus();
}

function formatClock(hhmm) {
  const [hh, mm] = hhmm.split(':').map(Number);
  const d = new Date(); d.setHours(hh, mm, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function renderNotifyStatus() {
  const s = $('#notifyStatus'), btn = $('#notifyPermission');
  if (!s || !btn) return;
  if (!('Notification' in window)) { s.textContent = 'Shown inside the app'; btn.hidden = true; return; }
  const p = Notification.permission;
  s.textContent = p === 'granted' ? 'Notifications on 🔔' : p === 'denied' ? 'Notifications blocked: shown inside the app' : 'Shown inside the app';
  btn.hidden = p !== 'default';
}

function showReminder(r) {
  toast(`⏰ ${r.text}`);
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opts = { body: r.text, icon: 'frogicon.png', tag: 'reminder-' + r.id };
  const fallback = () => { try { new Notification('🐸 Gentle reminder', opts); } catch (e) { /* toast already shown */ } };
  if (navigator.serviceWorker && navigator.serviceWorker.getRegistration) {
    navigator.serviceWorker.getRegistration().then(reg => reg ? reg.showNotification('🐸 Gentle reminder', opts) : fallback()).catch(fallback);
  } else fallback();
}

// Fires each reminder once a day, if the app is open within 15 minutes after its time.
function checkReminders() {
  const now = new Date();
  const today = dateKey(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  const fired = state.settings.remindersFired || {};
  let changed = false;
  reminders().forEach(r => {
    if (r.on === false || fired[r.id] === today) return;
    const [hh, mm] = r.time.split(':').map(Number);
    const at = hh * 60 + mm;
    if (mins >= at && mins - at <= 15) {
      fired[r.id] = today;
      changed = true;
      showReminder(r);
    }
  });
  if (changed) { state.settings.remindersFired = fired; saveData(); }
}

function initReminders() {
  $('#addReminderForm').addEventListener('submit', e => {
    e.preventDefault();
    const time = $('#newReminderTime').value, text = $('#newReminderText').value.trim();
    if (!time || !text) return;
    // Don't fire straight away for a time that has just passed.
    const fired = state.settings.remindersFired || {};
    const id = makeId('rem-');
    const now = new Date();
    const [hh, mm] = time.split(':').map(Number);
    if (hh * 60 + mm <= now.getHours() * 60 + now.getMinutes()) fired[id] = dateKey(now);
    state.settings.remindersFired = fired;
    setReminders(reminders().concat({ id, time, text, on: true }));
    $('#newReminderText').value = '';
    toast(`Reminder set for ${formatClock(time)} 🐸`);
  });
  $('#notifyPermission').addEventListener('click', () => {
    if (!('Notification' in window)) return;
    Notification.requestPermission().then(renderNotifyStatus);
  });
  checkReminders();
  setInterval(checkReminders, 30 * 1000);
}

/* =========================================================
   Settings: backup & restore
   ========================================================= */

const BACKUP_KEYS = ['dailyChecklistData', 'ProgressPond_V25', 'ProgressPond_lastQuote'];

function downloadBackup() {
  state.settings.lastBackup = new Date().toISOString();
  saveData();
  const data = {};
  BACKUP_KEYS.forEach(k => {
    const raw = localStorage.getItem(k);
    if (raw == null) return;
    try { data[k] = JSON.parse(raw); } catch (e) { data[k] = raw; }
  });
  const backup = { app: 'daily-graph-pro', backupVersion: 1, exportedAt: state.settings.lastBackup, data };
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const name = `frog-hub-backup-${dateKey()}.json`;
  if (window.saveAs) window.saveAs(blob, name);
  else {
    const a = h('a', { href: URL.createObjectURL(blob), download: name });
    document.body.append(a); a.click(); a.remove();
  }
  $('#backupStatus').textContent = 'Backup downloaded 🐸';
  renderLastBackup();
}

function restoreBackup(file) {
  const status = $('#backupStatus');
  const reader = new FileReader();
  reader.onload = () => {
    let backup;
    try { backup = JSON.parse(reader.result); } catch (e) { status.textContent = 'That file isn\'t a backup (not JSON).'; return; }
    const data = backup && backup.app === 'daily-graph-pro' && backup.data;
    if (!data || typeof data !== 'object' || !(data.dailyChecklistData || data.ProgressPond_V25)) {
      status.textContent = 'That file isn\'t a backup from this app.';
      return;
    }
    const when = backup.exportedAt ? new Date(backup.exportedAt).toLocaleString() : 'an unknown date';
    if (!confirm(`Restore the backup from ${when}? This replaces everything in this app on this device.`)) return;
    BACKUP_KEYS.forEach(k => {
      if (!(k in data)) return;
      localStorage.setItem(k, typeof data[k] === 'string' ? data[k] : JSON.stringify(data[k]));
    });
    status.textContent = 'Restored! Reloading...';
    setTimeout(() => location.reload(), 400);
  };
  reader.onerror = () => { status.textContent = 'Could not read that file.'; };
  reader.readAsText(file);
}

function renderLastBackup() {
  const el = $('#lastBackup');
  if (!el) return;
  const last = state.settings.lastBackup;
  if (!last) { el.textContent = 'No backup downloaded yet.'; return; }
  const days = Math.floor((Date.now() - new Date(last).getTime()) / 864e5);
  el.textContent = `Last backup: ${new Date(last).toLocaleDateString()}${days >= 14 ? ` (${days} days ago, time for a new one? 💾)` : ''}`;
}

function initBackup() {
  $('#backupBtn').addEventListener('click', downloadBackup);
  $('#restoreInput').addEventListener('change', e => {
    const file = e.target.files && e.target.files[0];
    if (file) restoreBackup(file);
    e.target.value = '';
  });
}

function renderSettings() {
  fillGoalsForm();
  renderRoutines();
  renderReminders();
  renderLastBackup();
}

/* =========================================================
   Streaks & frog badges
   ========================================================= */

const BADGES = [
  { id: 'first-task', emoji: '🌱', name: 'First Sprout', desc: 'Check off your first task' },
  { id: 'first-hop', emoji: '🐸', name: 'First Hop', desc: 'Complete a Progress Pond hop' },
  { id: 'perfect-day', emoji: '🌟', name: 'Perfect Day', desc: 'Finish every task on a day (3 or more)' },
  { id: 'streak-3', emoji: '🔥', name: 'Hop Streak', desc: '3 days in a row with 80%+ of tasks done' },
  { id: 'streak-7', emoji: '👑', name: 'Frog Royalty', desc: '7 days in a row with 80%+ of tasks done' },
  { id: 'hydration', emoji: '💧', name: 'Hydration Hero', desc: 'Reach your water goal on 5 days' },
  { id: 'rested', emoji: '🌙', name: 'Well-rested Week', desc: 'Reach your sleep goal 7 nights in a row' },
  { id: 'mover', emoji: '🏃', name: 'Leap Year', desc: 'Reach your movement goal on 5 days' },
  { id: 'in-range', emoji: '🎯', name: 'In-range Ranger', desc: 'A day with 3+ glucose readings, all in range' },
  { id: 'brain', emoji: '🍃', name: 'Brain Dumper', desc: 'Save 5 Brain Dump notes' },
  { id: 'regular', emoji: '🪷', name: 'Pond Regular', desc: 'Log in Progress Pond on 7 different days' }
];

// Current and best run of consecutive days that pass a test. Today counts once met,
// and an unmet today doesn't break the streak (there's still time).
function streakOf(days, test) {
  let best = 0, run = 0, prev = null;
  days.forEach(k => {
    if (test(k)) {
      run = prev && addDays(prev, 1) === k ? run + 1 : 1;
      prev = k;
      best = Math.max(best, run);
    }
  });
  const today = dateKey();
  let current = 0;
  let k = test(today) ? today : addDays(today, -1);
  while (test(k) && current < 1000) { current++; k = addDays(k, -1); }
  return { current, best };
}

function computeStreaks() {
  const g = getGoals();
  const today = dateKey();
  const pond = window.ProgressPond;
  const pondDaysList = pond && pond.daysWithData ? pond.daysWithData() : [];
  const allDays = [...new Set([...historyDays(), ...pondDaysList, today])].sort();
  const start = allDays.find(k => k >= addDays(today, -400)) || today;
  const metrics = pond && pond.dailyMetrics ? pond.dailyMetrics(start, today) : {};
  const days = [];
  for (let k = start; k <= today; k = addDays(k, 1)) days.push(k);

  const checklistOk = k => { if (!hasDayRecord(k)) return false; const s = dayStats(state.history[k]); return s.total > 0 && s.percent >= 80; };
  const m = k => metrics[k] || {};
  const waterOk = k => (m(k).water || 0) >= g.water;
  const sleepOk = k => m(k).sleep != null && m(k).sleep >= g.sleep;
  const moveOk = k => (m(k).exercise || 0) >= g.movement;

  return {
    days, metrics, checklistOk, waterOk, sleepOk, moveOk, pondDaysList,
    streaks: [
      { id: 'tasks', emoji: '✅', label: 'Checklist 80%+', ...streakOf(days, checklistOk) },
      { id: 'water', emoji: '💧', label: `${g.water}+ glasses`, ...streakOf(days, waterOk) },
      { id: 'sleep', emoji: '😴', label: `${g.sleep}+ hrs sleep`, ...streakOf(days, sleepOk) },
      { id: 'move', emoji: '🏃', label: `${g.movement}+ min moving`, ...streakOf(days, moveOk) }
    ]
  };
}

function earnedBadges(c) {
  const pond = window.ProgressPond;
  const pondData = pond ? pond.data : null;
  const earned = new Set();
  const allTasks = Object.values(state.history).flatMap(d => (d && d.tasks) || []).concat(state.tasks);
  if (allTasks.some(t => t.completed)) earned.add('first-task');
  if (pondData && (pondData.history || []).length) earned.add('first-hop');
  if (c.days.some(k => { if (!hasDayRecord(k)) return false; const s = dayStats(state.history[k]); return s.total >= 3 && s.completed === s.total; })) earned.add('perfect-day');
  const tasksStreak = c.streaks.find(s => s.id === 'tasks');
  if (tasksStreak.best >= 3) earned.add('streak-3');
  if (tasksStreak.best >= 7) earned.add('streak-7');
  if (c.days.filter(c.waterOk).length >= 5) earned.add('hydration');
  if (c.streaks.find(s => s.id === 'sleep').best >= 7) earned.add('rested');
  if (c.days.filter(c.moveOk).length >= 5) earned.add('mover');
  if (pondData && pond.logsBetween) {
    const sugar = pond.logsBetween(c.days[0], c.days[c.days.length - 1]).sugarLog;
    const g = getGoals();
    const byDay = {};
    sugar.forEach(s => { const k = pond.entryDayKey(s); (byDay[k] = byDay[k] || []).push(Number(s.val)); });
    if (Object.values(byDay).some(v => v.length >= 3 && v.every(x => x >= g.glucoseLow && x <= g.glucoseHigh))) earned.add('in-range');
  }
  if (state.brainNotes.length >= 5) earned.add('brain');
  if (c.pondDaysList.length >= 7) earned.add('regular');
  return earned;
}

let badgesReady = false;

function renderStreaks() {
  const box = $('#streaksBox');
  if (!box) return;
  const c = computeStreaks();
  const earnedNow = earnedBadges(c);

  // Remember when each badge was first earned (badges are kept once earned).
  const stored = Object.assign({}, state.settings.badges || {});
  const fresh = [];
  earnedNow.forEach(id => { if (!stored[id]) { stored[id] = dateKey(); fresh.push(id); } });
  if (fresh.length) {
    state.settings.badges = stored;
    saveData();
    // Celebrate only badges earned while using the app (not the first look at old data).
    if (badgesReady) fresh.forEach(id => { const b = BADGES.find(x => x.id === id); toast(`New frog badge: ${b.emoji} ${b.name}!`); });
  }

  box.innerHTML = '';
  box.append(h('div', { class: 'streak-row' }, c.streaks.map(s => h('div', { class: `streak${s.current ? ' lit' : ''}`, title: `Best: ${plural(s.best, 'day')}` },
    h('span', { class: 'streak-emoji', 'aria-hidden': 'true', text: s.current ? '🔥' : s.emoji }),
    h('strong', { text: plural(s.current, 'day') }),
    h('span', { class: 'muted small', text: s.label }),
    h('span', { class: 'muted tiny-text', text: `best ${s.best}` })))));

  const count = BADGES.filter(b => stored[b.id]).length;
  $('#badgeCount').textContent = `${count} of ${BADGES.length} badges`;
  box.append(h('div', { class: 'badge-grid' }, BADGES.map(b => {
    const when = stored[b.id];
    return h('div', { class: `badge${when ? ' earned' : ''}`, title: when ? `${b.desc} · earned ${formatShortDate(when)}` : b.desc },
      h('span', { class: 'badge-emoji', 'aria-hidden': 'true', text: when ? b.emoji : '🔒' }),
      h('strong', { text: b.name }),
      h('span', { class: 'muted tiny-text', text: when ? `Earned ${formatShortDate(when)}` : b.desc }));
  })));
}

/* =========================================================
   Doctor-visit PDF (glucose report)
   ========================================================= */

function downloadDoctorPdf() {
  const status = $('#doctorStatus');
  const pond = window.ProgressPond;
  if (!window.jspdf || !window.jspdf.jsPDF) { status.textContent = 'PDF library failed to load.'; return; }
  if (!pond || !pond.periodAverages) { status.textContent = 'Progress Pond is still loading.'; return; }
  const period = selectedPeriod();
  const range = periodRange(period, viewedDay);
  const a = pond.periodAverages(range.start, range.end);
  const logs = pond.logsBetween(range.start, range.end);
  if (!a.glucose) { status.textContent = 'No glucose readings in this period.'; return; }
  try {
    generateDoctorPdf(period, range, a, logs);
    status.textContent = 'PDF downloaded.';
  } catch (e) {
    console.error(e);
    status.textContent = 'Could not create the PDF.';
  }
}

function generateDoctorPdf(period, range, a, logs) {
  const pond = window.ProgressPond;
  const goals = getGoals();
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
  const M = 44, CW = W - M * 2;
  const ACCENT = [214, 51, 127], MUTED = [120, 90, 110], TEXT = [50, 35, 45];
  const LOW = [220, 60, 60], OK = [46, 139, 87], HIGH = [235, 150, 30];
  let y = M;
  const font = (size, style = 'normal', color = TEXT) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };
  const ensure = (n) => { if (y + n > H - 34) { doc.addPage(); y = M; } };
  const heading = (text) => { ensure(60); y += 8; font(12, 'bold', ACCENT); doc.text(pdfText(text), M, y + 12); y += 20; };
  const line = (text, size = 10, style = 'normal', color = TEXT) => {
    font(size, style, color);
    doc.splitTextToSize(pdfText(text), CW).forEach(l => { ensure(size * 1.4); doc.text(l, M, y + size); y += size * 1.4; });
  };
  const gl = (mg) => pdfText(fmtGlucose(mg, true));
  const g = a.glucose;
  const multi = range.start !== range.end;
  const rangeText = `${fmtGlucose(goals.glucoseLow, true)}-${fmtGlucose(goals.glucoseHigh)}`;

  // Title
  font(18, 'bold'); doc.text('Glucose report', M, y + 18); y += 26;
  font(11, 'normal', MUTED); doc.text(pdfText(rangeLabel(period, range)), M, y + 11); y += 15;
  font(8, 'normal', MUTED); doc.text(pdfText(`Target range ${rangeText} · generated ${new Date().toLocaleString()} · Daily Checklist Hub + Progress Pond`), M, y + 8); y += 20;

  // Tiles
  const readingDays = new Set(logs.sugarLog.map(s => pond.entryDayKey(s))).size;
  const tiles = [
    ['Average', fmtGlucose(g.avg)],
    ['GMI (est. A1C)', `${g.gmi.toFixed(1)}%`],
    ['Readings', `${g.count}${multi ? ` / ${plural(readingDays, 'day')}` : ''}`],
    ['Low / High', `${gl(g.low)} / ${gl(g.high)}`]
  ];
  const gap = 8, tw = (CW - gap * 3) / 4;
  tiles.forEach(([label, value], i) => {
    const x = M + i * (tw + gap);
    doc.setFillColor(255, 240, 246); doc.roundedRect(x, y, tw, 48, 5, 5, 'F');
    font(14, 'bold'); doc.text(pdfText(value), x + 10, y + 22);
    font(7.5, 'normal', MUTED); doc.text(label.toUpperCase(), x + 10, y + 38);
  });
  y += 60;

  // Time in range bar
  heading('Time in range');
  const parts = [['Below', g.below, LOW], ['In range', g.inRange, OK], ['Above', g.above, HIGH]];
  let x = M;
  parts.forEach(([, pct, color]) => {
    const w = CW * pct / 100;
    if (w > 0) { doc.setFillColor(...color); doc.rect(x, y, w, 14, 'F'); }
    x += w;
  });
  y += 24;
  font(9.5);
  doc.text(pdfText(parts.map(([label, pct]) => `${label}: ${pct}%`).join('     ') + `     (stability ${g.stability}%)`), M, y + 9);
  y += 18;

  // Graph: each reading, with the target band
  heading(multi ? 'Readings over the period' : 'Readings through the day');
  const gh = 130, gx = M + 30, gw = CW - 30;
  const maxV = Math.max(goals.glucoseHigh + 40, ...logs.sugarLog.map(s => Number(s.val))) + 10;
  const minV = 40;
  const yOf = v => y + gh - (Math.min(Math.max(v, minV), maxV) - minV) / (maxV - minV) * gh;
  const nDays = multi ? Math.round((parseKey(range.end) - parseKey(range.start)) / 864e5) + 1 : 1;
  const xOf = s => {
    const dayIdx = multi ? Math.round((parseKey(pond.entryDayKey(s)) - parseKey(range.start)) / 864e5) : 0;
    const mins = parseInt(String(s.fullDate).split('@')[1], 10) * 60 + parseInt(String(s.fullDate).split(':').pop(), 10) || 0;
    return gx + (dayIdx + mins / 1440) / nDays * gw;
  };
  ensure(gh + 30);
  doc.setFillColor(225, 245, 232); doc.rect(gx, yOf(goals.glucoseHigh), gw, yOf(goals.glucoseLow) - yOf(goals.glucoseHigh), 'F');
  doc.setDrawColor(200, 180, 190); doc.setLineWidth(0.5); doc.rect(gx, y, gw, gh);
  font(7, 'normal', MUTED);
  [goals.glucoseLow, goals.glucoseHigh].forEach(v => doc.text(gl(v), gx - 4, yOf(v) + 2.5, { align: 'right' }));
  doc.text(gl(maxV), gx - 4, y + 6, { align: 'right' });
  if (multi) {
    const step = Math.ceil(nDays / 10);
    for (let i = 0; i < nDays; i += step) doc.text(pdfText(formatShortDate(addDays(range.start, i))), gx + (i + 0.5) / nDays * gw, y + gh + 10, { align: 'center' });
  } else {
    [0, 6, 12, 18, 24].forEach(hr => doc.text(`${String(hr).padStart(2, '0')}:00`, gx + hr / 24 * gw, y + gh + 10, { align: 'center' }));
  }
  logs.sugarLog.forEach(s => {
    const v = Number(s.val);
    doc.setFillColor(...(v < goals.glucoseLow ? LOW : v > goals.glucoseHigh ? HIGH : OK));
    doc.circle(xOf(s), yOf(v), 2.2, 'F');
  });
  y += gh + 22;

  // Time of day
  if (g.byTime && g.byTime.length) {
    heading('By time of day');
    const cols = [['Time of day', 0], ['Readings', 150], ['Average', 230], ['Highs', 320], ['Lows', 390]];
    font(8.5, 'bold', MUTED);
    cols.forEach(([t, cx]) => doc.text(t, M + cx, y + 9));
    y += 15;
    const hours = { morning: '5-11', afternoon: '11-17', evening: '17-22', night: '22-5' };
    g.byTime.forEach(b => {
      ensure(14); font(9.5);
      [`${b.label} (${hours[b.key]})`, String(b.count), gl(b.avg), String(b.highs), String(b.lows)].forEach((t, i) => doc.text(t, M + cols[i][1], y + 9));
      y += 14;
    });
    const pattern = pond.timeOfDayPattern(logs.sugarLog);
    if (pattern) { y += 2; line(pattern, 9, 'italic', MUTED); }
  }

  // Daily table (week / month)
  if (multi) {
    const byDay = {};
    logs.sugarLog.forEach(s => { const k = pond.entryDayKey(s); (byDay[k] = byDay[k] || []).push(Number(s.val)); });
    const sumBy = (list) => { const o = {}; list.forEach(e => { const k = pond.entryDayKey(e); o[k] = (o[k] || 0) + (Number(e.val) || 0); }); return o; };
    const carbs = sumBy(logs.carbLog), insulin = sumBy(logs.insulinLog);
    const keys = Object.keys(byDay).sort();
    if (keys.length) {
      heading('Day by day');
      const cols = [['Day', 0], ['Readings', 90], ['Average', 150], ['Low', 215], ['High', 265], ['In range', 315], ['Carbs', 380], ['Insulin', 440]];
      font(8.5, 'bold', MUTED);
      cols.forEach(([t, cx]) => doc.text(t, M + cx, y + 9));
      y += 15;
      keys.forEach(k => {
        const v = byDay[k];
        const avg = v.reduce((t, n) => t + n, 0) / v.length;
        const inR = Math.round(v.filter(n => n >= goals.glucoseLow && n <= goals.glucoseHigh).length / v.length * 100);
        ensure(13); font(9);
        [formatShortDate(k), String(v.length), gl(avg), gl(Math.min(...v)), gl(Math.max(...v)), `${inR}%`,
          carbs[k] ? `${Math.round(carbs[k])} g` : '-', insulin[k] ? `${Math.round(insulin[k] * 10) / 10} u` : '-'
        ].forEach((t, i) => doc.text(pdfText(t), M + cols[i][1], y + 9));
        y += 13;
      });
    }
  }

  // Other context
  const extra = [];
  if (a.food) extra.push(multi
    ? `Carbs: ${a.food.carbsPerDay} g per day logged (${a.food.carbs} g total). Insulin: ${a.food.insulinPerDay} units per day logged (${a.food.insulin} units, ${plural(a.food.doses, 'dose')}).`
    : `Carbs: ${a.food.carbs} g. Insulin: ${a.food.insulin} units (${plural(a.food.doses, 'dose')}).`);
  if (a.sleep) extra.push(`Sleep: average ${a.sleep.avg} hours (${multi ? a.sleep.qualities : a.sleep.quality}).`);
  if (a.exercise) extra.push(`Movement: ${a.exercise.minutes} minutes (${a.exercise.types}).`);
  if (a.mood) extra.push(`Mood: mostly ${a.mood.label}${a.stress ? `; stress mostly ${a.stress.label}` : ''}.`);
  if (a.symptoms) extra.push(`Symptoms: ${a.symptoms}.`);
  if (extra.length) { heading('Other notes'); extra.forEach(t => line(t, 9.5)); }

  y += 8;
  line(`GMI estimates A1C from the average glucose (3.31 + 0.02392 x average mg/dL). It is most meaningful with 14+ days of frequent readings, and isn't a lab result. Readings are self-logged in Progress Pond.`, 7.5, 'italic', MUTED);

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i); font(7.5, 'normal', MUTED);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 22, { align: 'right' });
    doc.text(pdfText(`Glucose report · ${rangeLabel(period, range)}`), M, H - 22);
  }
  const name = period === 'daily' ? range.start : period === 'weekly' ? `${range.start}_to_${range.end}` : range.start.slice(0, 7);
  doc.save(`glucose-report-${name}.pdf`);
}

/* ---------- Start ---------- */

// Badges found in data that was already there when the app opened are saved quietly;
// only ones earned after that get a celebration.
document.addEventListener('pond:changed', () => setTimeout(() => { badgesReady = true; }), { once: true });

function initExtras() {
  initGoals();
  initRoutines();
  initReminders();
  initBackup();
  $('#doctorPdf').addEventListener('click', downloadDoctorPdf);
  renderStreaks();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initExtras); else initExtras();
