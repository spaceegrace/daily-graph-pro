/* =========================================================
   Daily Checklist Hub
   - Today: recurring daily checklist (resets at midnight)
   - Progress Pond: health + wellness tracker with a trend graph
     (see pond.js)
   - History: every day's checklist is saved,
     viewable one day at a time, with optional PDF summaries
     (daily / weekly / monthly).
   ========================================================= */

const STORAGE_KEY = 'dailyChecklistData';
const DATA_VERSION = 2;

const DEFAULT_CATEGORIES = [
  'Morning Routine',
  'Top 3 Priorities',
  'Focus Blocks',
  'Homework/Tasks',
  'Environment Reset',
  'Evening Review'
];

// Ready-made tasks offered under each category (pick them from the top dropdown).
const DEFAULT_SUGGESTIONS = {
  'Morning Routine': ['Make bed', 'Drink a glass of water', 'Take medication', 'Eat breakfast', 'Stretch for 5 minutes', 'Get dressed'],
  'Top 3 Priorities': ['Most important task of the day', 'Reply to important messages', 'Review calendar and deadlines', 'Finish one big task'],
  'Focus Blocks': ['25-minute focus session', '45-minute deep work block', 'Phone on Do Not Disturb', 'Take a 5-minute break'],
  'Homework/Tasks': ['Check assignment due dates', 'Work on homework', 'Study / review notes', 'Pack bag for tomorrow'],
  'Environment Reset': ['Tidy desk', 'Do the dishes', 'Take out the trash', 'Start a load of laundry', '10-minute tidy'],
  'Evening Review': ['Journal', "Plan tomorrow's top 3", 'Lay out clothes for tomorrow', 'Screens off before bed']
};

// Your own routines (Settings tab) replace the defaults: [{ name, suggestions: [] }].
function routines() {
  const custom = state && state.settings && state.settings.routines;
  if (Array.isArray(custom) && custom.length) return custom;
  return DEFAULT_CATEGORIES.map(name => ({ name, suggestions: DEFAULT_SUGGESTIONS[name].slice() }));
}
function categories() { return routines().map(r => r.name); }
function suggestionsFor(category) {
  const r = routines().find(x => x.name === category);
  return r ? r.suggestions : [];
}

// Your goals and units (Settings tab). Glucose targets are stored in mg/dL.
const DEFAULT_GOALS = { glucoseLow: 70, glucoseHigh: 180, unit: 'mg/dL', water: 8, movement: 30, sleep: 7 };
function getGoals() {
  return Object.assign({}, DEFAULT_GOALS, (state && state.settings && state.settings.goals) || {});
}
window.getGoals = getGoals;

// Glucose in the chosen unit, e.g. "142 mg/dL" or "7.9 mmol/L".
function fmtGlucose(mg, noUnit) {
  const g = getGoals();
  const v = g.unit === 'mmol/L' ? Math.round(mg / 18 * 10) / 10 : Math.round(mg);
  return noUnit ? String(v) : `${v} ${g.unit}`;
}

/* ---------- Date helpers (always local time, never UTC) ---------- */

function pad(n) { return String(n).padStart(2, '0'); }

function dateKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dateKey(d);
}

function formatLongDate(key) {
  return parseKey(key).toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
}

function formatShortDate(key) {
  return parseKey(key).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatTime(iso) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function makeId(prefix = '') {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

/* ---------- Persistence ---------- */

function defaultData() {
  return {
    version: DATA_VERSION,
    tasks: [],
    history: {},
    brainDump: '',   // the current, unsaved draft
    brainNotes: [],  // saved notes: { id, at, text }
    settings: { darkMode: false },
    meta: { lastResetDate: null }
  };
}

function loadData() {
  let data;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    data = raw ? JSON.parse(raw) : null;
  } catch (e) {
    console.error('Could not read saved data; starting fresh.', e);
  }
  return migrate(data);
}

// Upgrade older saved data (v1 had no history) without losing tasks.
function migrate(data) {
  const base = defaultData();
  if (!data || typeof data !== 'object') return base;
  const out = {
    ...data, // keep any fields this version doesn't know about
    version: DATA_VERSION,
    brainDump: typeof data.brainDump === 'string' ? data.brainDump : '',
    brainNotes: Array.isArray(data.brainNotes) ? data.brainNotes.filter(n => n && n.text && n.at) : [],
    tasks: Array.isArray(data.tasks) ? data.tasks : [],
    history: data.history && typeof data.history === 'object' ? data.history : {},
    settings: Object.assign(base.settings, data.settings || {}),
    meta: Object.assign(base.meta, data.meta || {})
  };
  out.tasks = out.tasks
    .filter(t => t && t.text)
    .map(t => ({
      id: t.id || makeId('task-'),
      category: t.category || 'Homework/Tasks',
      text: String(t.text),
      completed: !!t.completed,
      completedAt: t.completedAt || null
    }));
  return out;
}

let state = loadData();

function saveData() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    document.dispatchEvent(new CustomEvent('hub:saved')); // cloud sync listens for this
  } catch (e) {
    console.error('Failed to save data.', e);
  }
}

/* ---------- History ---------- */

function getDay(key) {
  if (!state.history[key]) state.history[key] = { tasks: [], activity: [] };
  return state.history[key];
}

// Copy the current checklist into the given day's history entry.
// Tasks completed that day and later deleted stay in the record.
function snapshotInto(key) {
  const day = getDay(key);
  const current = new Set(state.tasks.map(t => t.id));
  const keptCompleted = (day.tasks || []).filter(t => t.completed && !current.has(t.id));
  day.tasks = state.tasks.map(t => ({
    id: t.id, category: t.category, text: t.text, completed: t.completed, completedAt: t.completedAt
  })).concat(keptCompleted);
}

function logActivity(type, task, detail, key = dateKey()) {
  const day = getDay(key);
  if (!Array.isArray(day.activity)) day.activity = [];
  day.activity.push({
    at: new Date().toISOString(),
    type,
    taskId: task.id,
    text: task.text,
    category: task.category,
    ...(detail ? { detail } : {})
  });
}

// Every change goes through here: snapshot today, save, redraw.
function commit() {
  snapshotInto(dateKey());
  saveData();
  renderAll();
}

function hasDayRecord(key) {
  const d = state.history[key];
  return !!(d && ((d.tasks && d.tasks.length) || (d.activity && d.activity.length)));
}

function noteDay(note) { return dateKey(new Date(note.at)); }

function notesBetween(start, end) {
  return state.brainNotes
    .filter(n => { const k = noteDay(n); return k >= start && k <= end; })
    .sort((a, b) => a.at.localeCompare(b.at));
}

// Days with a checklist record or a saved brain dump note.
function recordedDays() {
  const keys = new Set(Object.keys(state.history).filter(hasDayRecord));
  state.brainNotes.forEach(n => keys.add(noteDay(n)));
  return [...keys].sort();
}

function dayStats(day) {
  const tasks = (day && day.tasks) || [];
  const total = tasks.length;
  const completed = tasks.filter(t => t.completed).length;
  return { total, completed, percent: total ? Math.round((completed / total) * 100) : 0 };
}

/* ---------- Daily rollover ---------- */

function rolloverIfNeeded() {
  const today = dateKey();
  const last = state.meta.lastResetDate;
  if (last === today) return false;

  if (last) {
    // Finalise the previous day before clearing checkmarks.
    snapshotInto(last);
    state.tasks.forEach(t => { t.completed = false; t.completedAt = null; });
  }
  state.meta.lastResetDate = today;
  commit();
  return true;
}

/* ---------- Which day the Today tab shows ----------
   null = today (follows the clock past midnight); otherwise a past day's key.
   Today edits the recurring checklist as before. A past day edits only that
   day's record in History: ticking, editing, adding and deleting there never
   touches today's checklist. */
let taskDay = null;
function currentTaskDay() {
  const today = dateKey();
  if (taskDay && taskDay >= today) taskDay = null;
  return taskDay || today;
}
function viewingPastDay() { return currentTaskDay() !== dateKey(); }
function setTaskDay(key) {
  const today = dateKey();
  taskDay = key && key < today ? key : null;
  renderAll();
}

// A past day that was never recorded starts from your current routine, all unticked.
function templateTasks() {
  return state.tasks.map(t => ({ id: t.id, category: t.category, text: t.text, completed: false, completedAt: null }));
}
function pastDayHasTasks(key) {
  const d = state.history[key];
  return !!(d && ((d.tasks && d.tasks.length) || d.tasksSet));
}
// The tasks shown on the Today tab for the chosen day (read-only use).
function viewTasks() {
  if (!viewingPastDay()) return state.tasks;
  const key = currentTaskDay();
  return pastDayHasTasks(key) ? state.history[key].tasks : templateTasks();
}
// The past day's task list, created from the template on first change.
function pastDayTasks() {
  const key = currentTaskDay();
  const day = getDay(key);
  if (!pastDayHasTasks(key)) day.tasks = templateTasks();
  day.tasksSet = true;
  return day.tasks;
}
function commitPast() {
  saveData();
  renderAll();
}

/* ---------- Task actions ---------- */

function addTask(category, text) {
  rolloverIfNeeded();
  text = (text || '').trim();
  if (!text || !category) return;
  const task = { id: makeId('task-'), category, text, completed: false, completedAt: null };
  if (viewingPastDay()) {
    pastDayTasks().push(task);
    logActivity('added', task, null, currentTaskDay());
    commitPast();
    return;
  }
  state.tasks.push(task);
  logActivity('added', task);
  commit();
}

function editTask(id, newText) {
  rolloverIfNeeded();
  const past = viewingPastDay();
  const t = (past ? pastDayTasks() : state.tasks).find(x => x.id === id);
  newText = (newText || '').trim();
  if (!t || !newText || newText === t.text) return;
  const old = t.text;
  t.text = newText;
  logActivity('edited', t, `was "${old}"`, currentTaskDay());
  past ? commitPast() : commit();
}

function deleteTask(id) {
  rolloverIfNeeded();
  if (viewingPastDay()) {
    // Only this day's record: other days and today's checklist keep the task.
    const key = currentTaskDay();
    const list = pastDayTasks();
    const t = list.find(x => x.id === id);
    if (!t) return;
    state.history[key].tasks = list.filter(x => x.id !== id);
    logActivity('deleted', t, null, key);
    commitPast();
    return;
  }
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  state.tasks = state.tasks.filter(x => x.id !== id);
  purgeFromHistory([t]);
  commit();
}

// Removes tasks from every day of History (and so from the graphs), along with their activity.
// Matches by id; activity from older versions has no id, so it's matched by name and category.
function purgeFromHistory(tasks) {
  const ids = new Set(tasks.map(t => t.id));
  const matches = a => ids.has(a.taskId) || (!a.taskId && tasks.some(t => a.text === t.text && a.category === t.category));
  Object.values(state.history).forEach(day => {
    if (!day) return;
    if (Array.isArray(day.tasks)) day.tasks = day.tasks.filter(x => !ids.has(x.id));
    if (Array.isArray(day.activity)) day.activity = day.activity.filter(a => !matches(a));
  });
  Object.keys(state.history).forEach(k => { if (!hasDayRecord(k)) delete state.history[k]; });
}

// History tab: delete one task from History (every day it appears), and from Today if it's still there.
function deleteFromHistory(task) {
  rolloverIfNeeded();
  state.tasks = state.tasks.filter(x => x.id !== task.id);
  purgeFromHistory([task]);
  commit();
}

// Evening Review: delete every task completed today (also removed from History).
function deleteCompletedToday() {
  rolloverIfNeeded();
  const done = state.tasks.filter(t => t.completed);
  if (!done.length) return;
  state.tasks = state.tasks.filter(t => !t.completed);
  purgeFromHistory(done);
  commit();
}

// Evening Review: delete all tasks (also removed from History).
function clearAllTasks() {
  rolloverIfNeeded();
  if (!state.tasks.length) return;
  const all = state.tasks;
  state.tasks = [];
  purgeFromHistory(all);
  commit();
}

let brainDumpTimer = null;
// Keeps the draft in the box safe between visits.
function saveBrainDump(text) {
  state.brainDump = text || '';
  saveData();
}

// "Save note": store the draft as a dated note and clear the box.
function saveBrainNote() {
  const text = (state.brainDump || '').trim();
  if (!text) return false;
  state.brainNotes.push({ id: makeId('note-'), at: new Date().toISOString(), text });
  state.brainDump = '';
  saveData();
  renderAll();
  return true;
}

function deleteBrainNote(id) {
  state.brainNotes = state.brainNotes.filter(n => n.id !== id);
  saveData();
  renderAll();
}

function renderBrainNotes() {
  const list = $('#brainNotesList');
  const notes = [...state.brainNotes].sort((a, b) => b.at.localeCompare(a.at));
  $('#brainNotesCount').textContent = notes.length ? `(${notes.length})` : '';
  list.innerHTML = '';
  if (!notes.length) {
    list.append(h('p', { class: 'empty', text: 'No saved notes yet. Write something above and press Save note.' }));
    return;
  }
  let lastDay = null;
  notes.forEach(n => {
    const k = noteDay(n);
    if (k !== lastDay) { list.append(h('h4', { text: formatLongDate(k) })); lastDay = k; }
    list.append(h('article', { class: 'note' },
      h('div', { class: 'note-head' },
        h('time', { datetime: n.at, text: formatTime(n.at) }),
        h('button', { class: 'btn tiny danger', type: 'button', text: 'Delete', 'aria-label': `Delete note from ${formatTime(n.at)}`, onclick: () => {
          if (confirm('Delete this note?')) deleteBrainNote(n.id);
        } })),
      h('p', { class: 'note-text', text: n.text })));
  });
}

/* ---------- Task time (like Progress Pond's time picker, time only) ---------- */
// Follows the clock until you pick a time; "Now" goes back to following the clock.
let taskTimeManual = false;
function hhmm(d) { return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function syncTaskTime() {
  const input = $('#taskTimeInput');
  if (input && !taskTimeManual) input.value = hhmm(new Date());
}
function resetTaskTime() { taskTimeManual = false; syncTaskTime(); }
// The chosen day (today, or the past day being edited) at the picked time.
function taskTimeISO() {
  const input = $('#taskTimeInput');
  const now = new Date();
  const past = viewingPastDay();
  if (!past && (!taskTimeManual || !input || !/^\d{2}:\d{2}$/.test(input.value))) return now.toISOString();
  const [hh, mm] = input && /^\d{2}:\d{2}$/.test(input.value) ? input.value.split(':').map(Number) : [now.getHours(), now.getMinutes()];
  const d = parseKey(currentTaskDay());
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm).toISOString();
}

function toggleTaskCompletion(id) {
  rolloverIfNeeded();
  const past = viewingPastDay();
  const t = (past ? pastDayTasks() : state.tasks).find(x => x.id === id);
  if (!t) return;
  t.completed = !t.completed;
  t.completedAt = t.completed ? taskTimeISO() : null;
  logActivity(t.completed ? 'completed' : 'unchecked', t, null, currentTaskDay());
  past ? commitPast() : commit();
}

/* ---------- DOM helpers ---------- */

const $ = (sel) => document.querySelector(sel);

function h(tag, props = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  children.flat(Infinity).forEach(c => { if (c != null) e.append(c); });
  return e;
}

function groupByCategory(tasks) {
  const groups = new Map(categories().map(c => [c, []]));
  tasks.forEach(t => {
    const c = t.category || 'Other';
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c).push(t);
  });
  return [...groups].filter(([, list]) => list.length);
}

function progressBar(percent) {
  const bar = h('div', { class: 'progress-bar' }, h('div', { class: 'progress-fill' }));
  bar.firstChild.style.width = percent + '%';
  return bar;
}

/* ---------- Today view ---------- */

function renderToday() {
  const container = $('#tasksContainer');
  container.innerHTML = '';
  $('#todayLabel').textContent = formatLongDate(dateKey());
  renderTaskDayBar();

  // Only categories that have tasks are shown (in the usual order).
  const groups = groupByCategory(viewTasks());
  if (!groups.length) {
    container.append(h('p', { class: 'empty', text: viewingPastDay()
      ? 'No tasks on this day. Pick a category above, then choose a suggested task or type your own to add one.'
      : 'No tasks yet. Pick a category above, then choose a suggested task or type your own.' }));
    return;
  }

  groups.forEach(([category, tasks]) => {
    const active = tasks.filter(t => !t.completed);
    const done = tasks.filter(t => t.completed);

    let body;
    if (!active.length) body = h('p', { class: 'muted small', text: 'All done here.' });
    else body = h('ul', { class: 'task-list' }, active.map(t => renderTaskItem(t)));

    container.append(h('section', { class: 'category-section', 'aria-label': category },
      h('div', { class: 'category-head' },
        h('h3', { text: category }),
        tasks.length ? h('span', { class: 'pill', text: `${done.length}/${tasks.length}` }) : null),
      body,
      done.length
        ? h('details', { class: 'completed-section' },
            h('summary', { text: `Completed (${done.length})` }),
            h('ul', { class: 'task-list' }, done.map(t => renderTaskItem(t))))
        : null));
  });
}

// The day switcher at the top of the Today tab.
function renderTaskDayBar() {
  const today = dateKey();
  const key = currentTaskDay();
  const past = key !== today;
  const input = $('#taskDayInput');
  if (!input) return;
  input.value = key;
  input.max = today;
  $('#taskDayNext').disabled = !past;
  $('#taskDayToday').disabled = !past;
  $('#taskDayTitle').textContent = past ? formatLongDate(key) : 'Today';
  $('#taskDayPill').hidden = !past;
  $('#taskDayNote').textContent = past
    ? (pastDayHasTasks(key)
        ? 'Editing a past day. Tick, edit, add or delete tasks here and only this day changes; today\'s checklist stays as it is.'
        : 'Nothing was recorded on this day, so it shows your current routine, unticked. Your first change saves it to History.')
    : 'Go back to an earlier day to tick off, edit or add tasks you missed.';
  document.getElementById('panel-today').classList.toggle('past-day', past);
  const timeTitle = $('#taskTimeTitle');
  if (timeTitle) timeTitle.textContent = past ? `Task Time ⏰ (${formatShortDate(key)})` : 'Task Time ⏰';
  const avgTitle = $('#pondAvgTitle');
  if (avgTitle) avgTitle.textContent = past ? `Pond Averages · ${formatShortDate(key)}` : "Today's Pond Averages";
}

/* ---------- Pond Averages (Today tab + History views) ---------- */

const PRIORITY_EMOJI = { High: '🔥', Medium: '🌿', Low: '🌱' };
const AVG_DEFAULT_OPEN = {
  openAverages: ['glucose', 'mood', 'hops', 'water'],
  openAveragesHistory: ['tasks', 'glucose', 'mood', 'hops', 'water', 'links']
};

// Collapsible section; which ones are open is remembered (separately for Today and History).
function avgSection(settingsKey, id, emoji, title, value, body) {
  const current = () => state.settings[settingsKey] || AVG_DEFAULT_OPEN[settingsKey] || [];
  const d = h('details', { class: 'avg-section', open: current().includes(id) },
    h('summary', {},
      h('span', { class: 'avg-emoji', 'aria-hidden': 'true', text: emoji }),
      h('span', { class: 'avg-title', text: title }),
      h('span', { class: `avg-value${value ? '' : ' none'}`, text: value || 'Not logged yet 🌱' })),
    h('div', { class: 'avg-body' }, body));
  d.addEventListener('toggle', () => {
    const set = new Set(current());
    if (d.open) set.add(id); else set.delete(id);
    state.settings[settingsKey] = [...set];
    saveData();
  });
  return d;
}

const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const chip = (text, title) => h('span', { class: 'avg-chip', text, title });

// "↑ 12 mg/dL vs previous week" (neutral colours: up isn't always better).
function compareChip(cur, prev, unit, noun, decimals = 0) {
  if (cur == null || prev == null || !noun) return null;
  const f = 10 ** decimals;
  const diff = Math.round((cur - prev) * f) / f;
  const vs = `vs previous ${noun}`;
  if (diff === 0) return h('span', { class: 'avg-chip compare same', text: `＝ ${cur}${unit}, same as previous ${noun}` });
  const arrow = diff > 0 ? '↑' : '↓';
  // Percentages read best as "before → after" (e.g. "↑ 33% → 100% in range").
  const text = unit.startsWith('%')
    ? `${arrow} ${prev}% → ${cur}%${unit.slice(1)} ${vs}`
    : `${arrow} ${Math.abs(diff)}${unit} ${vs}`;
  return h('span', { class: `avg-chip compare ${diff > 0 ? 'up' : 'down'}`, text, title: `Previous ${noun}: ${prev}${unit}` });
}

/*
 * Builds the averages sections.
 * a: ProgressPond.periodAverages(); opts: {
 *   settingsKey, noun ('day' | 'week' | 'month'; null on Today), phrase ('today', 'this week', ...),
 *   prev (averages for the previous period), tasks ({ cur, prev }), links (Mood vs. tasks rows) }
 */
function buildAverageSections(a, opts) {
  const { settingsKey, noun, phrase, prev } = opts;
  const multi = !a.single;
  const tip = (text) => h('p', { class: 'muted small', text });
  const note = (text) => h('p', { class: 'avg-note', text });
  const sec = (...args) => avgSection(settingsKey, ...args);
  const out = [];

  // ✅ Tasks (History only)
  if (opts.tasks) {
    const t = opts.tasks.cur, tp = opts.tasks.prev;
    out.push(sec('tasks', '✅', 'Tasks', t && t.total ? `${t.percent}% done` : '',
      t && t.total ? [
        h('div', { class: 'avg-chips' },
          chip(`✔️ ${t.completed}/${t.total} tasks`),
          multi ? chip(`📅 ${plural(t.daysTracked, 'day')} tracked`) : null,
          multi ? chip(`📈 ${t.perDay} done per day`) : null,
          multi ? chip(`🌟 ${plural(t.perfect, 'perfect day')}`) : null,
          multi && t.best ? chip(`🏆 Best: ${formatShortDate(t.best)}`) : null,
          compareChip(t.percent, tp && tp.total ? tp.percent : null, '% done', noun)),
        note(t.percent >= 80 ? `Hop hop hooray! A strong ${noun} 🎉🐸` : t.percent >= 50 ? 'Steady progress, little frog 🌿' : 'Every small hop counts. Be kind to yourself 💗')
      ] : tip(`No checklist recorded ${phrase}.`)));
  }

  // 🩸 Glucose
  const g = a.glucose, gp = prev && prev.glucose;
  const goals = getGoals();
  const mmol = goals.unit === 'mmol/L';
  const glucoseValue = v => mmol ? Math.round(v / 18 * 10) / 10 : v;
  const pattern = g && window.ProgressPond && window.ProgressPond.timeOfDayPattern
    ? window.ProgressPond.timeOfDayPattern(window.ProgressPond.logsBetween(a.start, a.end).sugarLog) : null;
  out.push(sec('glucose', '🩸', 'Average glucose', g ? fmtGlucose(g.avg) : '',
    g ? [
      h('div', { class: 'avg-chips' },
        chip(`⬆️ High ${fmtGlucose(g.high, true)}`), chip(`⬇️ Low ${fmtGlucose(g.low, true)}`),
        chip(`🎯 ${g.inRange}% in range`, `Your range: ${fmtGlucose(goals.glucoseLow, true)}-${fmtGlucose(goals.glucoseHigh)}`),
        chip(`🌊 Stability ${g.stability}%`),
        chip(`🧪 ${plural(g.count, 'reading')}`),
        compareChip(glucoseValue(g.avg), gp ? glucoseValue(gp.avg) : null, ' ' + goals.unit, noun, mmol ? 1 : 0),
        compareChip(g.inRange, gp ? gp.inRange : null, '% in range', noun)),
      g.byTime && g.byTime.length > 1
        ? h('div', { class: 'avg-chips time-of-day', 'aria-label': 'Glucose by time of day' },
            g.byTime.map(b => chip(`${b.emoji} ${b.label} ${fmtGlucose(b.avg, true)}${b.highs ? ` · ${b.highs}⬆️` : ''}${b.lows ? ` · ${b.lows}⬇️` : ''}`,
              `${plural(b.count, 'reading')} in the ${b.label.toLowerCase()}`)))
        : null,
      pattern ? note(pattern) : null,
      note(g.inRange === 100 ? `All readings in range ${phrase}! Hoppy days 🐸✨`
        : g.inRange >= 70 ? 'Mostly in range, nice and steady 🌿'
        : `A bumpy pond ${phrase}. Be gentle with yourself 💗`)
    ] : tip('Log glucose in the Progress Pond tab to see your average 🩸')));

  // 😊 Mood (+ stress & energy)
  const m = a.mood, mp = prev && prev.mood;
  const moodBody = [];
  if (m) {
    moodBody.push(h('p', {}, `Mostly feeling ${m.emoji} `, h('strong', { text: m.label }), ` (average ${m.avg}/10)`));
    moodBody.push(h('div', { class: 'avg-chips' },
      multi ? m.counts.split(', ').map(c => chip(c)) : m.logged.map(x => chip(`${x.emoji} ${x.time}`, x.name)),
      compareChip(m.avg, mp ? mp.avg : null, '/10 mood', noun, 1)));
  } else moodBody.push(tip('Tap a mood frog in Progress Pond to track how you feel 🐸'));
  if (a.stress) moodBody.push(h('div', { class: 'avg-chips' }, chip(`🧠 Stress: mostly ${a.stress.label} (${a.stress.avg}/10)`),
    compareChip(a.stress.avg, prev && prev.stress ? prev.stress.avg : null, '/10 stress', noun, 1)));
  if (a.energy) moodBody.push(h('div', { class: 'avg-chips' }, chip(`⚡ Energy: mostly ${a.energy.label} (${a.energy.avg}/10)`),
    compareChip(a.energy.avg, prev && prev.energy ? prev.energy.avg : null, '/10 energy', noun, 1)));
  out.push(sec('mood', m ? m.emoji : '😊', 'Average mood', m ? `${m.emoji} ${m.label}` : '', moodBody));

  // 🌿 Hops
  const hp = a.hops;
  const hopsValue = hp.open.length || hp.done.length
    ? (hp.open.length ? `${hp.open.length} to go · ${hp.done.length} done` : `${hp.done.length} done`) : '';
  const shownDone = hp.done.slice(-15);
  out.push(sec('hops', '🌿', 'Hops', hopsValue, [
    h('div', { class: 'avg-chips' },
      multi && hp.done.length ? chip(`📈 ${Math.round(hp.done.length / Math.max(1, hp.days) * 10) / 10} per hopping day`) : null,
      compareChip(hp.done.length, prev ? prev.hops.done.length : null, ' done', noun)),
    hp.open.length
      ? [h('p', { class: 'muted small', text: `Still to hop (${hp.open.length}):` }),
         h('ul', {}, hp.open.map(x => h('li', { text: `${PRIORITY_EMOJI[x.priority] || '🌿'} ${x.text}` })))]
      : (hp.done.length ? note('Every hop done! Ribbit ribbit 🎉🐸') : tip('Add hops in the Progress Pond tab 🌿')),
    hp.done.length
      ? [h('p', { class: 'muted small', text: `Hopped ${phrase} (${hp.done.length})${hp.done.length > shownDone.length ? `, latest ${shownDone.length}` : ''}:` }),
         h('ul', {}, shownDone.map(x => h('li', { text: `🐸 ${x.text}${x.priority ? ' ' + PRIORITY_EMOJI[x.priority] : ''} · ${multi ? formatShortDate(x.day) + ' ' : ''}${x.time}` })))]
      : null
  ]));

  // 💧 Hydration
  const w = a.water, wp = prev && prev.water;
  const shown = multi ? Math.round(w.perDay) : w.glasses;
  const drops = h('div', { class: 'droplets', 'aria-label': `${shown} of ${w.goal} glasses` },
    Array.from({ length: Math.max(w.goal, shown) }, (_, i) => h('span', { class: i < shown ? '' : 'empty-drop', text: '💧' })));
  out.push(sec('water', '💧', 'Hydration',
    multi ? (w.days ? `${w.perDay} glasses/day` : '') : (w.glasses ? `${w.glasses} / ${w.goal} glasses` : ''),
    multi
      ? (w.days ? [drops,
          h('div', { class: 'avg-chips' },
            chip(`🎯 ${w.goal}+ glasses on ${w.goalDays} of ${plural(w.days, 'day')}`), chip(`🫗 ${w.glasses} glasses total`),
            compareChip(w.perDay, wp && wp.days ? wp.perDay : null, ' glasses/day', noun, 1)),
          note(w.perDay >= w.goal ? 'A well-filled pond! 🐸💦' : 'Keep sipping, little frog 💧')]
        : tip('Tap the droplets in Progress Pond as you drink 💧'))
      : [drops,
          h('div', { class: 'avg-chips' }, compareChip(w.glasses, wp ? wp.glasses : null, ' glasses', noun)),
          w.glasses >= w.goal ? note('Fully hydrated froggy! 🐸💦')
            : w.glasses ? note(`${w.goal - w.glasses} more glass${w.goal - w.glasses === 1 ? '' : 'es'} to fill your pond 💧`)
            : tip('Tap the droplets in Progress Pond as you drink 💧')]));

  // 😴 Sleep
  const sl = a.sleep;
  out.push(sec('sleep', '😴', multi ? 'Average sleep' : 'Sleep', sl ? `${sl.avg} hrs` : '',
    sl ? [h('div', { class: 'avg-chips' },
            multi ? chip(`🛏️ Quality: ${sl.qualities}`) : chip(`🛏️ Quality: ${sl.quality} ${({ Bad: '😵', Good: '😌', Great: '✨' })[sl.quality] || ''}`),
            compareChip(sl.avg, prev && prev.sleep ? prev.sleep.avg : null, ' hrs', noun, 1)),
          note(sl.avg >= goals.sleep ? 'Well-rested little frog 🌙' : 'Short nights. Maybe a cozy early bedtime? 🛌')]
       : tip('Log your sleep in Progress Pond 🌙')));

  // 🏃 Movement
  const ex = a.exercise, exp = prev && prev.exercise;
  out.push(sec('exercise', '🏃', 'Movement', ex ? (multi ? `${ex.minutes} min total` : `${ex.minutes} min`) : '',
    ex ? [h('div', { class: 'avg-chips' },
            chip(`🏅 ${ex.types}`),
            multi ? chip(`📈 ${ex.perDay} min per active day`) : null,
            multi ? chip(`📅 ${plural(ex.days, 'active day')}`) : null,
            compareChip(ex.minutes, prev ? (exp ? exp.minutes : 0) : null, ' min', noun)),
          note((multi ? ex.perDay : ex.minutes) >= goals.movement ? `Leaping along! ${goals.movement}+ minutes 💙` : 'Every hop counts 🐸')]
       : tip('Log a walk, yoga, gym or cardio in Progress Pond 🏃')));

  // 🥣 Carbs & insulin
  const f = a.food, fp = prev && prev.food;
  out.push(sec('food', '🥣', 'Carbs & insulin',
    f ? (multi ? `${f.carbsPerDay} g · ${f.insulinPerDay} u per day` : `${f.carbs} g · ${f.insulin} u`) : '',
    f ? h('div', { class: 'avg-chips' },
          chip(`🥣 ${f.carbs} g carbs (${f.carbEntries})`),
          chip(`💉 ${f.insulin} units (${plural(f.doses, 'dose')})`),
          compareChip(multi ? f.carbsPerDay : f.carbs, fp ? (multi ? fp.carbsPerDay : fp.carbs) : null, multi ? ' g carbs/day' : ' g carbs', noun),
          compareChip(multi ? f.insulinPerDay : f.insulin, fp ? (multi ? fp.insulinPerDay : fp.insulin) : null, multi ? ' u/day' : ' u', noun, 1))
      : tip('Log carbs and insulin in Progress Pond 🥣💉')));

  // 🩺 Symptoms (only when logged)
  if (a.symptoms) out.push(sec('symptoms', '🩺', 'Symptoms', a.symptoms, tip('Rest up and take care 💗')));

  // 🔗 Mood vs. tasks (History week/month)
  if (opts.links) {
    const rows = opts.links;
    const best = rows.filter(r => r.yes && r.no).sort((x, y) => (y.yes.pct - y.no.pct) - (x.yes.pct - x.no.pct))[0];
    out.push(sec('links', '🔗', 'Mood vs. tasks', rows.length ? `${plural(rows.length, 'pattern')}` : '',
      rows.length ? [
        h('ul', { class: 'links-list' }, rows.map(r => h('li', {},
          h('span', { class: 'avg-emoji', 'aria-hidden': 'true', text: r.emoji }),
          h('span', {},
            r.yes ? [h('strong', { text: `${r.yesLabel}: ${r.yes.pct}%` }), ` done (${plural(r.yes.days, 'day')})`] : null,
            r.yes && r.no ? ' · ' : null,
            r.no ? [h('strong', { text: `${r.noLabel}: ${r.no.pct}%` }), ` (${plural(r.no.days, 'day')})`] : null)))),
        best && best.yes.pct - best.no.pct >= 10
          ? note(`💡 You check off more ${best.when} (${best.no.pct}% → ${best.yes.pct}%) ${best.emoji}`)
          : tip('Average task completion on days grouped by your Progress Pond logs.')
      ] : tip('Log Progress Pond data on days you track tasks to see how they connect 🐸')));
  }
  return out;
}

// Today tab: today's averages.
function renderPondAverages() {
  const box = $('#pondAverages');
  if (!box) return;
  box.innerHTML = '';
  if (!window.ProgressPond || !window.ProgressPond.periodAverages) {
    box.append(h('p', { class: 'muted small', text: 'Progress Pond is still loading...' }));
    return;
  }
  const day = currentTaskDay();
  box.append(...buildAverageSections(window.ProgressPond.periodAverages(day, day),
    { settingsKey: 'openAverages', noun: null, phrase: day === dateKey() ? 'today' : 'this day' }));
}

// Checklist numbers for a History period (and the period before it, for comparisons).
function taskTotals(period, key) {
  if (period === 'daily') {
    const day = state.history[key];
    if (!hasDayRecord(key)) return { total: 0, completed: 0, percent: 0 };
    return dayStats(day);
  }
  const s = buildSummary(period, key);
  const t = s.totals;
  return {
    total: t.total, completed: t.completed, percent: t.percent, perfect: t.perfect, best: t.best,
    daysTracked: t.daysTracked, perDay: t.daysTracked ? Math.round(t.completed / t.daysTracked * 10) / 10 : 0
  };
}

// "Mood vs. tasks": average checklist completion on days grouped by Progress Pond data.
function moodVsTasks(range) {
  const metrics = window.ProgressPond.dailyMetrics(range.start, range.end);
  const g = getGoals();
  const groups = [
    ['😴', `Slept ${g.sleep}+ hrs`, `Under ${g.sleep} hrs`, `after ${g.sleep}+ hours of sleep`, m => m.sleep == null ? null : m.sleep >= g.sleep],
    ['🧠', 'Calm or mild stress', 'Higher stress', 'on calmer days', m => m.stress == null ? null : m.stress <= 3 ? true : m.stress >= 5 ? false : null],
    ['😊', 'Good-mood days', 'Low-mood days', 'on good-mood days', m => m.mood == null ? null : m.mood >= 7 ? true : m.mood < 5 ? false : null],
    ['⚡', 'Good energy', 'Low energy', 'on good-energy days', m => m.energy == null ? null : m.energy >= 7 ? true : m.energy <= 3 ? false : null],
    ['🩸', 'Glucose mostly in range', 'More highs or lows', 'when your glucose is mostly in range', m => m.inRange == null ? null : m.inRange >= 70],
    ['💧', `${g.water}+ glasses of water`, `Under ${g.water} glasses`, `when you drink ${g.water}+ glasses of water`, m => m.water == null ? null : m.water >= g.water],
    ['🏃', `${g.movement}+ min of movement`, 'Less movement', `on days you move ${g.movement}+ minutes`, m => (m.exercise || 0) >= g.movement]
  ];
  return groups.map(([emoji, yesLabel, noLabel, when, test]) => {
    const bucket = { true: [], false: [] };
    Object.keys(metrics).forEach(k => {
      if (!hasDayRecord(k)) return;
      const s = dayStats(state.history[k]);
      if (!s.total) return;
      const r = test(metrics[k]);
      if (r === true || r === false) bucket[r].push(s.percent);
    });
    const avg = list => list.length ? { pct: Math.round(list.reduce((x, y) => x + y, 0) / list.length), days: list.length } : null;
    return { emoji, yesLabel, noLabel, when, yes: avg(bucket.true), no: avg(bucket.false) };
  }).filter(r => r.yes || r.no);
}

// History: averages card for the viewed day / week / month, compared with the one before.
function renderHistoryAverages(period, range) {
  if (!window.ProgressPond || !window.ProgressPond.periodAverages) return null;
  const pond = window.ProgressPond;
  const prevKey = period === 'daily' ? addDays(viewedDay, -1) : shiftPeriod(period, viewedDay, -1);
  const prevRange = periodRange(period, prevKey);
  const noun = PERIOD_NOUN[period];
  const today = dateKey();
  const isCurrent = today >= range.start && today <= range.end;
  const phrase = period === 'daily' ? (isCurrent ? 'today' : 'this day') : `this ${noun}`;
  const prevTasks = taskTotals(period, prevKey);
  return h('div', { class: 'day-notes history-averages' },
    h('h3', { text: `Averages for ${period === 'daily' ? 'the day' : `the ${noun}`}` }),
    h('p', { class: 'muted small', text: `Arrows compare with the previous ${noun}.` }),
    buildAverageSections(pond.periodAverages(range.start, range.end), {
      settingsKey: 'openAveragesHistory', noun, phrase,
      prev: pond.periodAverages(prevRange.start, prevRange.end),
      tasks: { cur: taskTotals(period, viewedDay), prev: prevTasks.total ? prevTasks : null },
      links: period === 'daily' ? null : moodVsTasks(range)
    }));
}

function renderEveningReview() {
  const tasks = viewTasks();
  const past = viewingPastDay();
  const { total, completed, percent } = dayStats({ tasks });
  $('#eveningPercentText').textContent = `${percent}%`;
  $('#eveningProgressFill').style.width = percent + '%';
  $('#resetDayBtn').disabled = completed === 0;
  $('#clearAllBtn').disabled = total === 0;
  $('#eveningMore').hidden = past; // the bulk deletes are for today's checklist only

  const wrap = $('#eveningReview');
  wrap.innerHTML = '';
  const done = tasks.filter(t => t.completed)
    .sort((a, b) => (a.completedAt || '').localeCompare(b.completedAt || ''));
  if (!done.length) {
    wrap.append(h('p', { class: 'muted small', text: past ? 'No tasks completed on this day.' : 'No tasks completed yet today.' }));
    return;
  }
  wrap.append(
    h('h4', { text: `Completed ${past ? 'on ' + formatShortDate(currentTaskDay()) : 'today'} (${completed} of ${total})` }),
    h('ul', { class: 'history-list' }, done.map(t =>
      h('li', { class: 'done' },
        h('span', { class: 'mark', 'aria-hidden': 'true', text: '✓' }),
        h('span', { class: 'sr-only', text: 'Done: ' }),
        h('span', { text: t.text }),
        h('small', { class: 'muted', text: `${t.category}${t.completedAt ? ' · ' + formatTime(t.completedAt) : ''}` })))));
}

function renderTaskItem(task) {
  const li = h('li', { class: `task-item${task.completed ? ' completed' : ''}`, 'data-id': task.id });
  const checkbox = h('input', { type: 'checkbox', 'aria-label': `Mark "${task.text}" ${task.completed ? 'not done' : 'done'}`, onchange: () => toggleTaskCompletion(task.id) });
  checkbox.checked = task.completed;
  const text = h('span', { class: 'task-text', text: task.text, title: 'Double-click to edit', ondblclick: () => startInlineEdit(task, li) });
  [
    checkbox,
    text,
    task.completed && task.completedAt ? h('small', { class: 'task-meta', text: formatTime(task.completedAt) }) : null,
    h('div', { class: 'task-actions' },
      h('button', { class: 'btn tiny ghost', type: 'button', text: 'Edit', onclick: () => startInlineEdit(task, li) }),
      h('button', { class: 'btn tiny danger', type: 'button', text: 'Delete', onclick: () => {
        const msg = viewingPastDay()
          ? `Delete "${task.text}" from ${formatLongDate(currentTaskDay())}? Other days and today's checklist keep it.`
          : `Delete "${task.text}"? It will also be removed from past history.`;
        if (confirm(msg)) deleteTask(task.id);
      } }))
  ].forEach(child => { if (child) li.append(child); });
  return li;
}

function startInlineEdit(task, li) {
  const textSpan = li.querySelector('.task-text');
  if (!textSpan) return;
  const input = h('input', { class: 'input grow', type: 'text', 'aria-label': `Edit ${task.text}` });
  input.value = task.text;
  textSpan.replaceWith(input);
  input.focus();
  input.select();

  let finished = false;
  const finish = (save) => {
    if (finished) return;
    finished = true;
    if (save) editTask(task.id, input.value);
    renderAll();
  };
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
}

let lastPercent = 0;
function renderProgress() {
  const { total, completed, percent } = dayStats({ tasks: viewTasks() });
  $('#progressCount').textContent = `${completed}/${total} tasks complete`;
  const fill = $('#progressBarFill');
  const label = $('#progressLabel');
  fill.style.width = percent + '%';
  if (percent === lastPercent) { label.textContent = percent + '%'; return; }
  const from = lastPercent, start = performance.now();
  lastPercent = percent;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / 500);
    label.textContent = Math.round(from + (percent - from) * t * (2 - t)) + '%';
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ---------- History view (one day at a time) ---------- */

let viewedDay = dateKey();

const ACTIVITY_LABELS = {
  added: 'Added', completed: 'Completed', unchecked: 'Unchecked', edited: 'Edited', deleted: 'Deleted'
};

// Days that have anything to show: checklist records, brain dump notes or Progress Pond data.
function historyDays() {
  return [...new Set(recordedDays().concat(pondDays()))].sort();
}

let historyChart = null;

const PERIOD_NOUN = { daily: 'day', weekly: 'week', monthly: 'month' };

// Start of the period just before / after the one containing `key`.
function shiftPeriod(period, key, dir) {
  const range = periodRange(period, key);
  if (period === 'weekly') return addDays(range.start, dir * 7);
  const d = parseKey(range.start);
  return dateKey(new Date(d.getFullYear(), d.getMonth() + dir, 1));
}

function renderHistory() {
  const today = dateKey();
  const period = selectedPeriod();
  const range = periodRange(period, viewedDay);
  const days = historyDays();
  const dateInput = $('#histDate');
  dateInput.value = viewedDay;
  dateInput.max = today;
  if (days.length) dateInput.min = days[0];

  const noun = PERIOD_NOUN[period];
  $('#histPrev').textContent = `← Prev ${noun}`;
  $('#histNext').textContent = `Next ${noun} →`;
  $('#histToday').textContent = period === 'daily' ? 'Today' : `This ${noun}`;
  $('#histToday').disabled = today >= range.start && today <= range.end;

  if (period === 'daily') {
    $('#histPrev').disabled = !days.some(d => d < viewedDay);
    $('#histNext').disabled = !days.some(d => d > viewedDay && d <= today);
    const idx = days.indexOf(viewedDay);
    $('#histPosition').textContent = days.length
      ? (idx >= 0 ? `Day ${idx + 1} of ${days.length} recorded` : `${days.length} day${days.length === 1 ? '' : 's'} recorded`)
      : 'No history yet';
  } else {
    $('#histPrev').disabled = !days.some(d => d < range.start);
    $('#histNext').disabled = shiftPeriod(period, viewedDay, 1) > today;
    const n = days.filter(d => d >= range.start && d <= range.end).length;
    $('#histPosition').textContent = `${n} recorded day${n === 1 ? '' : 's'} this ${noun}`;
  }

  if (historyChart) { historyChart.destroy(); historyChart = null; }
  const box = $('#historyDay');
  box.innerHTML = '';
  if (period === 'daily') renderHistoryDay(box);
  else renderHistoryRange(box, period, range);
  renderSummaryRange();
}

function historyTitle(text, isCurrent) {
  return h('div', { class: 'day-title' },
    h('h2', { text }),
    isCurrent ? h('span', { class: 'pill live', text: 'In progress' }) : null);
}

function renderHistoryDay(box) {
  const today = dateKey();
  const day = state.history[viewedDay];
  const isToday = viewedDay === today;
  box.append(historyTitle(formatLongDate(viewedDay), isToday));

  const dayNotes = notesBetween(viewedDay, viewedDay);
  const pondSection = renderPondSection(viewedDay, viewedDay);
  if (!hasDayRecord(viewedDay) && !dayNotes.length && !pondSection) {
    box.append(h('p', { class: 'empty', text: 'Nothing was recorded on this day.' }));
    return;
  }
  if (hasDayRecord(viewedDay)) {
    const s = dayStats(day);
    box.append(
      h('div', { class: 'day-stats' },
        h('strong', { text: `${s.completed}/${s.total} completed` }),
        h('span', { text: `${s.percent}%` })),
      progressBar(s.percent));

    const tasksCol = h('div', { class: 'day-checklist' }, h('h3', { text: 'Checklist' }));
    if (!day.tasks.length) tasksCol.append(h('p', { class: 'muted small', text: 'No tasks.' }));
    groupByCategory(day.tasks).forEach(([cat, list]) => {
      const done = list.filter(t => t.completed).length;
      tasksCol.append(
        h('h4', { text: `${cat} · ${done}/${list.length}` }),
        h('ul', { class: 'history-list' }, list.map(t =>
          h('li', { class: t.completed ? 'done' : 'missed' },
            h('span', { class: 'mark', 'aria-hidden': 'true', text: t.completed ? '✓' : '○' }),
            h('span', { class: 'sr-only', text: t.completed ? 'Done: ' : 'Not done: ' }),
            h('span', { text: t.text }),
            t.completed && t.completedAt ? h('small', { class: 'muted', text: formatTime(t.completedAt) }) : null,
            h('button', { class: 'btn-x', type: 'button', text: '×', title: 'Delete from history', 'aria-label': `Delete "${t.text}" from history`, onclick: () => {
              if (confirm(`Delete "${t.text}" from history? It's removed from every day it appears on (and from Today, if it's there).`)) deleteFromHistory(t);
            } })))));
    });
    box.append(tasksCol);
  }
  const averages = renderHistoryAverages('daily', { start: viewedDay, end: viewedDay });
  if (averages) box.append(averages);
  if (pondSection) box.append(pondSection);
  if (dayNotes.length) box.append(renderNotesSection(dayNotes, false));

  if (!isToday) {
    box.append(h('div', { class: 'day-footer' },
      h('button', { class: 'btn tiny', type: 'button', text: '✏️ Edit this day\'s tasks', onclick: () => {
        setTaskDay(viewedDay);
        switchTab('today');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } })));
  }
  if (hasDayRecord(viewedDay) && !isToday) {
    box.append(h('div', { class: 'day-footer' },
      h('button', { class: 'btn tiny danger', type: 'button', text: 'Delete this day\'s checklist from history', onclick: () => {
        if (!confirm(`Remove the checklist for ${formatLongDate(viewedDay)} from history? This can't be undone.`)) return;
        delete state.history[viewedDay];
        saveData();
        renderHistory();
      } })));
  }
}

function renderHistoryRange(box, period, range) {
  const today = dateKey();
  box.append(historyTitle(rangeLabel(period, range), today >= range.start && today <= range.end));

  const summary = buildSummary(period, viewedDay);
  const pondSection = renderPondSection(range.start, range.end);
  if (!summary.days.length && !summary.notes.length && !pondSection) {
    box.append(h('p', { class: 'empty', text: `Nothing was recorded this ${PERIOD_NOUN[period]}.` }));
    return;
  }

  const t = summary.totals;
  box.append(
    h('div', { class: 'stat-tiles' },
      [['Days tracked', String(t.daysTracked)], ['Tasks done', `${t.completed}/${t.total}`], ['Avg completion', `${t.percent}%`], ['Perfect days', String(t.perfect)]]
        .map(([label, value]) => h('div', { class: 'stat-tile' }, h('strong', { text: value }), h('span', { text: label })))),
    progressBar(t.percent));

  if (summary.days.length) {
    const cols = h('div', { class: 'history-cols' });

    // Day by day: each row opens that day.
    const daysCol = h('div', {}, h('h3', { text: 'Day by day' }),
      h('ul', { class: 'range-days' }, summary.days.map(d =>
        h('li', {},
          h('button', { class: 'range-day', type: 'button', title: 'Open this day', onclick: () => openDay(d.key) },
            h('span', { class: 'range-day-name', text: formatShortDate(d.key) }),
            h('span', { class: 'range-day-count', text: `${d.stats.completed}/${d.stats.total}` }),
            progressBar(d.stats.percent))))));

    const catCol = h('div', {}, h('h3', { text: 'By category' }),
      h('ul', { class: 'range-days' }, summary.categories.map(c =>
        h('li', { class: 'range-cat' },
          h('span', { class: 'range-day-name', text: c.name }),
          h('span', { class: 'range-day-count', text: `${c.completed}/${c.total}` }),
          progressBar(c.percent)))));
    if (summary.mostConsistent.length) {
      catCol.append(h('h4', { text: 'Most consistent' }),
        h('ul', { class: 'history-list' }, summary.mostConsistent.map(x =>
          h('li', { class: 'done' }, h('span', { class: 'mark', 'aria-hidden': 'true', text: '✓' }), h('span', {}), h('span', { text: x.text }),
            h('small', { class: 'muted', text: `${x.completed}/${x.total} days` })))));
    }
    if (summary.mostMissed.length) {
      catCol.append(h('h4', { text: 'Most often missed' }),
        h('ul', { class: 'history-list' }, summary.mostMissed.map(x =>
          h('li', { class: 'missed' }, h('span', { class: 'mark', 'aria-hidden': 'true', text: '○' }), h('span', {}), h('span', { text: x.text }),
            h('small', { class: 'muted', text: `missed ${x.total - x.completed}` })))));
    }
    cols.append(daysCol, catCol);
    box.append(cols);
  }
  const averages = renderHistoryAverages(period, range);
  if (averages) box.append(averages);
  if (pondSection) box.append(pondSection);
  if (summary.notes.length) box.append(renderNotesSection(summary.notes, true));
}

function openDay(key) {
  const daily = document.querySelector('input[name="period"][value="daily"]');
  if (daily) daily.checked = true;
  showDay(key);
}

function renderNotesSection(notes, showDate) {
  return h('div', { class: 'day-notes' },
    h('h3', { text: `Brain Dump notes (${notes.length})` }),
    notes.map(n => h('article', { class: 'note' },
      h('time', { datetime: n.at, text: showDate ? `${formatShortDate(noteDay(n))}, ${formatTime(n.at)}` : formatTime(n.at) }),
      h('p', { class: 'note-text', text: n.text }))));
}

/* ---------- History graph: tick which things to compare ----------
   One checkbox per thing on the graph (all task categories share one "Tasks" box).
   Unticked ones are remembered, so a comparison stays set up from day to day. */
const graphGroup = ds => (ds.isTask ? 'Tasks' : ds.label);

function applyGraphVisibility(chart) {
  const hidden = new Set(state.settings.historyGraphHidden || []);
  const usedAxes = {};
  chart.data.datasets.forEach((ds, i) => {
    const show = !hidden.has(graphGroup(ds));
    chart.setDatasetVisibility(i, show);
    if (show) usedAxes[ds.yAxisID] = true;
  });
  // Only show the scales of the things being compared.
  Object.entries(chart.options.scales).forEach(([id, scale]) => {
    if (id === 'x' || id === 'yTasks') return;
    scale.display = !!usedAxes[id];
  });
  chart.update();
}

function buildGraphPicker(box, chart) {
  const groups = [];
  chart.data.datasets.forEach(ds => {
    const name = graphGroup(ds);
    if (!groups.some(g => g.name === name)) groups.push({ name, color: ds.isTask ? null : ds.borderColor || ds.backgroundColor });
  });
  if (groups.length < 2) { applyGraphVisibility(chart); return; }

  const hiddenSet = () => new Set(state.settings.historyGraphHidden || []);
  const setHidden = set => {
    state.settings.historyGraphHidden = [...set];
    saveData();
    applyGraphVisibility(chart);
    boxes.forEach(b => { b.input.checked = !set.has(b.name); });
  };

  const boxes = groups.map(g => {
    const input = h('input', { type: 'checkbox' });
    input.checked = !hiddenSet().has(g.name);
    input.addEventListener('change', () => {
      const set = hiddenSet();
      if (input.checked) set.delete(g.name); else set.add(g.name);
      setHidden(set);
    });
    const swatch = h('span', { class: 'graph-swatch', 'aria-hidden': 'true', text: g.color ? '' : '✅' });
    if (g.color) swatch.style.background = g.color;
    return { name: g.name, input, el: h('label', { class: 'graph-pick' }, input, swatch, h('span', { text: g.name })) };
  });
  const names = groups.map(g => g.name);
  const showAll = h('button', { type: 'button', class: 'btn tiny ghost', text: 'Show all' });
  const clearAll = h('button', { type: 'button', class: 'btn tiny ghost', text: 'Clear' });
  showAll.addEventListener('click', () => { const set = hiddenSet(); names.forEach(n => set.delete(n)); setHidden(set); });
  clearAll.addEventListener('click', () => { const set = hiddenSet(); names.forEach(n => set.add(n)); setHidden(set); });

  box.append(h('legend', { text: 'Compare on the graph' }),
    h('div', { class: 'graph-picks' }, boxes.map(b => b.el)),
    h('div', { class: 'graph-pick-actions' }, showAll, clearAll));
  box.hidden = false;
  box._sync = () => { const set = hiddenSet(); boxes.forEach(b => { b.input.checked = !set.has(b.name); }); };

  // Tapping a name in the graph's own legend ticks / unticks the same box.
  chart.options.plugins.legend.onClick = (e, item) => {
    const ds = chart.data.datasets[item.datasetIndex];
    const b = ds && boxes.find(x => x.name === graphGroup(ds));
    if (b) { b.input.checked = !b.input.checked; b.input.dispatchEvent(new Event('change')); }
  };
  applyGraphVisibility(chart);
}

// Progress Pond block for History: trend graph, summary and hops for a date range.
function renderPondSection(start, end) {
  const pond = window.ProgressPond;
  if (!pond || !pond.rangeSummary) return null;
  const sum = pond.rangeSummary(start, end);
  const hops = pond.hopsBetween(start, end);
  if (!sum.hasData && !hops.completed.length) return null;

  const multiDay = start !== end;
  const section = h('div', { class: 'day-notes pond-history' }, h('h3', { text: 'Progress Pond' }));
  if (sum.hasData) {
    const canvas = h('canvas', { role: 'img', 'aria-label': 'Progress Pond trends for this period' });
    const picker = h('fieldset', { class: 'graph-picker', hidden: true });
    section.append(picker,
      h('div', { class: 'chart-container' }, h('div', { class: 'zoom-stage' }, canvas)),
      h('p', { class: 'muted small chart-hint', text: 'Pinch the graph or use 🔍 to zoom from 10% to 500%. Drag to look around; double-tap to zoom.' }),
      h('ul', { class: 'pond-summary' }, sum.lines.map(line => h('li', { text: line }))));
    // Draw once the canvas is in the page so it gets its real size.
    requestAnimationFrame(() => {
      if (!canvas.isConnected) return;
      if (historyChart) historyChart.destroy();
      historyChart = pond.renderRangeChart(canvas, start, end);
      if (!historyChart) return;
      buildGraphPicker(picker, historyChart);
      canvas._popoutTitle = `Progress Pond · ${start === end ? formatLongDate(start) : `${formatShortDate(start)} – ${formatShortDate(end)}`}`;
      // The full-screen graph gets the same compare boxes; changes there carry back here.
      canvas._popoutExtras = (chart, extrasBox) => {
        const p = h('fieldset', { class: 'graph-picker', hidden: true });
        extrasBox.append(p);
        buildGraphPicker(p, chart);
      };
      canvas._popoutClosed = () => { if (historyChart) applyGraphVisibility(historyChart); picker._sync && picker._sync(); };
    });
  }
  if (hops.completed.length) {
    section.append(h('h4', { text: `Hops completed (${hops.completed.length})` }),
      h('ul', { class: 'history-list' }, hops.completed.map(x =>
        h('li', { class: 'done' },
          h('span', { class: 'mark', 'aria-hidden': 'true', text: '✓' }),
          h('span', { class: 'sr-only', text: 'Done: ' }),
          h('span', { text: x.text }),
          h('small', { class: 'muted', text: multiDay ? `${formatShortDate(x.day)} · ${x.time}` : x.time })))));
  }
  return section;
}

function showDay(key) {
  const today = dateKey();
  viewedDay = key > today ? today : key;
  renderHistory();
}

/* ---------- Summary periods ---------- */

function selectedPeriod() {
  const r = document.querySelector('input[name="period"]:checked');
  return r ? r.value : 'daily';
}

function periodRange(period, key) {
  if (period === 'weekly') {
    const d = parseKey(key);
    const offset = (d.getDay() + 6) % 7; // Monday = 0
    const start = addDays(key, -offset);
    return { start, end: addDays(start, 6) };
  }
  if (period === 'monthly') {
    const d = parseKey(key);
    return {
      start: dateKey(new Date(d.getFullYear(), d.getMonth(), 1)),
      end: dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0))
    };
  }
  return { start: key, end: key };
}

function rangeLabel(period, range) {
  if (period === 'monthly') return parseKey(range.start).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  if (period === 'weekly') return `${formatShortDate(range.start)} – ${formatShortDate(range.end)}, ${parseKey(range.end).getFullYear()}`;
  return formatLongDate(range.start);
}

// Days with Progress Pond tracker data (empty if the Progress Pond tab isn't loaded).
function pondDays() {
  return window.ProgressPond && window.ProgressPond.daysWithData ? window.ProgressPond.daysWithData() : [];
}

function renderSummaryRange() {
  const period = selectedPeriod();
  const range = periodRange(period, viewedDay);
  const days = new Set(recordedDays());
  if ($('#optPond').checked || $('#optHops').checked) pondDays().forEach(d => days.add(d));
  const n = [...days].filter(d => d >= range.start && d <= range.end).length;
  $('#summaryRange').textContent = `${rangeLabel(period, range)} · ${n} recorded day${n === 1 ? '' : 's'}`;
  $('#downloadPdf').disabled = n === 0;
  $('#downloadPdf').textContent = `Download ${{ daily: 'daily', weekly: 'weekly', monthly: 'monthly' }[period]} PDF`;
}

function buildSummary(period, key) {
  const range = periodRange(period, key);
  const keys = Object.keys(state.history).filter(k => hasDayRecord(k) && k >= range.start && k <= range.end).sort();
  const days = keys.map(k => ({ key: k, ...state.history[k], stats: dayStats(state.history[k]) }));

  const categories = new Map();
  const taskCounts = new Map();
  let total = 0, completed = 0, perfect = 0, activityCount = 0;
  days.forEach(d => {
    total += d.stats.total;
    completed += d.stats.completed;
    activityCount += d.activity.length;
    if (d.stats.total && d.stats.completed === d.stats.total) perfect++;
    d.tasks.forEach(t => {
      const c = categories.get(t.category) || { total: 0, completed: 0 };
      c.total++; if (t.completed) c.completed++;
      categories.set(t.category, c);
      const id = `${t.category}::${t.text}`;
      const tc = taskCounts.get(id) || { text: t.text, category: t.category, total: 0, completed: 0 };
      tc.total++; if (t.completed) tc.completed++;
      taskCounts.set(id, tc);
    });
  });

  const withTasks = days.filter(d => d.stats.total);
  const best = withTasks.slice().sort((a, b) => b.stats.percent - a.stats.percent || b.stats.completed - a.stats.completed)[0];
  const tasks = [...taskCounts.values()];

  return {
    period, range, label: rangeLabel(period, range), days,
    notes: notesBetween(range.start, range.end),
    totals: {
      daysTracked: days.length,
      total, completed,
      percent: total ? Math.round((completed / total) * 100) : 0,
      perfect, activityCount,
      best: best ? best.key : null
    },
    categories: [...categories].map(([name, c]) => ({ name, ...c, percent: c.total ? Math.round((c.completed / c.total) * 100) : 0 })),
    mostConsistent: tasks.filter(t => t.completed).sort((a, b) => b.completed / b.total - a.completed / a.total || b.completed - a.completed).slice(0, 5),
    mostMissed: tasks.filter(t => t.completed < t.total).sort((a, b) => (b.total - b.completed) - (a.total - a.completed)).slice(0, 5)
  };
}

/* ---------- PDF generation (jsPDF, bundled in /vendor) ---------- */

// Built-in PDF fonts only cover Latin-1: normalise smart punctuation and drop emoji etc.
function pdfText(s) {
  return String(s)
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...')
    .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/gu, '')
    .replace(/ {2,}/g, ' ').trim();
}

function generatePdf(summary, opts) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 48;
  const CW = W - M * 2;
  const ACCENT = [214, 51, 127], MUTED = [142, 90, 118], TEXT = [74, 44, 61], GREEN = [42, 125, 56], LINE = [249, 207, 224];
  let y = M;

  const setFont = (size, style = 'normal', color = TEXT) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };
  const ensure = (needed) => { if (y + needed > H - M) { doc.addPage(); y = M; } };
  const para = (text, size = 10, style = 'normal', color = TEXT, x = M, width = CW) => {
    setFont(size, style, color);
    const lines = doc.splitTextToSize(pdfText(text), width);
    const lh = size * 1.35;
    lines.forEach(line => { ensure(lh); doc.text(line, x, y + size); y += lh; });
  };
  const heading = (text) => {
    ensure(80); // keep a heading together with its first lines
    y += 10;
    setFont(13, 'bold', ACCENT);
    doc.text(pdfText(text), M, y + 13);
    y += 20;
    doc.setDrawColor(...LINE); doc.setLineWidth(0.75); doc.line(M, y, W - M, y);
    y += 8;
  };
  const bar = (x, yy, w, percent) => {
    doc.setFillColor(255, 225, 238); doc.roundedRect(x, yy, w, 6, 3, 3, 'F');
    if (percent > 0) { doc.setFillColor(...ACCENT); doc.roundedRect(x, yy, Math.max(6, w * percent / 100), 6, 3, 3, 'F'); }
  };
  const checkbox = (x, yy, done) => {
    doc.setLineWidth(0.8);
    doc.setDrawColor(...(done ? GREEN : MUTED));
    doc.rect(x, yy, 8, 8);
    if (done) { doc.setDrawColor(...GREEN); doc.setLineWidth(1.4); doc.line(x + 1.6, yy + 4.2, x + 3.4, yy + 6.2); doc.line(x + 3.4, yy + 6.2, x + 6.6, yy + 1.8); }
  };

  // Title
  const periodName = { daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' }[summary.period];
  setFont(20, 'bold'); doc.text(`${periodName} Summary`, M, y + 20); y += 28;
  setFont(11, 'normal', MUTED); doc.text(pdfText(summary.label), M, y + 11); y += 16;
  setFont(8, 'normal', MUTED); doc.text(pdfText(`Daily Checklist Hub · generated ${new Date().toLocaleString()}`), M, y + 8); y += 22;

  // Stat tiles
  const t = summary.totals;
  const tiles = summary.period === 'daily'
    ? [['Completed', `${t.completed}/${t.total}`], ['Completion', `${t.percent}%`], ['Tasks left', String(t.total - t.completed)]]
    : [['Days tracked', String(t.daysTracked)], ['Tasks completed', `${t.completed}/${t.total}`], ['Avg completion', `${t.percent}%`], ['Perfect days', String(t.perfect)]];
  const gap = 10, tw = (CW - gap * (tiles.length - 1)) / tiles.length;
  tiles.forEach(([label, value], i) => {
    const x = M + i * (tw + gap);
    doc.setFillColor(255, 240, 246); doc.roundedRect(x, y, tw, 52, 6, 6, 'F');
    setFont(18, 'bold'); doc.text(value, x + 12, y + 26);
    setFont(8, 'normal', MUTED); doc.text(label.toUpperCase(), x + 12, y + 42);
  });
  y += 64;
  bar(M, y, CW, t.percent); y += 16;
  if (summary.period !== 'daily' && t.best) {
    const b = summary.days.find(d => d.key === t.best);
    para(`Best day: ${formatLongDate(t.best)} (${b.stats.completed}/${b.stats.total}, ${b.stats.percent}%)`, 10, 'normal', MUTED);
  }

  // Category breakdown
  if (summary.categories.length) {
    heading('By category');
    summary.categories.forEach(c => {
      ensure(18);
      setFont(10); doc.text(pdfText(c.name), M, y + 10);
      setFont(10, 'normal', MUTED); doc.text(`${c.completed}/${c.total}  ${c.percent}%`, M + 230, y + 10, { align: 'right' });
      bar(M + 245, y + 4, CW - 245, c.percent);
      y += 18;
    });
  }

  // Day-by-day table for multi-day reports
  if (summary.period !== 'daily') {
    heading('Day by day');
    summary.days.forEach(d => {
      ensure(18);
      setFont(10); doc.text(pdfText(formatLongDate(d.key)), M, y + 10);
      setFont(10, 'normal', MUTED); doc.text(`${d.stats.completed}/${d.stats.total}  ${d.stats.percent}%`, M + 330, y + 10, { align: 'right' });
      bar(M + 345, y + 4, CW - 345, d.stats.percent);
      y += 18;
    });

    if (summary.mostConsistent.length) {
      heading('Most consistent');
      summary.mostConsistent.forEach(x => para(`${x.text}  -  done ${x.completed} of ${x.total} days (${x.category})`, 10));
    }
    if (summary.mostMissed.length) {
      heading('Most often missed');
      summary.mostMissed.forEach(x => para(`${x.text}  -  missed ${x.total - x.completed} of ${x.total} days (${x.category})`, 10));
    }
  }

  // Progress Pond graph + summary (optional)
  if (summary.pondRequested) {
    const pond = summary.pond;
    const imgH = pond ? CW * pond.height / pond.width : 0;
    ensure(imgH + 60); // keep the heading with the graph
    heading('Progress Pond');
    if (!pond) {
      para('No Progress Pond data was logged in this period.', 10, 'italic', MUTED);
    } else {
      doc.setDrawColor(...LINE); doc.setLineWidth(0.75);
      doc.addImage(pond.image, 'PNG', M, y, CW, imgH);
      doc.roundedRect(M, y, CW, imgH, 4, 4, 'S');
      y += imgH + 10;
      pond.lines.forEach(line => para(line, 10));
    }
  }

  // Hops (Progress Pond quick goals)
  if (summary.hops) {
    const hops = summary.hops;
    const hopLine = (text, done, right) => {
      setFont(10, 'normal', done ? TEXT : MUTED);
      const lines = doc.splitTextToSize(pdfText(text), CW - 110);
      ensure(lines.length * 13.5 + 2);
      checkbox(M + 6, y + 2, done);
      lines.forEach((line, i) => doc.text(line, M + 22, y + 10 + i * 13.5));
      if (right) { setFont(8, 'normal', MUTED); doc.text(pdfText(right), W - M, y + 10, { align: 'right' }); }
      y += lines.length * 13.5 + 2;
    };
    ensure(60);
    heading(`Hops  (${hops.completed.length} completed)`);
    if (!hops.completed.length) para('No hops completed in this period.', 10, 'italic', MUTED);
    let lastDay = null;
    hops.completed.forEach(x => {
      if (summary.period !== 'daily' && x.day !== lastDay) {
        ensure(30);
        setFont(10, 'bold', MUTED); doc.text(pdfText(formatLongDate(x.day)), M, y + 10); y += 15;
        lastDay = x.day;
      }
      hopLine(x.text, true, x.time);
    });
    if (hops.open.length) {
      ensure(30); y += 4;
      setFont(10, 'bold', MUTED); doc.text('Still open', M, y + 10); y += 15;
      hops.open.forEach(x => hopLine(x.text, false, x.priority));
    }
  }

  // Task details
  const showTasks = !!opts.includeTasks;
  if (showTasks) {
    summary.days.forEach(d => {
      heading(summary.period === 'daily' ? 'Checklist' : `${formatLongDate(d.key)}  (${d.stats.completed}/${d.stats.total})`);
      if (showTasks) {
        if (!d.tasks.length) para('No tasks recorded.', 10, 'italic', MUTED);
        groupByCategory(d.tasks).forEach(([cat, list]) => {
          ensure(30);
          setFont(10, 'bold', MUTED); doc.text(pdfText(cat), M, y + 10); y += 15;
          list.forEach(task => {
            setFont(10, 'normal', task.completed ? TEXT : MUTED);
            const lines = doc.splitTextToSize(pdfText(task.text), CW - 90);
            ensure(lines.length * 13.5 + 2);
            checkbox(M + 6, y + 2, task.completed);
            lines.forEach((line, i) => doc.text(line, M + 22, y + 10 + i * 13.5));
            if (task.completed && task.completedAt) { setFont(8, 'normal', MUTED); doc.text(pdfText(formatTime(task.completedAt)), W - M, y + 10, { align: 'right' }); }
            y += lines.length * 13.5 + 2;
          });
          y += 4;
        });
      }
    });
  }

  if (opts.includeNotes && summary.notes.length) {
    heading(`Brain Dump notes (${summary.notes.length})`);
    summary.notes.forEach(n => {
      ensure(40);
      const when = summary.period === 'daily' ? formatTime(n.at) : `${formatShortDate(noteDay(n))}, ${formatTime(n.at)}`;
      para(when, 8, 'bold', MUTED);
      n.text.split(/\n/).forEach(line => { if (line.trim()) para(line, 10); else y += 6; });
      y += 8;
    });
  }

  // Page numbers
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    setFont(8, 'normal', MUTED);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 24, { align: 'right' });
    doc.text(pdfText(`${periodName} summary · ${summary.label}`), M, H - 24);
  }

  const r = summary.range;
  const name = summary.period === 'daily' ? `daily-${r.start}`
    : summary.period === 'weekly' ? `weekly-${r.start}_to_${r.end}`
    : `monthly-${r.start.slice(0, 7)}`;
  doc.save(`checklist-summary-${name}.pdf`);
}

function downloadPdf(period, key, opts, status) {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    status.textContent = 'PDF library failed to load (vendor/jspdf.umd.min.js).';
    return;
  }
  const summary = buildSummary(period, key);
  summary.pondRequested = !!opts.includePond;
  if (opts.includePond) {
    if (!window.ProgressPond || !window.Chart) { status.textContent = 'Progress Pond graph is unavailable (chart library failed to load).'; return; }
    try {
      summary.pond = window.ProgressPond.pdfReport(summary.range.start, summary.range.end);
    } catch (e) {
      console.error(e);
      status.textContent = 'Could not draw the Progress Pond graph.';
      return;
    }
  }
  if (opts.includeHops && window.ProgressPond && window.ProgressPond.hopsBetween) {
    const hops = window.ProgressPond.hopsBetween(summary.range.start, summary.range.end);
    if (hops.completed.length || hops.open.length) summary.hops = hops;
  }
  if (!summary.days.length && !(opts.includeNotes && summary.notes.length) && !summary.pond && !summary.hops) { status.textContent = 'Nothing recorded in this period.'; return; }
  try {
    generatePdf(summary, opts);
    status.textContent = 'PDF downloaded.';
  } catch (e) {
    console.error(e);
    status.textContent = 'Could not create the PDF.';
  }
}

function onDownloadPdf() {
  downloadPdf(selectedPeriod(), viewedDay, {
    includeTasks: $('#optTasks').checked,
    includeNotes: $('#optBrainDump').checked,
    includeHops: $('#optHops').checked,
    includePond: $('#optPond').checked
  }, $('#summaryStatus'));
}

// Evening Review "Export PDF": today's tasks, hops and brain dump notes (+ graph if chosen).
function onExportToday() {
  snapshotInto(dateKey());
  downloadPdf('daily', currentTaskDay(), { includeTasks: true, includeHops: true, includeNotes: true, includePond: $('#optPondEvening').checked }, $('#eveningStatus'));
}

/* ---------- Tabs ---------- */

let activeTab = 'today';

function switchTab(name) {
  activeTab = name;
  document.querySelectorAll('.tab').forEach(tab => {
    const on = tab.dataset.tab === name;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    $(`#panel-${tab.dataset.tab}`).hidden = !on;
  });
  if (name === 'history') renderHistory();
  if (name === 'today') renderPondAverages();
  if (name === 'pond' && window.ProgressPond) window.ProgressPond.refresh();
  if (name === 'settings' && typeof renderSettings === 'function') renderSettings();
}

/* ---------- Wiring ---------- */

function renderAll() {
  renderCategorySelect();
  renderToday();
  renderProgress();
  if (typeof renderStreaks === 'function') renderStreaks();
  renderEveningReview();
  renderPondAverages();
  renderPickList();
  renderBrainNotes();
  if (activeTab === 'history') renderHistory();
}

// Global form: the category list (your routines from Settings).
function renderCategorySelect() {
  const select = $('#globalCategory');
  const current = select.value;
  select.innerHTML = '';
  categories().forEach(c => select.append(h('option', { text: c, value: c })));
  if (categories().includes(current)) select.value = current;
}

// Global form: "Pick a suggested task" dropdown for the chosen category.
function renderPickList() {
  const category = $('#globalCategory').value;
  const pick = $('#globalSuggestion');
  const have = new Set(viewTasks().filter(t => t.category === category).map(t => t.text.toLowerCase()));
  const ideas = suggestionsFor(category).filter(sug => !have.has(sug.toLowerCase()));
  pick.innerHTML = '';
  pick.append(h('option', { value: '', text: ideas.length ? `Pick a suggested task (${ideas.length})` : 'All suggestions added' }));
  ideas.forEach(sug => pick.append(h('option', { value: sug, text: sug })));
  pick.disabled = !ideas.length;
}

function initEvents() {
  const select = $('#globalCategory');
  renderCategorySelect();
  select.addEventListener('change', renderPickList);
  $('#globalSuggestion').addEventListener('change', e => {
    if (e.target.value) addTask(select.value, e.target.value);
  });

  // Today tab day switcher: go back to a past day to edit it.
  $('#taskDayPrev').addEventListener('click', () => setTaskDay(addDays(currentTaskDay(), -1)));
  $('#taskDayNext').addEventListener('click', () => setTaskDay(addDays(currentTaskDay(), 1)));
  $('#taskDayToday').addEventListener('click', () => setTaskDay(null));
  $('#taskDayInput').addEventListener('change', e => { if (e.target.value) setTaskDay(e.target.value); });

  $('#globalAddTaskForm').addEventListener('submit', e => {
    e.preventDefault();
    const input = $('#globalTaskText');
    if (input.value.trim()) { addTask(select.value, input.value); input.value = ''; input.focus(); }
  });

  const tabs = [...document.querySelectorAll('.tab')];
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    tab.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      next.focus(); switchTab(next.dataset.tab);
    });
  });

  // Prev/Next: by recorded day in Day view, by calendar week/month otherwise.
  const stepHistory = (dir) => {
    const period = selectedPeriod();
    if (period === 'daily') {
      const days = historyDays();
      const target = dir < 0 ? days.filter(d => d < viewedDay).pop() : days.find(d => d > viewedDay);
      if (target) showDay(target);
    } else {
      showDay(shiftPeriod(period, viewedDay, dir));
    }
  };
  $('#histPrev').addEventListener('click', () => stepHistory(-1));
  $('#histNext').addEventListener('click', () => stepHistory(1));
  $('#histToday').addEventListener('click', () => showDay(dateKey()));
  $('#histDate').addEventListener('change', e => { if (e.target.value) showDay(e.target.value); });
  document.querySelectorAll('input[name="period"]').forEach(r => r.addEventListener('change', () => {
    state.settings.historyPeriod = selectedPeriod();
    saveData();
    renderHistory();
  }));
  const savedPeriod = document.querySelector(`input[name="period"][value="${state.settings.historyPeriod || 'daily'}"]`);
  if (savedPeriod) savedPeriod.checked = true;

  // PDF content choices are remembered.
  document.querySelectorAll('[data-pdf-option]').forEach(box => {
    const key = box.dataset.pdfOption;
    const saved = (state.settings.pdfOptions || {})[key];
    if (typeof saved === 'boolean') box.checked = saved;
    box.addEventListener('change', () => {
      state.settings.pdfOptions = Object.assign({}, state.settings.pdfOptions, { [key]: box.checked });
      saveData();
      renderSummaryRange();
    });
  });
  $('#downloadPdf').addEventListener('click', onDownloadPdf);

  // "Include Progress Pond graph" (History summary + Evening Review export share one remembered setting).
  const pondOpts = document.querySelectorAll('.opt-pond');
  pondOpts.forEach(box => {
    box.checked = !!state.settings.pdfIncludePond;
    box.addEventListener('change', () => {
      state.settings.pdfIncludePond = box.checked;
      pondOpts.forEach(other => { other.checked = box.checked; });
      saveData();
      renderSummaryRange();
    });
  });

  // Brain dump: the draft autosaves as you type; "Save note" files it below.
  const brain = $('#brainDumpInput');
  const brainStatus = $('#brainDumpStatus');
  brain.value = state.brainDump || '';
  brain.addEventListener('input', () => {
    brainStatus.textContent = 'Saving draft...';
    clearTimeout(brainDumpTimer);
    brainDumpTimer = setTimeout(() => { saveBrainDump(brain.value); brainStatus.textContent = 'Draft saved'; }, 600);
  });
  const saveNote = () => {
    clearTimeout(brainDumpTimer);
    saveBrainDump(brain.value);
    if (saveBrainNote()) { brain.value = ''; brainStatus.textContent = 'Note saved'; }
    else brainStatus.textContent = 'Write something first';
    brain.focus();
  };
  $('#saveBrainDumpBtn').addEventListener('click', saveNote);
  brain.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveNote(); }
  });
  $('#clearBrainDumpBtn').addEventListener('click', () => {
    if (brain.value.trim() && !confirm('Clear what you have written? (Saved notes are not affected.)')) return;
    clearTimeout(brainDumpTimer);
    brain.value = '';
    saveBrainDump('');
    brainStatus.textContent = '';
  });

  // Evening Review actions
  $('#exportEveningBtn').addEventListener('click', onExportToday);
  // "More" menu: the delete buttons are tucked away so they're harder to tap by accident.
  const moreMenu = $('#eveningMore');
  document.addEventListener('click', e => { if (moreMenu.open && !moreMenu.contains(e.target)) moreMenu.open = false; });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && moreMenu.open) { moreMenu.open = false; moreMenu.querySelector('summary').focus(); } });
  $('#resetDayBtn').addEventListener('click', () => {
    moreMenu.open = false;
    const n = state.tasks.filter(t => t.completed).length;
    if (n && confirm(`Delete the ${n} task${n === 1 ? '' : 's'} completed today? They will also be removed from History.`)) deleteCompletedToday();
  });
  $('#clearAllBtn').addEventListener('click', () => {
    moreMenu.open = false;
    if (state.tasks.length && confirm(`Delete all ${state.tasks.length} tasks? They will also be removed from History.`)) clearAllTasks();
  });

  const dark = $('#darkModeToggle');
  dark.checked = !!state.settings.darkMode;
  document.body.classList.toggle('dark-mode', dark.checked);
  dark.addEventListener('change', e => {
    state.settings.darkMode = e.target.checked;
    document.body.classList.toggle('dark-mode', e.target.checked);
    saveData();
    if (activeTab === 'history') renderHistory(); // redraw the history graph in the new colors
  });

  // Catch midnight even if the tab was asleep, and pick up changes from other tabs.
  setInterval(rolloverIfNeeded, 30 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) rolloverIfNeeded(); });
  window.addEventListener('storage', e => {
    if (e.key !== STORAGE_KEY) return;
    state = loadData();
    if (document.activeElement !== brain) brain.value = state.brainDump || '';
    renderAll();
  });
}

function init() {
  initEvents();
  const timeInput = $('#taskTimeInput');
  if (timeInput) {
    timeInput.addEventListener('input', () => { taskTimeManual = !!timeInput.value; if (!timeInput.value) syncTaskTime(); });
    $('#taskTimeNowBtn').addEventListener('click', resetTaskTime);
    syncTaskTime();
    setInterval(syncTaskTime, 15 * 1000);
  }
  document.addEventListener('pond:changed', () => {
    renderPondAverages();
    if (typeof renderStreaks === 'function') renderStreaks();
  });
  if (!rolloverIfNeeded()) { snapshotInto(dateKey()); saveData(); renderAll(); }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

window.DailyChecklistHub = {
  get state() { return state; },
  addTask, editTask, deleteTask, deleteFromHistory, toggleTaskCompletion, buildSummary, renderAll, categories
};
