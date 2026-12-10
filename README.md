# Is My Cat Talking

**App:** https://matti737.github.io/is-my-cat-talking/ (open in Chrome on the phone, then "Add to home screen" / "Install app"). Code: https://github.com/matti737/is-my-cat-talking

A personal "meow translator" for one cat, on an Android phone. You record her meows and label the situation, and once there's enough data the app trains a small sound model on the phone to find out whether her meows differ by need. If they do, it guesses live what a new meow is about.

## Version 1 scope

Does:
- Installable home-screen web app (PWA): own icon, full screen, works offline, everything stays on the phone.
- Record: one big button that saves the last ~4 seconds (rolling buffer), so you can tap after she meows.
- Label sheet after each clip: need (food, more food, outside, pets, attention, unknown), a "you just came home" greeting flag, and an optional "what happened next" (got pets / got food / door opened / nothing).
- Clips: playback, relabel, delete, progress per label towards 20 clips.
- Backup export/import of all clips.
- Patterns: train on the phone and show which labels it can tell apart and which it confuses.
- Listen mode: live guess with confidence while the app is open; confirm or correct.

Doesn't:
- Listen while the app is closed or the screen is off.
- More than one cat, cloud sync, sharing.
- Health or behaviour advice (a sudden change in meowing is a vet question).
- Native APK / Play Store.

## Approach

- Plain HTML/JS PWA: web manifest, service worker for offline, IndexedDB for clips and labels.
- Recording with the browser microphone (getUserMedia + MediaRecorder / Web Audio rolling buffer).
- Learning with TensorFlow.js speech-commands transfer learning (the engine behind Teachable Machine audio), trained on the phone from her labelled clips plus background-noise samples.
- Phase 1 is only collecting data (steps 1-5). Phase 2 (steps 6-8) gets built while clips pile up.

## Build list

- [x] 1. App shell: manifest, icon, offline service worker, tabs Record / Clips / Patterns
- [x] 2. Record: mic permission, rolling buffer of the last ~4 s, save clip to IndexedDB with timestamp
- [x] 3. Label sheet: need label, greeting flag, optional what-happened-next
- [x] 4. Clips tab: list, playback, relabel, delete, progress per label towards 20
- [x] 5. Backup export/import file
- [ ] 5b. Put the app on an https address and install it on the phone; check the mic and a real meow there (published on GitHub Pages 2026-12-10; phone install still to do)
- [ ] 6. Background-noise capture (20-30 s of a quiet room) for training
- [ ] 7. Patterns tab: train on the phone, per-label accuracy on held-out clips, which labels get confused
- [ ] 8. Listen mode: live guess with confidence, confirm/correct feeding back into the clips
- [ ] 9. After 2-3 weeks of collecting: decide which labels to keep or merge

## Open questions

- Time-of-day view (meows per hour) in the Clips tab: nice to have, not required.
- How the app is served to the phone so it installs as a PWA (needs https). Recommendation from step 1: GitHub Pages. A claude.ai artifact runs inside claude.ai's page, which doesn't give it its own home-screen install or a dependable microphone, so it doesn't fit. On a free GitHub account Pages needs a public repository: the code is public, the clips never leave the phone.

## Working on it

- Test on this PC: `powershell -ExecutionPolicy Bypass -File tools\serve.ps1`, then open http://localhost:8642/ (localhost counts as secure, so the mic works).
- After changing any app file, bump `VERSION` in `sw.js`, otherwise installed phones keep the cached old version. Publishing = commit and push to `main`; GitHub Pages rebuilds in about a minute.
- Icons: `tools\make-icons.ps1` redraws the PNGs from the same design as `icons\icon.svg`.
- Backup file: a plain zip with `clips.json` (labels) and `clips/<id>.wav` (16-bit mono WAV at the phone's mic rate, about 350 KB per 4 s clip).

From the Idea Wall note iyb0xx5915pdirhgfk2r
