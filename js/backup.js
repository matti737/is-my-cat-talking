// Backup file: a zip with clips.json (labels) and clips/<id>.wav (sound).
import { allClips, hasClip, putClip } from './db.js';
import { makeZip, readZip } from './zip.js';

const FORMAT = 'is-my-cat-talking-backup';

export async function exportBackup() {
  const clips = await allClips();
  const meta = clips.map((c) => ({
    id: c.id,
    file: `clips/${c.id}.wav`,
    createdAt: new Date(c.createdAt).toISOString(),
    sampleRate: c.sampleRate,
    durationMs: c.durationMs,
    need: c.need,
    greeting: !!c.greeting,
    next: c.next,
    labeledAt: c.labeledAt ? new Date(c.labeledAt).toISOString() : null,
  }));
  const index = { format: FORMAT, version: 1, exportedAt: new Date().toISOString(), clips: meta };
  const files = [{ name: 'clips.json', data: JSON.stringify(index, null, 2) }];
  for (const c of clips) files.push({ name: `clips/${c.id}.wav`, data: c.audio, date: new Date(c.createdAt) });
  const blob = await makeZip(files);
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return { blob, name: `cat-talk-backup-${stamp}.zip`, count: clips.length };
}

/** Adds clips from a backup. Clips already on the phone (same id) are left as they are. */
export async function importBackup(file) {
  const entries = await readZip(file);
  const indexBlob = entries.get('clips.json');
  if (!indexBlob) throw new Error('No clips.json in this file. Is it a Cat Talk backup?');
  const index = JSON.parse(await indexBlob.text());
  if (index.format !== FORMAT) throw new Error('This is not a Cat Talk backup file.');

  let added = 0, skipped = 0, missing = 0;
  for (const m of index.clips) {
    if (await hasClip(m.id)) { skipped++; continue; }
    const wav = entries.get(m.file);
    if (!wav) { missing++; continue; }
    await putClip({
      id: m.id,
      createdAt: Date.parse(m.createdAt),
      sampleRate: m.sampleRate,
      durationMs: m.durationMs,
      audio: new Blob([wav], { type: 'audio/wav' }),
      need: m.need || null,
      greeting: !!m.greeting,
      next: m.next || null,
      labeledAt: m.labeledAt ? Date.parse(m.labeledAt) : null,
    });
    added++;
  }
  return { added, skipped, missing };
}
