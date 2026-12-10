# Background for Claude Code sessions

## What this is for
A personal app for one person and their one cat. The question it answers: does she meow differently depending on what she wants, and can a new meow be "translated" into that need? It is used on an Android phone only, at home, while the app is open.

## Decisions already made (Idea Wall thread)
- Home-screen web app (PWA) installed from Chrome on Android. No APK, no Play Store.
- One cat only.
- Phase 1 is data collection: record, label, review, back up. Live feedback (Listen mode) comes only if the data shows a pattern.
- Starting need labels: food, more food, outside, pets, attention, unknown. Keep "food" and "more food" separate on purpose; merge only if the model can't tell them apart.
- "Greeting" is a yes/no context flag ("you just came home"), not a need label.
- Optional "what happened next" tag per clip (got pets / got food / door opened / nothing), usable later to relabel.
- Show progress per label towards ~20 clips so the user knows which situations to catch.
- Everything stays on the phone (IndexedDB); a backup export/import file protects the clips.
- Training happens on the phone with TensorFlow.js speech-commands transfer learning plus background-noise samples.

## Constraints and things that are not possible
- A web app can't listen while closed or with the screen off on Android; don't try to work around it.
- There is no universal cat language; the model is personal to this cat. Expect 2-4 distinguishable needs at best and say so honestly in the UI.
- No health or behaviour advice.
- The page must be served over https to get the microphone and to install as a PWA.
- Keep it simple: plain HTML/JS/CSS unless a step clearly needs more.

## Working rule
When a step in README.md's build list is finished, tick its checkbox so progress stays visible on the Idea Wall.

Notes from the Idea Wall: the user leaves notes for this project on Idea Wall note iyb0xx5915pdirhgfk2r from their phone. When they ask to check the wall (or for notes or updates from the wall), use the wall-notes skill to bring the new ones into the project.
