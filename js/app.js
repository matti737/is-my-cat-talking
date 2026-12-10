import { NEEDS, NEXT, TARGET_PER_NEED, needName, nextName } from './labels.js';
import { allClips, deleteClip, getClip, newClipId, putClip } from './db.js';
import { Recorder } from './recorder.js';
import { encodeWav } from './wav.js';
import { exportBackup, importBackup } from './backup.js';

const BUFFER_SECONDS = 4;
const $ = (id) => document.getElementById(id);

// ---------- Small helpers ----------
let toastTimer = 0;
function toast(msg, ms = 2600) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

function fmtWhen(ms) {
  return new Date(ms).toLocaleString(undefined, {
    weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  });
}

function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children) if (c != null) e.append(c);
  return e;
}

// ---------- Tabs ----------
let currentTab = 'record';
function showTab(name) {
  currentTab = name;
  document.querySelectorAll('.tab').forEach((s) => { s.hidden = s.dataset.tab !== name; });
  document.querySelectorAll('.tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.goto === name));
  if (name === 'clips' || name === 'patterns') renderClips();
  window.scrollTo(0, 0);
}
document.querySelectorAll('.tabbar button').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.goto)));

// ---------- Playback (one clip at a time) ----------
const player = new Audio();
let playingId = null;
let playingUrl = null;
let playingButton = null;

function stopPlayback() {
  player.pause();
  if (playingUrl) URL.revokeObjectURL(playingUrl);
  if (playingButton) { playingButton.classList.remove('playing'); playingButton.textContent = '▶'; }
  playingId = playingUrl = playingButton = null;
}
player.addEventListener('ended', stopPlayback);

async function togglePlay(clipId, button) {
  if (playingId === clipId) { stopPlayback(); return; }
  stopPlayback();
  const clip = await getClip(clipId);
  if (!clip) return;
  playingId = clipId;
  playingUrl = URL.createObjectURL(clip.audio);
  playingButton = button;
  button.classList.add('playing');
  button.textContent = '■';
  player.src = playingUrl;
  player.play().catch(() => stopPlayback());
}

// ---------- Recording ----------
const recorder = new Recorder(BUFFER_SECONDS);
let buffered = 0;
let wakeLock = null;

recorder.onlevel = (peak, seconds) => {
  buffered = seconds;
  // Map peak (0..1) on a rough log scale to the ring size.
  const db = 20 * Math.log10(Math.max(peak, 1e-4));       // -80..0
  const x = Math.min(1, Math.max(0, (db + 60) / 60));
  $('level').style.transform = `scale(${0.78 + x * 0.22})`;
};

async function keepScreenOn(on) {
  try {
    if (on && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch { /* not critical */ }
}

function renderRecordButton() {
  const btn = $('btn-record');
  btn.classList.toggle('off', !recorder.on);
  btn.querySelector('.big-label').textContent = recorder.on ? `Save last ${BUFFER_SECONDS} s` : 'Turn on mic';
  $('btn-mic-off').hidden = !recorder.on;
  if (!recorder.on) $('level').style.transform = 'scale(.78)';
  $('record-hint').innerHTML = recorder.on
    ? 'Listening. Tap the button right <em>after</em> she meows. The screen stays on while the mic is on.'
    : `Turn on the mic, then tap the big button right <em>after</em> she meows. It keeps the last ${BUFFER_SECONDS} seconds.`;
}

async function micOn() {
  $('record-status').textContent = 'Starting mic…';
  try {
    await recorder.start();
    $('record-status').textContent = '';
    keepScreenOn(true);
  } catch (err) {
    console.error(err);
    $('record-status').textContent = err && err.name === 'NotAllowedError'
      ? 'Microphone permission was refused. Allow it in the browser settings for this site.'
      : `Could not start the mic: ${err && err.message ? err.message : err}`;
  }
  renderRecordButton();
}

async function micOff() {
  await recorder.stop();
  buffered = 0;
  keepScreenOn(false);
  renderRecordButton();
}

let saving = false;
async function saveClip() {
  if (saving) return;
  if (buffered < 0.5) { $('record-status').textContent = 'Just a moment, the mic only just started.'; return; }
  saving = true;
  const btn = $('btn-record');
  btn.classList.add('flash');
  try {
    const { samples, sampleRate } = await recorder.snapshot();
    const clip = {
      id: newClipId(),
      createdAt: Date.now(),
      sampleRate,
      durationMs: Math.round((samples.length / sampleRate) * 1000),
      audio: encodeWav(samples, sampleRate),
      need: null,
      greeting: false,
      next: null,
      labeledAt: null,
    };
    await putClip(clip);
    askPersistentStorage();
    $('record-status').textContent = 'Saved. What did she want?';
    renderToday();
    openSheet(clip, true);
  } catch (err) {
    console.error(err);
    $('record-status').textContent = `Could not save: ${err && err.message ? err.message : err}`;
  } finally {
    setTimeout(() => btn.classList.remove('flash'), 250);
    saving = false;
  }
}

$('btn-record').addEventListener('click', () => (recorder.on ? saveClip() : micOn()));
$('btn-mic-off').addEventListener('click', micOff);

// A web app can't listen in the background: turn the mic off when the app is hidden.
document.addEventListener('visibilitychange', () => {
  if (document.hidden && recorder.on) {
    micOff();
    $('record-status').textContent = 'Mic turned off while the app was in the background.';
  }
});

async function renderToday() {
  const clips = await allClips();
  const start = new Date(); start.setHours(0, 0, 0, 0);
  const today = clips.filter((c) => c.createdAt >= start.getTime()).length;
  $('today-count').textContent = clips.length
    ? `${today} clip${today === 1 ? '' : 's'} today · ${clips.length} in total`
    : '';
}

// ---------- Label sheet ----------
const sheet = $('sheet');
let sheetState = null; // { clip, need, greeting, next, isNew }

function buildSheetButtons() {
  const needs = $('need-buttons');
  for (const n of NEEDS) {
    needs.append(el('button', {
      type: 'button', class: 'need', role: 'radio', 'aria-checked': 'false', 'data-id': n.id,
      onclick: () => { sheetState.need = n.id; renderSheet(); },
    }, el('span', { class: 'emoji', 'aria-hidden': 'true' }, n.emoji), n.name));
  }
  const next = $('next-buttons');
  for (const n of NEXT) {
    next.append(el('button', {
      type: 'button', class: 'chip', role: 'radio', 'aria-checked': 'false', 'data-id': n.id,
      onclick: () => { sheetState.next = sheetState.next === n.id ? null : n.id; renderSheet(); },
    }, n.name));
  }
}

function renderSheet() {
  const s = sheetState;
  $('need-buttons').querySelectorAll('.need').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.id === s.need)));
  $('next-buttons').querySelectorAll('.chip').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.id === s.next)));
  $('greeting').checked = s.greeting;
  $('sheet-save').disabled = !s.need;
}

function openSheet(clip, isNew) {
  stopPlayback();
  sheetState = { clip, need: clip.need, greeting: !!clip.greeting, next: clip.next, isNew };
  $('sheet-title').textContent = isNew ? 'What did she want?' : 'Edit label';
  $('sheet-when').textContent = `${fmtWhen(clip.createdAt)} · ${(clip.durationMs / 1000).toFixed(1)} s`;
  $('sheet-later').textContent = isNew ? 'Later' : 'Cancel';
  renderSheet();
  sheet.showModal();
}

function closeSheet() {
  stopPlayback();
  if (sheet.open) sheet.close();
  sheetState = null;
  renderClips();
}

$('greeting').addEventListener('change', (e) => { sheetState.greeting = e.target.checked; });
$('sheet-play').addEventListener('click', (e) => togglePlay(sheetState.clip.id, e.currentTarget));
$('sheet-later').addEventListener('click', () => {
  if (sheetState && sheetState.isNew) $('record-status').textContent = 'Saved without a label. Label it later in Clips.';
  closeSheet();
});
$('sheet-save').addEventListener('click', async () => {
  const s = sheetState;
  if (!s || !s.need) return;
  const clip = { ...s.clip, need: s.need, greeting: s.greeting, next: s.next, labeledAt: Date.now() };
  await putClip(clip);
  if (s.isNew) $('record-status').textContent = `Saved as ${needName(s.need)}.`;
  closeSheet();
});
$('sheet-delete').addEventListener('click', async () => {
  const s = sheetState;
  if (!s || !confirm('Delete this clip? This cannot be undone.')) return;
  await deleteClip(s.clip.id);
  if (s.isNew) $('record-status').textContent = 'Clip deleted.';
  closeSheet();
  renderToday();
});
sheet.addEventListener('cancel', () => { stopPlayback(); sheetState = null; renderClips(); });

// ---------- Clips tab ----------
let filter = 'all';

function progressRow(name, n) {
  const pct = Math.min(100, (n / TARGET_PER_NEED) * 100);
  return el('li', { class: n >= TARGET_PER_NEED ? 'done' : '' },
    el('span', {}, name),
    el('span', { class: 'bar' }, el('span', { style: `width:${pct}%` })),
    el('span', { class: 'count' }, `${n}/${TARGET_PER_NEED}`));
}

function matches(c) {
  if (filter === 'all') return true;
  if (filter === 'unlabelled') return !c.need;
  if (filter === 'greeting') return c.greeting;
  return c.need === filter;
}

async function renderClips() {
  const clips = await allClips();
  const counts = Object.fromEntries(NEEDS.map((n) => [n.id, 0]));
  let unlabelled = 0, greetings = 0;
  for (const c of clips) {
    if (!c.need) unlabelled++;
    else counts[c.need] = (counts[c.need] || 0) + 1;
    if (c.greeting) greetings++;
  }

  // Progress (Clips tab) and readiness (Patterns tab)
  const rows = NEEDS.map((n) => progressRow(n.name, counts[n.id]));
  $('progress').replaceChildren(...rows);
  $('readiness').replaceChildren(...NEEDS.map((n) => progressRow(n.name, counts[n.id])));

  // Filters
  const opts = [['all', `All ${clips.length}`]];
  if (unlabelled) opts.push(['unlabelled', `Unlabelled ${unlabelled}`]);
  for (const n of NEEDS) if (counts[n.id]) opts.push([n.id, `${n.name} ${counts[n.id]}`]);
  if (greetings) opts.push(['greeting', `Greeting ${greetings}`]);
  if (!opts.some(([id]) => id === filter)) filter = 'all';
  $('filters').replaceChildren(...opts.map(([id, label]) => el('button', {
    type: 'button', class: 'chip', 'aria-pressed': String(id === filter),
    onclick: () => { filter = id; renderClips(); },
  }, label)));
  $('filters').hidden = clips.length === 0;

  // List
  const shown = clips.filter(matches);
  $('clip-list').replaceChildren(...shown.map((c) => {
    const play = el('button', { type: 'button', class: 'round-button', 'aria-label': 'Play' }, playingId === c.id ? '■' : '▶');
    if (playingId === c.id) { play.classList.add('playing'); playingButton = play; }
    play.addEventListener('click', () => togglePlay(c.id, play));
    const tags = [];
    tags.push(c.need ? el('span', { class: 'tag tag-need' }, needName(c.need)) : el('span', { class: 'tag tag-none' }, 'No label yet'));
    if (c.greeting) tags.push(el('span', { class: 'tag' }, 'Greeting'));
    if (c.next) tags.push(el('span', { class: 'tag' }, `→ ${nextName(c.next)}`));
    return el('li', { class: 'clip' },
      play,
      el('div', { class: 'info' },
        el('div', { class: 'when' }, `${fmtWhen(c.createdAt)} · ${(c.durationMs / 1000).toFixed(1)} s`),
        el('div', { class: 'tags' }, ...tags)),
      el('button', { type: 'button', class: 'edit', onclick: () => openSheet(c, false) }, c.need ? 'Edit' : 'Label'));
  }));
  $('clips-empty').hidden = clips.length > 0;

  renderBackupStatus(clips.length);
}

// ---------- Backup ----------
function renderBackupStatus(total) {
  const last = Number(localStorage.getItem('lastBackupAt') || 0);
  const countThen = Number(localStorage.getItem('lastBackupCount') || 0);
  let text;
  if (!total) text = 'Nothing to back up yet.';
  else if (!last) text = `Never backed up. ${total} clip${total === 1 ? '' : 's'} only on this phone.`;
  else {
    const since = Math.max(0, total - countThen);
    text = `Last backup ${fmtWhen(last)}.` + (since ? ` About ${since} new clip${since === 1 ? '' : 's'} since.` : '');
  }
  $('backup-status').textContent = text;
  $('btn-export').disabled = !total;
  $('btn-share').disabled = !total;
}

function markBackedUp(count) {
  localStorage.setItem('lastBackupAt', String(Date.now()));
  localStorage.setItem('lastBackupCount', String(count));
}

$('btn-export').addEventListener('click', async () => {
  toast('Making backup…');
  try {
    const { blob, name, count } = await exportBackup();
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    markBackedUp(count);
    toast(`Backup saved to Downloads: ${name}`, 4000);
    renderClips();
  } catch (err) {
    console.error(err);
    toast(`Backup failed: ${err.message}`, 5000);
  }
});

const canShareFiles = !!(navigator.canShare && navigator.canShare({ files: [new File([''], 'x.zip', { type: 'application/zip' })] }));
$('btn-share').hidden = !canShareFiles;
$('btn-share').addEventListener('click', async () => {
  try {
    const { blob, name, count } = await exportBackup();
    await navigator.share({ files: [new File([blob], name, { type: 'application/zip' })], title: name });
    markBackedUp(count);
    renderClips();
  } catch (err) {
    if (err.name !== 'AbortError') toast(`Sharing failed: ${err.message}`, 5000);
  }
});

$('file-import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  toast('Importing…');
  try {
    const r = await importBackup(file);
    let msg = `Imported ${r.added} clip${r.added === 1 ? '' : 's'}.`;
    if (r.skipped) msg += ` ${r.skipped} already here.`;
    if (r.missing) msg += ` ${r.missing} missing sound.`;
    toast(msg, 5000);
    renderClips();
    renderToday();
  } catch (err) {
    console.error(err);
    toast(`Import failed: ${err.message}`, 6000);
  }
});

// ---------- Storage ----------
async function askPersistentStorage() {
  // Asks the browser not to clear the clips under storage pressure.
  if (navigator.storage && navigator.storage.persist) {
    try { if (!(await navigator.storage.persisted())) await navigator.storage.persist(); } catch { /* ignore */ }
  }
  renderStorage();
}

async function renderStorage() {
  if (!navigator.storage || !navigator.storage.estimate) return;
  try {
    const { usage = 0 } = await navigator.storage.estimate();
    const persisted = navigator.storage.persisted ? await navigator.storage.persisted() : false;
    $('storage-status').textContent = `Using ${(usage / 1048576).toFixed(1)} MB on this phone. `
      + (persisted ? 'Protected from automatic clean-up.' : 'Not yet protected from automatic clean-up, so keep backups.');
  } catch { /* ignore */ }
}

// ---------- Start ----------
buildSheetButtons();
renderRecordButton();
renderToday();
renderClips();
renderStorage();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((err) => console.warn('Service worker not registered', err));
}
