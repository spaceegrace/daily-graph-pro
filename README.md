# 🐸 Daily Checklist Hub + Progress Pond

A cozy, frog-themed daily app that runs entirely in the browser. It combines two projects:

* **Daily Checklist Hub** (`daily-checklist-hub-4`): the base app, with its tabs, pink theme, history and PDF summaries
* **Progress Pond** (`daily-checklist-hub-2`): the wellness and diabetes tracker, now its own **Progress Pond** tab

Open `index.html`. There is no build step.

---

## 🌸 Motivational quotes

A frog quote shows at the top of the app, and a different one appears each time you open it (never the same one twice in a row). Tap × to hide it for that visit.

## Tabs

### 🌱 Today
A recurring checklist grouped by category (Morning Routine, Top 3 Priorities, Focus Blocks, Homework/Tasks, Environment Reset, Evening Review).
A category only appears once it has a task. Add tasks from the top bar: pick a category, then choose from **Pick a suggested task** or type your own (or use a category's own add box).
Tick tasks off, double-click to edit, and watch the frog hop along the progress bar.
Evening Review can export today's PDF, delete completed tasks, or clear the list.

**🐸 Today's Pond Averages** (below the task list) brings today's Progress Pond data into Today, as collapsible sections with cute emojis:
🩸 average glucose (high, low, time in range, stability) · 😊 average mood (plus stress and energy) · 🌿 hops still to go and done · 💧 hydration out of 8 glasses · 😴 sleep · 🏃 movement · 🥣 carbs & insulin · 🩺 symptoms (when logged).
Which sections are open is remembered.

### 🪷 Progress Pond
* **Pond Trends graph** (Chart.js): glucose, carbs, insulin, water, mood, stress, energy, sleep hours and quality, and exercise. Axes only appear for data you've logged.
* Average, high, low and stability score, plus **Gentle Pattern Insights**
* **Log Time**: set the time before logging past entries
* Mood emojis, stats tracker, sleep, stress and energy, symptoms, exercise, 8-glass hydration
* **Daily Hops**: quick goals with priorities (high-priority ones listed first) and a progress bar
* **Achievements**: completed goals, tracker history and symptoms, with Export Excel, Clear Day and Reset All

### 🌸 History
View your history by **Day**, **Week** (Mon–Sun) or **Month**, using the switch at the top of the tab. Prev/Next move by recorded day, week or month, and the date picker jumps anywhere.

* **Day:** that day's checklist summary, the Progress Pond graph and summary, hops completed, and Brain Dump notes
* **Week / Month:** days tracked, tasks done, average completion and perfect days; a day-by-day list (tap a day to open it); completion by category; most consistent and most-missed tasks; the Progress Pond graph and summary for the whole period; hops completed; and Brain Dump notes

**📊 Averages (Day, Week and Month):** collapsible emoji sections like Today's Pond Averages, each compared with the previous day, week or month (↑/↓):
✅ tasks (completion, tasks per day, perfect days, best day) · 🩸 glucose · 😊 mood, stress and energy · 🌿 hops · 💧 hydration (glasses per day, days reaching 8) · 😴 sleep · 🏃 movement · 🥣 carbs & insulin per day · 🩺 symptoms.
Week and Month views add **🔗 Mood vs. tasks**: your average task completion on days grouped by sleep, stress, mood, energy, glucose, water and movement, with a tip about what helps most.

**Summary PDF:** downloads a report for the day, week or month you're viewing. Choose what goes in it (your choices are remembered):

* **Tasks:** the checklist for each day
* **Hops:** Progress Pond hops completed in the period, plus any still open if the period includes today
* **Brain Dump notes**
* **Progress Pond graph:** the trend graph and a summary of glucose, carbs, insulin, water, sleep, moods, stress, energy, exercise and symptoms
* **Activity log**

Evening Review's **Export PDF** saves today's tasks, hops, activity and Brain Dump notes; tick "with Progress Pond graph" to add the graph.

### 🍃 Brain Dump
A draft box that autosaves, plus a dated list of saved notes.

🌙 **Dark mode** applies everywhere, including the graph.

---

## 💾 Data

Everything stays in your browser's `localStorage`. Nothing is sent anywhere.

| Key | Holds |
| --- | --- |
| `dailyChecklistData` | checklist, history, brain dump, settings |
| `ProgressPond_V25` | Progress Pond logs and hops |
| `ProgressPond_lastQuote` | which quote was shown last |

These are the same keys the two original apps used. If this app is hosted on the same site as the old ones (for example the same `username.github.io` GitHub Pages domain), existing data shows up automatically.

## 📁 Files

* `index.html`, `styles.css`: page and theme
* `app.js`: Today, History, Brain Dump, tabs, dark mode, PDF export
* `pond.js`: the Progress Pond tab, quotes, graph and Excel export
* `vendor/`: libraries bundled locally so everything works offline: [jsPDF](https://github.com/parallax/jsPDF) 2.5.2, [Chart.js](https://www.chartjs.org/) 4.5.1, [ExcelJS](https://github.com/exceljs/exceljs) 4.4.0, [FileSaver.js](https://github.com/eligrey/FileSaver.js) 2.0.5 (all MIT; licenses included)
* `manifest.json`, `service-worker.js`, `frogicon.png`: installable PWA with offline support

## 📦 Running it

```bash
python3 -m http.server 8000   # then open http://localhost:8000
```

Opening `index.html` directly also works. The service worker only runs when served over HTTP(S).
To publish, enable **GitHub Pages** for the `main` branch.

---

> Health data should feel compassionate, not punishing. 🐸

MIT License. Created by Grace Amos 🐸✨
