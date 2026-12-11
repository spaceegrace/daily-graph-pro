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
A category only appears once it has a task (you can rename, add or remove categories in **Settings**). Add tasks from the top bar: pick a category, then choose from **Pick a suggested task** or type your own.
Tick tasks off, double-click to edit, and watch the frog hop along the progress bar.

**🕰️ Past days:** the day switcher at the top of Today (← Prev, a date picker, Next →, **Today**) lets you go back to any earlier day and tick off, untick, edit, add or delete its tasks, using Task Time for when each was done. Changes there only affect that day's record in History; today's checklist isn't touched. A day that was never recorded starts from your current routine, unticked, and is saved once you change something. The progress bar, Pond Averages and Evening Review (and its Export PDF) follow the chosen day. In History's Day view, **✏️ Edit this day's tasks** opens that day here.
Evening Review can export today's PDF. Its **More ⋯** button holds *Delete today's completed tasks* and *Delete all tasks*, tucked away so they aren't tapped by accident (both ask first, and the deleted tasks are also removed from History).

**🐸 Today's Pond Averages** (below the task list) brings today's Progress Pond data into Today, as collapsible sections with cute emojis:
🩸 average glucose (high, low, time in range, stability) · 😊 average mood (plus stress and energy) · 🌿 hops still to go and done · 💧 hydration out of 8 glasses · 😴 sleep · 🏃 movement · 🥣 carbs & insulin · 🩺 symptoms (when logged).
Which sections are open is remembered. Glucose also shows 🌅 morning · ☀️ afternoon · 🌇 evening · 🌙 night averages, with a note when highs or lows cluster at one time of day.

**🔥 Streaks**: current and best streaks for checklist days at 80%+, your water goal, sleep goal and movement goal (today doesn't break a streak until it's over).

### 🪷 Progress Pond
* **Pond Trends graph** (Chart.js): glucose, carbs, insulin, water, mood, stress, energy, sleep hours and quality, and exercise. Axes only appear for data you've logged.
* **Sleep** shows as a bar reaching back from when you logged it (waking up) to when the sleep began, at the height of the hours slept. A sleep that began before the first day shown starts at the left edge with a small arrow. Sleep points aren't joined to each other, and **sleep quality** is a small notch at its score, not joined either. The x-axis is the list of logged times, so bar lengths are most accurate when there are readings through the day (for example from a CGM).
* Average, high, low and stability score, plus **Gentle Pattern Insights**
* **Log Day & Time**: pick an earlier day and time to catch up on entries you missed. The whole tab (graph, stats, insights, droplets, hop progress and Achievements) shows the chosen day, and each new day starts fresh. Open hops carry over until done. **Now** jumps back to today.
* Mood emojis, stats tracker (glucose in mg/dL or mmol/L), sleep, stress and energy, symptoms, exercise, hydration droplets for your daily water goal
* **Daily Hops**: quick goals with priorities (high-priority ones listed first) and a progress bar
* **Achievements**: the chosen day's completed hops, tracker entries and symptoms, with Export Excel, Clear Day (that day's logs) and Reset All (that day plus open hops). Other days are never touched.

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

**🩺 Doctor-visit PDF:** a one-page glucose report for the day, week or month you're viewing: average, estimated A1C (GMI), time below / in / above your range, a readings chart with your target band, a time-of-day table, a day-by-day table with carbs and insulin, and sleep, movement, mood and symptoms.

Evening Review's **Export PDF** saves today's tasks, hops and Brain Dump notes; tick "with Progress Pond graph" to add the graph.

### 🍃 Brain Dump
A draft box that autosaves, plus a dated list of saved notes.

### ⚙️ Settings
* **🎯 Goals & units:** glucose unit (mg/dL or mmol/L), target range, water glasses, movement minutes and sleep hours. These drive "in range", colours, insights, droplets, streaks, Mood vs. tasks and PDFs.
* **🗂️ Your routines:** rename, reorder, add or delete categories, and edit the suggested tasks in the top dropdown.
* **⏰ Gentle reminders:** daily reminders at set times, shown as a notification (if allowed) and in the app. Browsers can't wake a closed web app, so reminders only appear while the app is open (a background tab or the installed app is fine), within 15 minutes of the time.
* **📡 CGM from Nightscout:** connect your own Nightscout site to bring your CGM (e.g. Dexcom) readings onto the Progress Pond (see below).
* **☁️ Cloud sync (Google Drive):** keeps your data in a private app folder in your own Google Drive and syncs every device you sign in on (see below).
* **💾 Backup & restore:** download everything as one JSON file, and restore it on another device or browser.

🌙 **Dark mode** applies everywhere, including the graph.

---

## 💾 Data

Everything stays in your browser's `localStorage`. Nothing is sent anywhere unless you turn on **Cloud sync**, which sends it only to your own Google Drive. If you connect **Nightscout**, the app only reads from your Nightscout site; it never writes to it.

| Key | Holds |
| --- | --- |
| `dailyChecklistData` | checklist, history, brain dump, settings |
| `ProgressPond_V25` | Progress Pond logs and hops |
| `ProgressPond_lastQuote` | which quote was shown last |
| `NightscoutCGM_V1` | your Nightscout address, read-only token and the last 90 days of CGM readings (this device only, never synced) |
| `cloudSync`, `cloudSync_base` | this device's sync settings and the last synced copy (never uploaded) |

These are the same keys the two original apps used. If this app is hosted on the same site as the old ones (for example the same `username.github.io` GitHub Pages domain), existing data shows up automatically.

## 📡 CGM readings from Nightscout

If you run [Nightscout](https://nightscout.github.io/) (for example with Dexcom Share), the app can show your CGM readings on the Progress Pond graph, and count them in its stats, averages, time in range, insights, streaks and PDFs, alongside what you log by hand.

1. In your Nightscout, add `cors` to the `ENABLE` setting and restart it, so the app may read from it in the browser.
2. Make a **read-only** token: Nightscout menu ☰ → **Admin Tools** → **Subjects** → **Add new Subject**, name it (e.g. *daily checklist*), role **readable**, **Save**, then copy its **access token** (like `dailychecklist-1a2b3c4d5e6f7a8b`). Never use your `API_SECRET` in the app.
3. In the app: **Settings → 📡 CGM from Nightscout**, enter your address (e.g. `geacgm.mooo.com`) and the token, tap **Connect**.

* It reads the last 14 days on first connect, then new readings when the app opens, when you come back to it, and every 5 minutes while it's open. The last 90 days are kept on the device.
* The latest reading and trend arrow show in **Progress Pond → Stats Tracker**. On the graph, CGM readings are small dots; glucose you log yourself stays a bigger point. Over several days the History graph shows one CGM reading per 30 minutes (stats still use every reading). CGM readings aren't listed one by one in the day's entries.
* The address, token and readings stay on each device and aren't part of Google Drive sync, so connect each device once. **Disconnect** removes them from that device.
* For viewing only: keep using your CGM app for alarms and treatment decisions.

## ☁️ Cloud sync with Google Drive

Sign in with Google in **Settings → Cloud sync** and the app keeps a copy of your checklist, history, Brain Dump and Progress Pond in a hidden app folder in **your own** Google Drive. It only asks for that folder (`drive.appdata`), so it can't see your other Drive files, and you can't see the folder in Drive either (it shows under Drive → Settings → Manage apps).

* **When it syncs:** when the app opens, a few seconds after you change something, when you come back to the app, when you leave it, and every 5 minutes while it's open. The pill at the top shows ☁️ Synced, Syncing... or Tap to sync.
* **Two devices:** changes from both are merged item by item, so a task added on your phone and a reading logged on your laptop both stay, and deletions stick. If both devices change the same thing between syncs, the device that syncs it last wins. The first time a device that already has data signs in, it asks whether to combine with your Drive copy or replace this device's data with it.
* **Sign-in lasts about an hour.** This is a Google rule for apps without a server. When it runs out, the pill says **Tap to sync**; one tap reconnects (usually without typing anything).
* **🔒 Passphrase (optional):** encrypts the Drive copy (AES-256) on your device before it's uploaded. Use the same passphrase on every device. It's saved on each device so you don't retype it. If you forget it, the Drive copy can't be opened, but the data on each device is unaffected; remove the passphrase on a device and set a new one.
* **Turn off sync** on a device any time. Your data stays on the device and in Drive.

### One-time Google setup (about 15 minutes)

Google needs a free "client ID" that says which project is asking for sign-in. You only make it once.

1. Go to [console.cloud.google.com](https://console.cloud.google.com/) and sign in with the Google account you want to sync to.
2. Create a project: click the project picker at the top → **New project** → name it (e.g. *Frog Hub*) → **Create**, then select it.
3. Turn on the Drive API: **APIs & Services → Library**, search **Google Drive API**, click **Enable**.
4. Set up the sign-in screen: open **Google Auth Platform** (or **APIs & Services → OAuth consent screen**) → **Get started**. Enter an app name and your email, choose **External**, add your email as the contact, agree and **Create**.
5. Add yourself as a tester: **Audience → Test users → Add users**, enter your Gmail, **Save**. Leave the app in **Testing**; you don't need Google to review it.
6. Add the scope: **Data access → Add or remove scopes**, tick `.../auth/drive.appdata` (or paste `https://www.googleapis.com/auth/drive.appdata`), **Update**, **Save**.
7. Create the client ID: **Clients → Create client** → type **Web application**. Under **Authorized JavaScript origins** add `https://spaceegrace.github.io` (add `http://localhost:8000` too if you run it locally). **Create** and copy the **Client ID**.
8. Either paste it into the app (**Settings → Cloud sync → Save**, on each device), or put it in `cloud-config.js` once so every device has it.
9. Tap **Sign in with Google & turn on sync**. Google shows "Google hasn't verified this app" because it's your own testing app: tap **Continue**, then allow access to the app's own folder.

Sign-in needs the app open from a web address (GitHub Pages or `localhost`), not by double-clicking `index.html`. Allow pop-ups for the site if the sign-in window doesn't open.

## 📁 Files

* `index.html`, `styles.css`: page and theme
* `app.js`: Today, History, Brain Dump, tabs, dark mode, PDF export
* `extras.js`: Settings (goals, routines, reminders, backup), streaks, doctor-visit PDF
* `cloud.js`, `cloud-config.js`: Google Drive sync (sign-in, merge, optional encryption) and its client ID
* `nightscout.js`: reads CGM readings from your Nightscout (read-only token) for the Progress Pond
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
