# 🐸 Daily Graph Pro

A cozy, frog-themed daily dashboard that combines two earlier projects:

* **Progress Pond** (`daily-checklist-hub-2`): wellness and diabetes tracking on a multi-layer trend graph
* **Daily Checklist Hub** (`daily-checklist-hub-4`): a categorized daily task checklist with dark mode and automatic daily reset

Your checklist and your health data now live on **one graph**, so you can see how mood, glucose, stress and energy line up with getting things done.

---

## ✨ Features

### 📈 Daily Graph

One Chart.js graph plotting:

* 🩸 glucose, 🥣 carbs, 💉 insulin, 💧 water
* 😊 mood, 🧠 stress, ⚡ energy
* 😴 sleep hours and sleep quality
* 🏃 exercise minutes
* ✅ **Checklist %**: a stepped line that climbs each time you check off a task

Use the ◀ / ▶ buttons or the date picker to look back at any previous day.
Right-hand axes only appear for data you've logged that day.

### ✅ Daily Checklist

* Six categories: Morning Routine, Top 3 Priorities, Focus Blocks, Homework/Tasks, Environment Reset, Evening Review
* Priorities (Low 🌱 / Med 🌿 / High 🔥), with high-priority tasks shown first
* Add from the main form or straight into a category
* Double-click (or press Enter) to edit a task inline
* Completed tasks collapse into a "Completed" section per category
* **Tasks repeat daily**: they uncheck themselves at midnight, so the list works as a routine
* Animated progress bar in the header

### 📊 Analytics + 🌸 Gentle Insights

Average, high, low, time in range (70–180 mg/dL), stability score and checklist completion.
Insights connect the checklist with health data, e.g. heavy-stress days with low completion, or bright moods while checking things off.

### 🏆 Achievements Drawer

Tasks completed, tracker history and symptoms for the selected day, with delete buttons.

### 🌙 Dark Mode

Toggle in the header. Your choice is remembered, and the graph colors adapt.

### 📁 Excel Export

Downloads an `.xlsx` for the selected day with:

* **Daily Report**: graph image, summary stats, completed tasks, symptoms, sleep
* **All Logs**: every entry, sorted by time
* **Checklist**: your full task list with today's status

### 📱 Installable PWA

Includes a manifest and service worker. Cached files are served when you're offline.

---

## 💾 Data

Everything is stored locally in your browser (`localStorage`, key `DailyGraphPro_v1`). No account, no backend.

**Migrating from the old apps:** the first time Daily Graph Pro opens on the same site
(e.g. the same `username.github.io` GitHub Pages domain), it imports your existing data:

* Progress Pond logs, completed goals and active "hops" (hops become tasks under *Top 3 Priorities*)
* Daily Checklist Hub tasks and dark-mode setting

Each entry is now stamped with its date, so days no longer blend together on the graph.

---

## 🛠️ Tech Stack

* HTML5, CSS3, vanilla JavaScript (no build step)
* [Chart.js](https://www.chartjs.org/)
* [ExcelJS](https://github.com/exceljs/exceljs) + [FileSaver.js](https://github.com/eligrey/FileSaver.js)

---

## 📦 Running It

```bash
git clone https://github.com/spaceegrace/daily-graph-pro.git
cd daily-graph-pro
python3 -m http.server 8000   # then open http://localhost:8000
```

Opening `index.html` directly also works. The service worker (offline support) only runs when the page is served over HTTP(S).

To publish, enable **GitHub Pages** for the `main` branch in the repo settings.

---

## 🐸 Philosophy

> Health data should feel compassionate, not punishing.

Daily Graph Pro aims to make tracking feel encouraging, reflective and calm, whether you're logging a glucose reading or checking off "make the bed."

---

## 📄 License

MIT. See [LICENSE](LICENSE).

Created by Grace Amos 🐸✨
