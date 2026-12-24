# Semiconductor Photonics · Exam Trainer

Open `index.html` in any browser (double-click). It works offline: KaTeX is in `katex/`, the figures in `figs/`.

Modes
- **Exercises**: 38 types of numerical exercise with new numbers every time, checked by the app (tolerance of a few per cent, message for typical mistakes, hint, full solution). Second tab: the 115 solved exercises of the exercise book.
- **Drill**: 132 prompts (Say it / Derive it / Check / Connect / Exam) with spaced repetition by days: rate Again / Hard / Good / Easy; reviews come back after 1, 2, 4, 8, 16, 32 days.
- **Build**: 37 derivations and exam plans cut into steps; put them back in order.
- **Book**: the study book v2 and the exercise book, with links between sections, equations, figures and exercises.
- **Lab**: 10 interactive simulations, linked from the book and from the answers.
- **Exam**: 2 exercises in 1 h 30: a random pair, a past paper (2021-2026) or one of 6 mock exams; you grade yourself out of 30. A running exam survives a reload.
- Quiz (91), Cards (58), Lightning (61 true/false), Bank (58 official problems by date or by type), Review (your mistakes), Formulas (102, with the ones to learn by heart).

Quantum dots are not in the programme this year: the 3 official problems on them are listed but not solved.

Progress is saved in the browser (key `spt-trainer-v1`), separate from the Solid State app.
Sync between devices (footer, Sync): paste a GitHub token with only the `gist` scope; progress goes to a secret gist (`spt-progress.json`), different from the Solid State one.

Files: `book.js`, `data.js`, `drill.js` (content), `exer.js` (numerical exercises), `lab.js` (simulations), `app.js` (the app).
