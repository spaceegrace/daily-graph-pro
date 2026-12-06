/* =========================================================
   Cloud sync with your own Google Drive
   - Signs in with Google (Google Identity Services token client)
     and asks only for the "drive.appdata" scope: a hidden app folder
     in your Drive that this app can see and nothing else can.
   - Saves one file there (frog-hub-data.json) holding the checklist,
     history, Brain Dump and Progress Pond data.
   - Syncs when the app opens, a few seconds after a change, when you
     come back to the app, and every 5 minutes while it's open.
   - Merges with the copy from your other devices (see merge3), so
     entries made on two devices both survive and deletions stick.
   - Optional passphrase: the file is encrypted (AES-GCM) before upload.
   Loaded after app.js and extras.js, before pond.js.
   ========================================================= */

const CLOUD_FILE = 'frog-hub-data.json';
const CLOUD_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SYNC_KEYS = ['dailyChecklistData', 'ProgressPond_V25'];
const CLOUD_LOCAL = 'cloudSync';          // this device's sync settings (never uploaded)
const CLOUD_BASE = 'cloudSync_base';      // the data as of the last sync (for merging)
const DRIVE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

/* ---------- This device's sync settings ---------- */

function cloudLocal() {
  try { return JSON.parse(localStorage.getItem(CLOUD_LOCAL)) || {}; } catch (e) { return {}; }
}
function setCloudLocal(patch) {
  const next = Object.assign(cloudLocal(), patch);
  Object.keys(next).forEach(k => { if (next[k] === undefined) delete next[k]; });
  localStorage.setItem(CLOUD_LOCAL, JSON.stringify(next));
  return next;
}
function cloudClientId() {
  const fromConfig = window.CLOUD_CONFIG && window.CLOUD_CONFIG.googleClientId;
  return (fromConfig || cloudLocal().clientId || '').trim();
}
function tokenValid() {
  const c = cloudLocal();
  return !!(c.token && c.tokenExpires && Date.now() < c.tokenExpires - 60 * 1000);
}

/* ---------- Three-way merge ----------
   base   = the data as of the last sync on this device
   local  = this device now
   remote = the copy in Drive now
   Whatever changed on one side wins; when both changed the same thing,
   lists of items with ids and plain objects are merged item by item,
   and anything else keeps this device's version. */

const sameJSON = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const isPlainObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const isIdList = (x) => Array.isArray(x) && x.every(i => isPlainObject(i) && i.id != null);

function merge3(base, local, remote) {
  if (sameJSON(local, remote)) return local;
  if (sameJSON(local, base)) return remote;
  if (sameJSON(remote, base)) return local;
  if (local === undefined) return remote;   // deleted here but changed there: keep the change
  if (remote === undefined) return local;

  if (isIdList(local) && isIdList(remote)) {
    const index = (list) => new Map((isIdList(list) ? list : []).map(i => [String(i.id), i]));
    const b = index(base), l = index(local), r = index(remote);
    const ids = [...l.keys(), ...[...r.keys()].filter(id => !l.has(id))];
    const out = [];
    ids.forEach(id => {
      const merged = merge3(b.get(id), l.get(id), r.get(id));
      if (merged !== undefined) out.push(merged);
    });
    return out;
  }

  if (isPlainObject(local) && isPlainObject(remote)) {
    const b = isPlainObject(base) ? base : {};
    const out = {};
    new Set([...Object.keys(local), ...Object.keys(remote)]).forEach(k => {
      const merged = merge3(b[k], local[k], remote[k]);
      if (merged !== undefined) out[k] = merged;
    });
    return out;
  }

  return local;
}

// For one item: missing on one side and unchanged on the other means it was deleted.
// (merge3 returns undefined in that case, via the sameJSON(local, base) rule.)

/* ---------- Reading and writing this device's data ---------- */

function readLocalData() {
  const out = {};
  SYNC_KEYS.forEach(k => {
    const raw = localStorage.getItem(k);
    if (raw == null) return;
    try { out[k] = JSON.parse(raw); } catch (e) { /* skip unreadable */ }
  });
  return out;
}

function readBase() {
  try { return JSON.parse(localStorage.getItem(CLOUD_BASE)); } catch (e) { return null; }
}

function writeLocalData(data) {
  SYNC_KEYS.forEach(k => { if (data[k] !== undefined) localStorage.setItem(k, JSON.stringify(data[k])); });
  // Reload both halves of the app from storage.
  state = loadData();
  const brain = $('#brainDumpInput');
  if (brain && document.activeElement !== brain) brain.value = state.brainDump || '';
  if (window.ProgressPond && window.ProgressPond.reload) window.ProgressPond.reload();
  renderAll();
  if (activeTab === 'settings' && typeof renderSettings === 'function') renderSettings();
}

/* ---------- Optional passphrase encryption (Web Crypto) ---------- */

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

async function deriveKey(passphrase, salt) {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' },
    material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function encryptData(data, passphrase) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(data)));
  return { salt: b64(salt), iv: b64(iv), cipher: b64(cipher) };
}

async function decryptData(payload, passphrase) {
  const key = await deriveKey(passphrase, unb64(payload.salt));
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(payload.iv) }, key, unb64(payload.cipher));
  return JSON.parse(new TextDecoder().decode(plain));
}

/* ---------- Google sign-in ---------- */

let gisLoading = null;
function loadGis() {
  if (window.google && window.google.accounts && window.google.accounts.oauth2) return Promise.resolve();
  if (gisLoading) return gisLoading;
  gisLoading = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisLoading = null; reject(new Error('Could not reach Google. Check your connection.')); };
    document.head.append(s);
  });
  return gisLoading;
}

// Opens Google's sign-in popup (must be called from a tap or click).
async function connectGoogle() {
  const clientId = cloudClientId();
  if (!clientId) throw new Error('Add your Google client ID first.');
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: CLOUD_SCOPE,
      callback: (resp) => {
        if (!resp || resp.error || !resp.access_token) { reject(new Error(resp && resp.error_description || resp && resp.error || 'Sign-in was cancelled.')); return; }
        if (window.google.accounts.oauth2.hasGrantedAllScopes && !window.google.accounts.oauth2.hasGrantedAllScopes(resp, CLOUD_SCOPE)) {
          reject(new Error('Please allow access to the app\'s Drive folder to sync.'));
          return;
        }
        setCloudLocal({ enabled: true, token: resp.access_token, tokenExpires: Date.now() + (Number(resp.expires_in) || 3600) * 1000 });
        resolve();
      },
      error_callback: (err) => reject(new Error(err && err.type === 'popup_closed' ? 'Sign-in was cancelled.' : 'Google sign-in did not open (allow pop-ups for this site).'))
    });
    // Ask for consent the first time; afterwards Google can skip the screen.
    client.requestAccessToken({ prompt: cloudLocal().everConnected ? '' : 'consent' });
  });
}

/* ---------- Drive API ---------- */

async function driveFetch(url, opts = {}) {
  const res = await fetch(url, Object.assign({}, opts, {
    headers: Object.assign({ Authorization: `Bearer ${cloudLocal().token}` }, opts.headers || {})
  }));
  if (res.status === 401) {
    setCloudLocal({ token: undefined, tokenExpires: undefined });
    const e = new Error('Your Google sign-in expired. Tap Sync to reconnect.');
    e.needsAuth = true;
    throw e;
  }
  if (!res.ok) throw new Error(`Google Drive error ${res.status}`);
  return res;
}

async function findCloudFile() {
  const q = encodeURIComponent(`name='${CLOUD_FILE}' and trashed=false`);
  const res = await driveFetch(`${DRIVE}/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc`);
  const files = (await res.json()).files || [];
  return files[0] || null;
}

async function downloadCloudFile(id) {
  const res = await driveFetch(`${DRIVE}/files/${id}?alt=media`);
  return res.json();
}

async function uploadCloudFile(id, payload) {
  const body = JSON.stringify(payload);
  if (id) {
    await driveFetch(`${DRIVE_UPLOAD}/files/${id}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    return id;
  }
  const boundary = 'frog' + Math.random().toString(36).slice(2);
  const multipart =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name: CLOUD_FILE, parents: ['appDataFolder'], mimeType: 'application/json' }) +
    `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  const res = await driveFetch(`${DRIVE_UPLOAD}/files?uploadType=multipart&fields=id`, {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart
  });
  return (await res.json()).id;
}

async function fetchAccount() {
  try {
    const res = await driveFetch(`${DRIVE}/about?fields=user(emailAddress,displayName)`);
    const u = (await res.json()).user || {};
    setCloudLocal({ account: u.emailAddress || u.displayName || '' });
  } catch (e) { /* the account name is only for display */ }
}

/* ---------- Sync ---------- */

let syncing = null;
let syncAgain = false;
let applyingSync = false;
let syncTimer = null;

function setSyncStatus(text, kind) {
  setCloudLocal({ lastStatus: text, lastStatusKind: kind || '' });
  renderCloudStatus();
}

// interactive: true when started by a tap (may open Google's sign-in popup).
async function syncNow(interactive) {
  if (!cloudLocal().enabled) return;
  if (syncing) { syncAgain = true; return syncing; }
  syncing = (async () => {
    try {
      if (!tokenValid()) {
        if (!interactive) { setSyncStatus('Tap Sync to reconnect to Google Drive', 'warn'); return; }
        await connectGoogle();
        setCloudLocal({ everConnected: true });
        if (!cloudLocal().account) await fetchAccount();
      }
      setSyncStatus('Syncing...', 'busy');
      const c = cloudLocal();
      const file = await findCloudFile();
      const localAtStart = readLocalData();
      let remote = null;
      let remoteEncrypted = false;
      if (file) {
        const payload = await downloadCloudFile(file.id);
        if (!payload || payload.app !== 'daily-graph-pro') throw new Error('The file in Drive isn\'t from this app.');
        remoteEncrypted = !!payload.encrypted;
        if (payload.encrypted) {
          const pass = c.passphrase || c.decryptWith;
          if (!pass) { setSyncStatus('Your Drive copy is locked. Enter your passphrase below.', 'warn'); setCloudLocal({ needsPassphrase: true }); return; }
          try { remote = await decryptData(payload, pass); }
          catch (e) {
            // Forget the wrong one so the passphrase box shows again.
            setCloudLocal({ needsPassphrase: true, passphrase: undefined, decryptWith: undefined });
            setSyncStatus('That passphrase doesn\'t unlock your Drive copy. Try again below.', 'warn');
            return;
          }
        } else remote = payload.data || {};
      }
      setCloudLocal({ needsPassphrase: undefined });

      let base = readBase();
      // First sync on a device that already has data, while Drive has data too.
      if (!base && remote && interactive && hasAnyData(localAtStart) && !confirm(
        'Your Google Drive already has app data.\n\nOK: combine it with what\'s on this device.\nCancel: replace this device\'s data with the Drive copy.')) {
        base = localAtStart; // treats this device as unchanged, so the Drive copy wins
      }
      base = base || {};
      let merged = remote ? merge3(base, localAtStart, remote) : localAtStart;
      // Keep anything changed on this device while we were talking to Drive.
      const localNow = readLocalData();
      if (!sameJSON(localNow, localAtStart)) merged = merge3(localAtStart, localNow, merged);

      if (!sameJSON(merged, localNow)) {
        applyingSync = true;
        try { writeLocalData(merged); } finally { applyingSync = false; }
      }
      if (!remote || !sameJSON(merged, remote) || !!c.passphrase !== remoteEncrypted) {
        const payload = { app: 'daily-graph-pro', syncVersion: 1, savedAt: new Date().toISOString(), device: deviceName() };
        if (c.passphrase) Object.assign(payload, { encrypted: true }, await encryptData(merged, c.passphrase));
        else payload.data = merged;
        await uploadCloudFile(file && file.id, payload);
      }
      localStorage.setItem(CLOUD_BASE, JSON.stringify(merged));
      setCloudLocal({ lastSync: new Date().toISOString(), dirty: undefined, decryptWith: undefined });
      setSyncStatus('Synced', 'ok');
    } catch (e) {
      console.warn('Cloud sync:', e);
      setSyncStatus(e.message || 'Sync failed. It will try again.', 'warn');
    } finally {
      syncing = null;
      renderCloudStatus();
      if (syncAgain) { syncAgain = false; scheduleSync(1000); }
    }
  })();
  return syncing;
}

function hasAnyData(d) {
  const hub = d.dailyChecklistData || {};
  const pond = d.ProgressPond_V25 || {};
  const historyHasTasks = Object.values(hub.history || {}).some(d => d && (d.tasks || []).length);
  return (hub.tasks || []).length > 0 || historyHasTasks || (hub.brainNotes || []).length > 0 ||
    Object.keys(pond).some(k => Array.isArray(pond[k]) && pond[k].length);
}

function deviceName() {
  const ua = navigator.userAgent;
  return /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'Browser';
}

function scheduleSync(delay = 4000) {
  if (!cloudLocal().enabled || !tokenValid()) { renderCloudStatus(); return; }
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => syncNow(false), delay);
}

function onLocalChange() {
  if (applyingSync || !cloudLocal().enabled) return;
  setCloudLocal({ dirty: true });
  scheduleSync();
  renderCloudStatus();
}

/* ---------- Settings card + header pill ---------- */

function timeAgo(iso) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  return new Date(iso).toLocaleDateString();
}

function renderCloudStatus() {
  const c = cloudLocal();
  const pill = $('#cloudPill');
  if (pill) {
    pill.hidden = !c.enabled;
    const needsTap = c.enabled && !tokenValid();
    pill.classList.toggle('warn', needsTap || c.lastStatusKind === 'warn');
    pill.textContent = !c.enabled ? '' : needsTap ? '☁️ Tap to sync'
      : syncing ? '☁️ Syncing...' : c.lastStatusKind === 'warn' ? '☁️ Sync issue' : '☁️ Synced';
    pill.title = c.lastSync ? `Last synced ${timeAgo(c.lastSync)}` : 'Not synced yet';
  }
  const card = $('#cloudCard');
  if (!card) return;
  const hasId = !!cloudClientId();
  $('#cloudSetup').hidden = !!(window.CLOUD_CONFIG && window.CLOUD_CONFIG.googleClientId);
  $('#cloudClientId').value = cloudLocal().clientId || '';
  $('#cloudSignIn').hidden = !!c.enabled;
  $('#cloudSignIn').disabled = !hasId;
  $('#cloudConnected').hidden = !c.enabled;
  $('#cloudAccount').textContent = c.account ? `Connected to ${c.account}` : 'Connected to Google Drive';
  $('#cloudLast').textContent = c.lastSync ? `Last synced ${timeAgo(c.lastSync)}` : 'Not synced yet';
  const status = $('#cloudStatus');
  status.textContent = c.lastStatus && c.lastStatus !== 'Synced' ? c.lastStatus : '';
  status.className = `muted small cloud-status ${c.lastStatusKind || ''}`;
  $('#cloudPassOn').hidden = !!c.passphrase;
  $('#cloudPassSet').hidden = !c.passphrase;
  $('#cloudPassHint').textContent = c.needsPassphrase
    ? 'Your Drive copy is locked with a passphrase. Enter the same one you used on your other device.'
    : 'Optional: lock your Drive copy with a passphrase. Use the same one on every device. If you forget it, the Drive copy can\'t be opened (your data on each device is still fine).';
}

function initCloud() {
  const c = cloudLocal();
  $('#cloudPill').addEventListener('click', () => { syncNow(true); renderCloudStatus(); });
  $('#cloudClientIdForm').addEventListener('submit', e => {
    e.preventDefault();
    const id = $('#cloudClientId').value.trim();
    if (id && !/\.apps\.googleusercontent\.com$/.test(id)) { $('#cloudStatus').textContent = 'That doesn\'t look like a client ID (it ends in .apps.googleusercontent.com).'; return; }
    setCloudLocal({ clientId: id || undefined });
    renderCloudStatus();
    toast(id ? 'Client ID saved 🐸' : 'Client ID removed');
  });
  $('#cloudSignIn').addEventListener('click', async () => {
    try {
      await connectGoogle();
      setCloudLocal({ everConnected: true, lastSync: undefined });
      await fetchAccount();
      await syncNow(true);
      toast('Cloud sync is on ☁️🐸');
    } catch (e) {
      setCloudLocal({ enabled: undefined });
      setSyncStatus(e.message, 'warn');
    }
  });
  $('#cloudSyncNow').addEventListener('click', () => syncNow(true));
  $('#cloudSignOut').addEventListener('click', () => {
    if (!confirm('Turn off cloud sync on this device? Your data stays on this device and in your Google Drive.')) return;
    const token = cloudLocal().token;
    if (token && window.google && window.google.accounts && window.google.accounts.oauth2) {
      try { window.google.accounts.oauth2.revoke(token, () => {}); } catch (e) { /* already signed out */ }
    }
    localStorage.removeItem(CLOUD_BASE);
    setCloudLocal({ enabled: undefined, token: undefined, tokenExpires: undefined, account: undefined, lastSync: undefined, lastStatus: undefined, lastStatusKind: undefined, dirty: undefined, everConnected: undefined });
    renderCloudStatus();
  });
  $('#cloudPassForm').addEventListener('submit', e => {
    e.preventDefault();
    const p1 = $('#cloudPass1').value, p2 = $('#cloudPass2').value;
    if (p1.length < 8) { $('#cloudStatus').textContent = 'Use at least 8 characters.'; return; }
    if (p1 !== p2) { $('#cloudStatus').textContent = 'The two passphrases don\'t match.'; return; }
    setCloudLocal({ passphrase: p1 });
    $('#cloudPass1').value = ''; $('#cloudPass2').value = '';
    renderCloudStatus();
    toast('Passphrase set 🔒');
    const pass = $('.cloud-pass');
    if (pass) pass.open = true;
    if (cloudLocal().enabled) syncNow(true);
  });
  $('#cloudPassRemove').addEventListener('click', () => {
    if (!confirm('Remove the passphrase? Your Drive copy will be saved without encryption from now on.')) return;
    // Keep the old one for this device's next download, so the Drive copy can be unlocked and re-saved.
    setCloudLocal({ decryptWith: cloudLocal().passphrase, passphrase: undefined });
    renderCloudStatus();
    if (cloudLocal().enabled) syncNow(true);
  });

  // Changes on this device: hub saves and Progress Pond saves.
  document.addEventListener('hub:saved', onLocalChange);
  document.addEventListener('pond:saved', onLocalChange);
  // Coming back to the app: pick up changes from other devices; leaving: push ours.
  document.addEventListener('visibilitychange', () => {
    if (!cloudLocal().enabled || !tokenValid()) { renderCloudStatus(); return; }
    if (document.hidden) { if (cloudLocal().dirty) syncNow(false); }
    else scheduleSync(500);
  });
  setInterval(() => { if (!document.hidden) scheduleSync(0); }, 5 * 60 * 1000);
  setInterval(renderCloudStatus, 60 * 1000);

  renderCloudStatus();
  if (c.enabled && tokenValid()) scheduleSync(800);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initCloud); else initCloud();
