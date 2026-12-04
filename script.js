/* =========================================================
   DAILY GRAPH PRO
   Progress Pond's health graph + Daily Checklist Hub's tasks
========================================================== */

(function () {
    "use strict";

    var STORAGE_KEY = "DailyGraphPro_v1";
    var LEGACY_POND_KEY = "ProgressPond_V25";
    var LEGACY_HUB_KEY = "dailyChecklistData";

    var CATEGORIES = [
        "Morning Routine",
        "Top 3 Priorities",
        "Focus Blocks",
        "Homework/Tasks",
        "Environment Reset",
        "Evening Review"
    ];

    var LOG_KEYS = {
        mood: "moodLog",
        sugar: "sugarLog",
        carb: "carbLog",
        water: "waterLog",
        insulin: "insulinLog",
        sleep: "sleepLog",
        stress: "stressLog",
        energy: "energyLog",
        symptom: "symptomLog",
        exercise: "exerciseLog",
        task: "history"
    };

    var moodScores = { Manic: 10, Happy: 9, Focused: 8, Calm: 7, Tired: 6, Confused: 5, Grumpy: 4, Angry: 3, Sad: 2, Crying: 1 };
    var energyScores = { Exhausted: 1, Low: 3, Okay: 5, Good: 7, Energetic: 10 };
    var stressScores = { Calm: 1, Mild: 3, Moderate: 5, High: 7, Extreme: 10 };
    var sleepQualityScores = { Bad: 3, Good: 7, Great: 10 };
    var priorityIcons = { Low: "🌱", Medium: "🌿", High: "🔥" };
    var moodEmojis = {
        Happy: "😊", Calm: "😌", Focused: "🧐", Tired: "😴", Grumpy: "😠",
        Confused: "😕", Angry: "😡", Sad: "😢", Crying: "😭", Manic: "🤪"
    };

    var frogQuotes = [
        "🐸 💖 Ribbit! You're doing amazing! 💞 🐸",
        "✨ 🐸 Take a deep breath, little froggy! 💗 ✨",
        "🌸 🐸 Every hop counts! I'm proud of you! 💖 🌸",
        "💕 🐸 Stay hydrated and stay happy! 🐸 💕",
        "🐸 💗 You are the best frog in the pond! ✨ 🐸",
        "🐸 ✨ Leap into happiness! ✨ 🐸",
        "🐸 Don't worry, be hoppy! 🐸",
        "🐸 🌈 Keep calm and leap on! 🌈 🐸"
    ];

    function emptyData() {
        var data = {
            version: 1,
            tasks: [],
            settings: { darkMode: false },
            stats: { totalTasksEverCompleted: 0 },
            meta: { lastResetDate: null }
        };
        Object.keys(LOG_KEYS).forEach(function (k) { data[LOG_KEYS[k]] = []; });
        return data;
    }

    var data = emptyData();
    var chart = null;
    var viewDay = todayISO();
    var lastRenderedPercent = 0;
    var progressFrame = null;

    /* =========================================================
       DATE HELPERS (local time, not UTC)
    ========================================================== */

    function pad(n) { return String(n).padStart(2, "0"); }

    function toISO(date) {
        return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
    }

    function todayISO() { return toISO(new Date()); }

    function fromISO(iso) {
        var p = iso.split("-");
        return new Date(+p[0], +p[1] - 1, +p[2]);
    }

    function shiftDay(iso, delta) {
        var d = fromISO(iso);
        d.setDate(d.getDate() + delta);
        return toISO(d);
    }

    function nowTime() {
        var now = new Date();
        return pad(now.getHours()) + ":" + pad(now.getMinutes());
    }

    function prettyDay(iso) {
        return fromISO(iso).toLocaleDateString([], { month: "short", day: "numeric" });
    }

    function stamp(entry) {
        return prettyDay(entry.day) + " @ " + entry.time;
    }

    function minutes(time) {
        var p = String(time || "00:00").split(":");
        return (parseInt(p[0], 10) || 0) * 60 + (parseInt(p[1], 10) || 0);
    }

    // Legacy Progress Pond entries stored "Dec 4 @ 14:30" with no year.
    var MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

    function parseLegacyStamp(fullDate) {
        var result = { day: todayISO(), time: "00:00" };
        if (!fullDate) return result;

        var parts = String(fullDate).split("@");
        if (parts[1]) result.time = parts[1].trim();

        var m = parts[0].trim().match(/([A-Za-z]+)\.?\s+(\d{1,2})/);
        if (m) {
            var month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
            if (month > -1) {
                var now = new Date();
                var d = new Date(now.getFullYear(), month, +m[2]);
                if (d > now) d.setFullYear(d.getFullYear() - 1);
                result.day = toISO(d);
            }
        }
        return result;
    }

    function esc(value) {
        return String(value == null ? "" : value)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    var idCounter = 0;
    function makeId() {
        idCounter = (idCounter + 1) % 1000;
        return Date.now() * 1000 + idCounter;
    }

    /* =========================================================
       STORAGE + MIGRATION FROM THE TWO ORIGINAL APPS
    ========================================================== */

    function readJSON(key) {
        try {
            var raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : null;
        } catch (e) {
            return null;
        }
    }

    function loadStorage() {
        var saved = readJSON(STORAGE_KEY);

        if (saved) {
            data = Object.assign(emptyData(), saved);
            data.settings = Object.assign({ darkMode: false }, data.settings);
            data.stats = Object.assign({ totalTasksEverCompleted: 0 }, data.stats);
            data.meta = Object.assign({ lastResetDate: null }, data.meta);
            return;
        }

        migrateLegacy();
        save();
    }

    function migrateLegacy() {
        var pond = readJSON(LEGACY_POND_KEY);
        var hub = readJSON(LEGACY_HUB_KEY);
        var today = todayISO();

        if (pond) {
            Object.keys(LOG_KEYS).forEach(function (type) {
                var key = LOG_KEYS[type];
                if (type === "task" || !Array.isArray(pond[key])) return;

                pond[key].forEach(function (old) {
                    var when = parseLegacyStamp(old.fullDate);
                    var entry = Object.assign({}, old, { id: old.id || makeId(), day: when.day, time: when.time });
                    delete entry.fullDate;
                    data[key].push(entry);
                });
            });

            (pond.history || []).forEach(function (h) {
                var when = parseLegacyStamp(h.fullDate);
                data.history.push({ id: h.id || makeId(), taskId: null, text: h.text, day: when.day, time: when.time });
            });

            (pond.daily || []).forEach(function (g) {
                data.tasks.push({
                    id: g.id || makeId(),
                    category: "Top 3 Priorities",
                    text: g.text,
                    priority: g.priority || "Medium",
                    completed: false
                });
            });
        }

        if (hub) {
            (hub.tasks || []).forEach(function (t) {
                data.tasks.push({
                    id: makeId(),
                    category: t.category || CATEGORIES[0],
                    text: t.text,
                    priority: "Medium",
                    completed: false
                });
            });

            if (hub.settings && hub.settings.darkMode) data.settings.darkMode = true;
            if (hub.stats && hub.stats.totalTasksEverCompleted) {
                data.stats.totalTasksEverCompleted = hub.stats.totalTasksEverCompleted;
            }
        }

        data.meta.lastResetDate = today;
    }

    function save() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        } catch (e) {
            console.error("Failed to save Daily Graph Pro data.", e);
        }
    }

    function saveAndRefresh() {
        save();
        renderAll();
    }

    /* =========================================================
       DAILY RESET (tasks are a repeating daily routine)
    ========================================================== */

    function resetDailyIfNeeded() {
        var today = todayISO();
        if (data.meta.lastResetDate === today) return false;

        var previousDay = data.meta.lastResetDate;

        data.tasks.forEach(function (t) {
            t.completed = false;
            t.historyId = null;
        });
        data.meta.lastResetDate = today;

        // Follow the calendar if the user was looking at "today".
        if (!previousDay || viewDay === previousDay) viewDay = today;

        save();
        return true;
    }

    function scheduleMidnightReset() {
        var now = new Date();
        var next = new Date(now);
        next.setHours(24, 0, 5, 0);
        setTimeout(function () {
            if (resetDailyIfNeeded()) {
                syncViewDateInput();
                resetTimePicker();
                renderAll();
            }
            scheduleMidnightReset();
        }, Math.max(60 * 1000, next - now));
    }

    /* =========================================================
       INIT + EVENT WIRING
    ========================================================== */

    document.addEventListener("DOMContentLoaded", function () {
        loadStorage();
        resetDailyIfNeeded();
        setMotivation();
        populateCategorySelect();
        syncViewDateInput();
        resetTimePicker();
        initDarkMode();
        setupButtons();
        renderAll();
        scheduleMidnightReset();

        // Catch a missed midnight (e.g. phone was asleep).
        document.addEventListener("visibilitychange", function () {
            if (!document.hidden && resetDailyIfNeeded()) {
                syncViewDateInput();
                renderAll();
            }
        });
    });

    function setMotivation() {
        var el = document.getElementById("motivationText");
        if (el) el.textContent = frogQuotes[Math.floor(Math.random() * frogQuotes.length)];
    }

    function populateCategorySelect() {
        var select = document.getElementById("globalCategory");
        if (!select) return;
        select.innerHTML = CATEGORIES.map(function (c) {
            return '<option value="' + esc(c) + '">' + esc(c) + "</option>";
        }).join("");
    }

    function initDarkMode() {
        var toggle = document.getElementById("darkModeToggle");
        var on = !!data.settings.darkMode;
        document.body.classList.toggle("dark-mode", on);
        if (!toggle) return;
        toggle.checked = on;
        toggle.addEventListener("change", function () {
            data.settings.darkMode = toggle.checked;
            document.body.classList.toggle("dark-mode", toggle.checked);
            save();
            renderChart();
        });
    }

    function setClick(id, fn) {
        var el = document.getElementById(id);
        if (el) el.addEventListener("click", fn);
    }

    function onEnter(id, fn) {
        var el = document.getElementById(id);
        if (!el) return;
        el.addEventListener("keydown", function (e) {
            if (e.key === "Enter") {
                e.preventDefault();
                fn();
            }
        });
    }

    function setupButtons() {
        setClick("globalAddBtn", addTaskFromForm);
        onEnter("globalTaskText", addTaskFromForm);

        setClick("addSugarBtn", addSugar);
        setClick("addCarbBtn", addCarb);
        setClick("addInsulinBtn", addInsulin);
        onEnter("sugarInput", addSugar);
        onEnter("carbInput", addCarb);
        onEnter("insulinInput", addInsulin);

        setClick("resetPondBtn", clearViewedDay);
        setClick("clearHistoryBtn", resetEverything);
        setClick("clearWaterBtn", clearWater);
        setClick("resetTimeBtn", resetTimePicker);
        setClick("exportExcelBtn", exportToExcel);

        setClick("prevDayBtn", function () { setViewDay(shiftDay(viewDay, -1)); });
        setClick("nextDayBtn", function () { setViewDay(shiftDay(viewDay, 1)); });
        setClick("todayBtn", function () { setViewDay(todayISO()); });

        var dateInput = document.getElementById("viewDateInput");
        if (dateInput) {
            dateInput.addEventListener("change", function () {
                if (dateInput.value) setViewDay(dateInput.value);
            });
        }

        setClick("historyToggle", function () {
            var footer = document.getElementById("historyFooter");
            if (!footer) return;
            footer.classList.toggle("collapsed");
            this.textContent = footer.classList.contains("collapsed") ? "Achievements ▼" : "Achievements ▲";
        });

        setClick("bannerClose", function () {
            var bar = document.getElementById("motivationBar");
            if (bar) bar.style.display = "none";
        });

        document.querySelectorAll(".mood-btn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                var mood = btn.getAttribute("data-mood");
                addLog("mood", { val: mood, icon: moodEmojis[mood], score: moodScores[mood] });
            });
        });

        document.querySelectorAll("[data-sleep]").forEach(function (btn) {
            btn.addEventListener("click", function () { addSleep(btn.getAttribute("data-sleep")); });
        });

        document.querySelectorAll("[data-stress]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                var level = btn.getAttribute("data-stress");
                addLog("stress", { val: level, score: stressScores[level] });
            });
        });

        document.querySelectorAll("[data-energy]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                var level = btn.getAttribute("data-energy");
                addLog("energy", { val: level, score: energyScores[level] });
            });
        });

        document.querySelectorAll("[data-symptom]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                addLog("symptom", { symptom: btn.getAttribute("data-symptom") });
            });
        });

        document.querySelectorAll("[data-exercise]").forEach(function (btn) {
            btn.addEventListener("click", function () {
                addExercise(btn.getAttribute("data-exercise"), btn.getAttribute("data-intensity"));
            });
        });

        document.querySelectorAll(".drop-btn").forEach(function (btn, index) {
            btn.addEventListener("click", function () { toggleWater(index); });
        });

        // Delegated clicks for history delete buttons.
        var footer = document.getElementById("historyFooter");
        if (footer) {
            footer.addEventListener("click", function (e) {
                var btn = e.target.closest("[data-delete-type]");
                if (!btn) return;
                deleteLogItem(btn.getAttribute("data-delete-type"), Number(btn.getAttribute("data-id")));
            });
        }
    }

    /* =========================================================
       VIEWED DAY + LOG TIME
    ========================================================== */

    function syncViewDateInput() {
        var input = document.getElementById("viewDateInput");
        if (input) {
            input.value = viewDay;
            input.max = todayISO();
        }
        var next = document.getElementById("nextDayBtn");
        if (next) next.disabled = viewDay >= todayISO();
    }

    function setViewDay(iso) {
        if (iso > todayISO()) iso = todayISO();
        viewDay = iso;
        syncViewDateInput();
        renderAll();
    }

    function getSelectedTime() {
        var input = document.getElementById("manualTimeInput");
        return (input && input.value) || nowTime();
    }

    function resetTimePicker() {
        var input = document.getElementById("manualTimeInput");
        if (input) input.value = nowTime();
    }

    function entriesFor(type, day) {
        return (data[LOG_KEYS[type]] || [])
            .filter(function (e) { return e.day === (day || viewDay); })
            .sort(function (a, b) { return minutes(a.time) - minutes(b.time) || a.id - b.id; });
    }

    /* =========================================================
       HEALTH LOGGING
    ========================================================== */

    function addLog(type, payload) {
        var entry = Object.assign({ id: makeId(), type: type, day: viewDay, time: getSelectedTime() }, payload);
        data[LOG_KEYS[type]].push(entry);
        saveAndRefresh();
        return entry;
    }

    function readNumber(id, parser) {
        var input = document.getElementById(id);
        if (!input) return null;
        var val = parser(input.value);
        if (!val || isNaN(val)) return null;
        input.value = "";
        return val;
    }

    function addSugar() {
        var val = readNumber("sugarInput", function (v) { return parseInt(v, 10); });
        if (val === null) return;
        addLog("sugar", { val: val });
    }

    function addCarb() {
        var val = readNumber("carbInput", function (v) { return parseInt(v, 10); });
        if (val === null) return;
        addLog("carb", { val: val });
    }

    function addInsulin() {
        var val = readNumber("insulinInput", parseFloat);
        if (val === null) return;
        addLog("insulin", { val: val });
    }

    function addSleep(quality) {
        var input = document.getElementById("sleepHoursInput");
        var hours = input ? parseFloat(input.value) : 0;
        if (!hours || hours <= 0) {
            alert("Please enter how many hours you slept.");
            return;
        }
        input.value = "";
        addLog("sleep", {
            val: hours,
            sleepHours: hours,
            sleepQuality: quality,
            score: sleepQualityScores[quality] || 5
        });
    }

    function addExercise(kind, intensity) {
        var input = document.getElementById("exerciseMinutesInput");
        var mins = input ? parseInt(input.value, 10) : 0;
        if (!mins || mins < 1) {
            alert("Please enter exercise minutes first.");
            return;
        }
        input.value = "";
        addLog("exercise", { exerciseType: kind, duration: mins, intensity: intensity });
    }

    function toggleWater(index) {
        var glasses = entriesFor("water").sort(function (a, b) { return a.id - b.id; });

        if (index < glasses.length) {
            // Tapping a filled drop removes the most recent glass.
            var last = glasses[glasses.length - 1];
            data.waterLog = data.waterLog.filter(function (w) { return w.id !== last.id; });
            saveAndRefresh();
        } else {
            addLog("water", { val: glasses.length + 1, icon: "💧" });
        }
    }

    function clearWater() {
        data.waterLog = data.waterLog.filter(function (w) { return w.day !== viewDay; });
        saveAndRefresh();
    }

    function clearViewedDay() {
        if (!confirm("Clear all logs and completed tasks for " + prettyDay(viewDay) + "? Your task list stays.")) return;

        Object.keys(LOG_KEYS).forEach(function (type) {
            var key = LOG_KEYS[type];
            data[key] = data[key].filter(function (e) { return e.day !== viewDay; });
        });

        if (viewDay === todayISO()) {
            data.tasks.forEach(function (t) { t.completed = false; t.historyId = null; });
        }

        resetTimePicker();
        saveAndRefresh();
    }

    function resetEverything() {
        if (!confirm("Reset everything? This deletes your task list and every day of tracker data.")) return;
        var dark = data.settings.darkMode;
        data = emptyData();
        data.settings.darkMode = dark;
        data.meta.lastResetDate = todayISO();
        resetTimePicker();
        saveAndRefresh();
    }

    function deleteLogItem(type, id) {
        if (!LOG_KEYS[type] || !confirm("Delete entry?")) return;
        var key = LOG_KEYS[type];
        data[key] = data[key].filter(function (item) { return item.id !== id; });

        if (type === "task") {
            data.tasks.forEach(function (t) {
                if (t.historyId === id) { t.completed = false; t.historyId = null; }
            });
        }
        saveAndRefresh();
    }

    /* =========================================================
       CHECKLIST (from Daily Checklist Hub)
    ========================================================== */

    function addTaskFromForm() {
        var text = document.getElementById("globalTaskText");
        var cat = document.getElementById("globalCategory");
        var pri = document.getElementById("priorityInput");
        if (!text || !text.value.trim()) return;
        addTask(cat ? cat.value : CATEGORIES[0], text.value, pri ? pri.value : "Medium");
        text.value = "";
        text.focus();
    }

    function addTask(category, text, priority) {
        if (!text || !text.trim()) return;
        data.tasks.push({
            id: makeId(),
            category: category,
            text: text.trim(),
            priority: priority || "Medium",
            completed: false,
            historyId: null
        });
        saveAndRefresh();
    }

    function findTask(id) {
        return data.tasks.find(function (t) { return t.id === id; });
    }

    function editTask(id, newText) {
        var t = findTask(id);
        if (!t || !newText.trim()) return;
        t.text = newText.trim();
        saveAndRefresh();
    }

    function deleteTask(id) {
        data.tasks = data.tasks.filter(function (t) { return t.id !== id; });
        saveAndRefresh();
    }

    function toggleTask(id) {
        var t = findTask(id);
        if (!t) return;
        var today = todayISO();

        if (!t.completed) {
            t.completed = true;
            var entry = {
                id: makeId(),
                taskId: t.id,
                text: "[" + t.priority + "] " + t.text,
                category: t.category,
                day: today,
                time: viewDay === today ? getSelectedTime() : nowTime()
            };
            data.history.push(entry);
            t.historyId = entry.id;
            data.stats.totalTasksEverCompleted = (data.stats.totalTasksEverCompleted || 0) + 1;
        } else {
            t.completed = false;
            data.history = data.history.filter(function (h) { return h.id !== t.historyId; });
            t.historyId = null;
            data.stats.totalTasksEverCompleted = Math.max(0, (data.stats.totalTasksEverCompleted || 0) - 1);
        }

        saveAndRefresh();
    }

    function computeProgress() {
        var total = data.tasks.length;
        var completed = data.tasks.filter(function (t) { return t.completed; }).length;
        return { total: total, completed: completed, percent: total ? Math.round((completed / total) * 100) : 0 };
    }

    function renderTasks() {
        var container = document.getElementById("tasksContainer");
        if (!container) return;
        container.innerHTML = "";

        if (!data.tasks.length) {
            container.innerHTML = '<p class="muted">No tasks yet. Add your daily routine above 🌱</p>';
            return;
        }

        var byCategory = {};
        CATEGORIES.forEach(function (c) { byCategory[c] = []; });
        data.tasks.forEach(function (t) {
            var cat = t.category || "Misc";
            (byCategory[cat] = byCategory[cat] || []).push(t);
        });

        var priorityRank = { High: 0, Medium: 1, Low: 2 };

        Object.keys(byCategory).forEach(function (category) {
            var tasks = byCategory[category];
            if (!tasks.length) return;

            var section = document.createElement("section");
            section.className = "category-section";
            section.setAttribute("aria-label", category);

            var done = tasks.filter(function (t) { return t.completed; });
            var active = tasks.filter(function (t) { return !t.completed; }).sort(function (a, b) {
                return (priorityRank[a.priority] || 1) - (priorityRank[b.priority] || 1);
            });

            var header = document.createElement("h3");
            header.textContent = category + " ";
            var small = document.createElement("small");
            small.textContent = done.length + "/" + tasks.length;
            header.appendChild(small);
            section.appendChild(header);

            var addRow = document.createElement("div");
            addRow.className = "add-task-row";
            var input = document.createElement("input");
            input.type = "text";
            input.placeholder = 'Add to "' + category + '"';
            input.setAttribute("aria-label", "Add task in " + category);
            var addBtn = document.createElement("button");
            addBtn.className = "btn-pond small-btn";
            addBtn.textContent = "Add";
            function submit() {
                if (input.value.trim()) addTask(category, input.value, "Medium");
            }
            input.addEventListener("keydown", function (e) { if (e.key === "Enter") submit(); });
            addBtn.addEventListener("click", submit);
            addRow.appendChild(input);
            addRow.appendChild(addBtn);
            section.appendChild(addRow);

            if (active.length) {
                var list = document.createElement("ul");
                list.className = "task-list";
                active.forEach(function (t) { list.appendChild(renderTaskItem(t)); });
                section.appendChild(list);
            } else {
                var all = document.createElement("p");
                all.className = "muted";
                all.textContent = "All done here 🎉";
                section.appendChild(all);
            }

            if (done.length) {
                var details = document.createElement("details");
                details.className = "completed-section";
                var summary = document.createElement("summary");
                summary.textContent = "Completed (" + done.length + ")";
                details.appendChild(summary);
                var doneList = document.createElement("ul");
                doneList.className = "task-list completed-list";
                done.forEach(function (t) { doneList.appendChild(renderTaskItem(t)); });
                details.appendChild(doneList);
                section.appendChild(details);
            }

            container.appendChild(section);
        });
    }

    function renderTaskItem(task) {
        var li = document.createElement("li");
        li.className = "task-item priority-" + String(task.priority).toLowerCase() + (task.completed ? " completed" : "");

        var box = document.createElement("input");
        box.type = "checkbox";
        box.checked = !!task.completed;
        box.setAttribute("aria-label", "Complete " + task.text);
        box.addEventListener("change", function () { toggleTask(task.id); });
        li.appendChild(box);

        var text = document.createElement("span");
        text.className = "task-text";
        text.textContent = task.text;
        text.tabIndex = 0;
        text.title = "Double-click or press Enter to edit";
        text.addEventListener("dblclick", function () { startInlineEdit(task, text); });
        text.addEventListener("keydown", function (e) { if (e.key === "Enter") startInlineEdit(task, text); });
        li.appendChild(text);

        var badge = document.createElement("small");
        badge.className = "priority-badge";
        badge.textContent = priorityIcons[task.priority] || "";
        badge.title = task.priority + " priority";
        li.appendChild(badge);

        if (task.completed && task.historyId) {
            var h = data.history.find(function (x) { return x.id === task.historyId; });
            if (h) {
                var when = document.createElement("small");
                when.className = "task-meta";
                when.textContent = h.time;
                li.appendChild(when);
            }
        }

        var edit = document.createElement("button");
        edit.className = "icon-btn";
        edit.textContent = "✏️";
        edit.setAttribute("aria-label", "Edit " + task.text);
        edit.addEventListener("click", function () { startInlineEdit(task, text); });
        li.appendChild(edit);

        var del = document.createElement("button");
        del.className = "icon-btn";
        del.textContent = "×";
        del.setAttribute("aria-label", "Delete " + task.text);
        del.addEventListener("click", function () {
            if (confirm("Delete this task?")) deleteTask(task.id);
        });
        li.appendChild(del);

        return li;
    }

    function startInlineEdit(task, textEl) {
        var input = document.createElement("input");
        input.type = "text";
        input.value = task.text;
        input.className = "task-edit-input";
        textEl.replaceWith(input);
        input.focus();
        input.select();

        var finished = false;
        function finish(keep) {
            if (finished) return;
            finished = true;
            if (keep && input.value.trim() && input.value.trim() !== task.text) editTask(task.id, input.value);
            else renderAll();
        }
        input.addEventListener("keydown", function (e) {
            if (e.key === "Enter") finish(true);
            if (e.key === "Escape") finish(false);
        });
        input.addEventListener("blur", function () { finish(true); });
    }

    function renderProgress() {
        var p = computeProgress();

        var count = document.getElementById("progressCount");
        if (count) count.textContent = p.completed + "/" + p.total + " tasks complete";

        var badge = document.getElementById("checklistCount");
        if (badge) badge.textContent = p.completed + " / " + p.total;

        var bar = document.getElementById("progressBarFill");
        var label = document.getElementById("progressLabel");
        if (!bar) return;

        cancelAnimationFrame(progressFrame);
        var from = lastRenderedPercent;
        var start = performance.now();
        function tick(now) {
            var t = Math.min(1, (now - start) / 600);
            var current = Math.round(from + (p.percent - from) * t * (2 - t));
            bar.style.width = current + "%";
            if (label) label.textContent = current + "%";
            if (t < 1) progressFrame = requestAnimationFrame(tick);
            else lastRenderedPercent = p.percent;
        }
        progressFrame = requestAnimationFrame(tick);
    }

    /* =========================================================
       ANALYTICS + INSIGHTS (from Progress Pond)
    ========================================================== */

    function calculateDailyStats() {
        var sugar = entriesFor("sugar");
        if (!sugar.length) return null;

        var vals = sugar.map(function (s) { return s.val; });
        var avg = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;

        var stability = 100;
        if (sugar.length >= 2) {
            var variation = 0;
            for (var i = 1; i < sugar.length; i++) variation += Math.abs(sugar[i].val - sugar[i - 1].val);
            stability = Math.max(0, Math.round(100 - variation / (sugar.length - 1)));
        }

        var inRange = vals.filter(function (v) { return v >= 70 && v <= 180; }).length;

        return {
            avg: Math.round(avg),
            max: Math.max.apply(null, vals),
            min: Math.min.apply(null, vals),
            stability: stability,
            timeInRange: Math.round((inRange / vals.length) * 100)
        };
    }

    function average(list, getter) {
        var vals = list.map(getter).filter(function (v) { return v != null && !isNaN(v); });
        if (!vals.length) return null;
        return vals.reduce(function (a, b) { return a + Number(b); }, 0) / vals.length;
    }

    function checklistPercentFor(day) {
        var done = entriesFor("task", day).length;
        if (day === todayISO()) return computeProgress().percent;
        var total = Math.max(data.tasks.length, done);
        return total ? Math.round((done / total) * 100) : 0;
    }

    function generateHealthInsights() {
        var insights = [];
        var sleep = entriesFor("sleep");
        var stress = entriesFor("stress");
        var energy = entriesFor("energy");
        var exercise = entriesFor("exercise");
        var symptoms = entriesFor("symptom");
        var mood = entriesFor("mood");
        var tasksDone = entriesFor("task");
        var stats = calculateDailyStats();

        if (stats) {
            if (stats.max > 180) insights.push("Higher glucose appeared today. Compare nearby carbs, stress, sleep, or symptoms.");
            if (stats.min < 70) insights.push("A lower glucose reading appeared today. It may help to compare it with meals, insulin, or energy.");
            if (stats.stability >= 80) insights.push("Your glucose looked fairly steady today 🌿");
            if (stats.stability <= 50) insights.push("Your glucose changed a lot today. Time-based patterns may help explain why.");
        }

        if (sleep.length && stats && sleep.some(function (s) { return (s.sleepHours || s.val) < 6; })) {
            insights.push("Lower sleep may be affecting glucose or energy.");
        }

        if (stress.length >= 2) insights.push("Stress patterns were logged today. Compare them with glucose and symptoms.");

        if (exercise.length) {
            var total = exercise.reduce(function (sum, ex) { return sum + (Number(ex.duration) || 0); }, 0);
            insights.push("You logged " + total + " minutes of movement today 💙");
        }

        if (energy.length && sleep.length) {
            var avgSleep = average(sleep, function (s) { return s.score || 5; });
            var avgEnergy = average(energy, function (e) { return e.score || 5; });
            if (avgSleep >= 7 && avgEnergy >= 6) insights.push("Better sleep quality may be supporting your energy.");
        }

        if (symptoms.length >= 2) insights.push("Multiple symptoms were logged today. Over time this may reveal useful body patterns.");

        // Checklist + health crossover insights.
        var pct = checklistPercentFor(viewDay);
        if (data.tasks.length && pct === 100) {
            insights.push("Every checklist task got done 🎉 Notice how your mood and energy looked along the way.");
        }

        var heavyStress = stress.some(function (s) { return (s.score || 0) >= 7; });
        if (heavyStress && data.tasks.length && pct < 50) {
            insights.push("A heavy-stress day. Finishing even one task counts. Be gentle with yourself 💗");
        }

        if (tasksDone.length >= 2 && mood.length) {
            var avgMood = average(mood, function (m) { return moodScores[m.val] || m.score || 5; });
            if (avgMood >= 7) insights.push("Your mood stayed bright while you checked things off ✨");
        }

        if (!insights.length) {
            var anything = mood.length || sleep.length || stress.length || energy.length || exercise.length || symptoms.length;
            insights.push(anything || tasksDone.length
                ? "No strong patterns yet. Keep logging gently ✨"
                : "Log more data to unlock gentle pattern insights 🌸");
        }

        return insights.slice(0, 6);
    }

    /* =========================================================
       RENDERING
    ========================================================== */

    function renderAll() {
        renderBasicUI();
        renderTasks();
        renderProgress();
        renderAnalytics();
        renderHistory();
        renderChart();
        renderInsightPanel();
    }

    function renderBasicUI() {
        var current = document.getElementById("currentDate");
        if (current) {
            var label = fromISO(viewDay).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
            current.textContent = viewDay === todayISO() ? label : "Viewing " + label;
        }

        var glasses = entriesFor("water").length;
        document.querySelectorAll(".drop-btn").forEach(function (btn, i) {
            btn.classList.toggle("active", i < glasses);
        });

        var waterText = document.getElementById("waterCountText");
        if (waterText) waterText.textContent = glasses + " / 8";
    }

    function renderAnalytics() {
        var panel = document.getElementById("analyticsPanel");
        if (!panel) return;
        var s = calculateDailyStats();
        var pct = checklistPercentFor(viewDay);

        panel.innerHTML =
            "<div>📊 Avg: " + (s ? s.avg : "--") + "</div>" +
            "<div>⬆️ High: " + (s ? s.max : "--") + "</div>" +
            "<div>⬇️ Low: " + (s ? s.min : "--") + "</div>" +
            "<div>🎯 In range: " + (s ? s.timeInRange + "%" : "--") + "</div>" +
            "<div>🌊 Stability: " + (s ? s.stability + "%" : "--") + "</div>" +
            "<div>✅ Checklist: " + pct + "%</div>";
    }

    function renderInsightPanel() {
        var box = document.getElementById("healthInsights");
        if (!box) return;
        box.innerHTML =
            "<h3>🌸 Gentle Pattern Insights</h3><ul>" +
            generateHealthInsights().map(function (i) { return "<li>" + esc(i) + "</li>"; }).join("") +
            "</ul>";
    }

    function historyItem(display, entry, type) {
        return (
            '<div class="history-item"><div>' + esc(display) +
            "<small>" + esc(stamp(entry)) + "</small></div>" +
            '<button data-delete-type="' + type + '" data-id="' + entry.id + '" aria-label="Delete entry">×</button></div>'
        );
    }

    var formatters = {
        mood: function (m) { return (m.icon || moodEmojis[m.val] || "") + " " + m.val; },
        sugar: function (s) { return "🩸 " + s.val + " mg/dL"; },
        carb: function (c) { return "🥣 " + c.val + "g carbs"; },
        insulin: function (i) { return "💉 " + i.val + " units"; },
        sleep: function (sl) { return "😴 Sleep: " + (sl.sleepHours || sl.val) + " hrs, " + sl.sleepQuality; },
        water: function (w) { return "💧 Water #" + w.val; },
        stress: function (s) { return "🧠 Stress: " + s.val; },
        energy: function (e) { return "⚡ Energy: " + e.val; },
        exercise: function (ex) { return "🏃 " + ex.exerciseType + " (" + ex.duration + " min, " + ex.intensity + ")"; }
    };

    function renderHistory() {
        var tasksEl = document.getElementById("dailyHistoryList");
        if (tasksEl) {
            var done = entriesFor("task").reverse();
            tasksEl.innerHTML = done.map(function (h) { return historyItem("✅ " + h.text, h, "task"); }).join("") ||
                "No completed tasks yet.";
        }

        var trackerEl = document.getElementById("moodHistoryList");
        if (trackerEl) {
            var combined = [];
            Object.keys(formatters).forEach(function (type) {
                entriesFor(type).forEach(function (e) { combined.push({ type: type, entry: e }); });
            });
            combined.sort(function (a, b) {
                return minutes(b.entry.time) - minutes(a.entry.time) || b.entry.id - a.entry.id;
            });
            trackerEl.innerHTML = combined.slice(0, 60).map(function (c) {
                return historyItem(formatters[c.type](c.entry), c.entry, c.type);
            }).join("") || "No stats logged yet.";
        }

        var symptomEl = document.getElementById("symptomHistoryList");
        if (symptomEl) {
            symptomEl.innerHTML = entriesFor("symptom").reverse().map(function (s) {
                return historyItem("🩺 " + s.symptom, s, "symptom");
            }).join("") || "No symptoms logged yet.";
        }
    }

    function renderChart() {
        var canvas = document.getElementById("healthChart");
        if (!canvas || typeof Chart === "undefined") return;

        var dark = document.body.classList.contains("dark-mode");
        var textColor = dark ? "#d7e6d8" : "#5d4a4a";
        var gridColor = dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";

        var series = {};
        Object.keys(LOG_KEYS).forEach(function (t) { series[t] = entriesFor(t); });

        var labels = [];
        Object.keys(series).forEach(function (t) {
            series[t].forEach(function (e) { if (labels.indexOf(e.time) === -1) labels.push(e.time); });
        });
        labels.sort(function (a, b) { return minutes(a) - minutes(b); });

        function points(list, getY) {
            return list.map(function (e) { return { x: e.time, y: getY(e) }; });
        }

        var datasets = [];
        function line(label, list, getY, color, axis, extra) {
            if (!list.length) return;
            datasets.push(Object.assign({
                label: label,
                data: points(list, getY),
                borderColor: color,
                backgroundColor: color,
                tension: 0.3,
                yAxisID: axis
            }, extra || {}));
        }
        function dots(label, list, getY, color, style, radius) {
            line(label, list, getY, color, "y", { pointStyle: style, showLine: false, pointRadius: radius });
        }

        line("Glucose", series.sugar, function (s) { return s.val; }, "#ef4444", "y");
        line("Mood", series.mood, function (m) { return moodScores[m.val] || 5; }, "#f59e0b", "yMood");
        dots("Carbs", series.carb, function (c) { return c.val; }, "#10b981", "rect", 8);
        dots("Water", series.water, function (w) { return w.val; }, "#00b4d8", "triangle", 8);
        dots("Insulin", series.insulin, function (i) { return i.val; }, "#8b5cf6", "star", 10);
        line("Sleep Hours", series.sleep, function (s) { return s.sleepHours || s.val; }, "#6366f1", "ySleep", { pointRadius: 7 });
        line("Sleep Quality", series.sleep, function (s) {
            return s.score || sleepQualityScores[s.sleepQuality] || 5;
        }, "#a855f7", "yMood", { pointStyle: "rectRounded", pointRadius: 7 });
        line("Stress", series.stress, function (s) { return s.score; }, "#ff00aa", "yMood");
        line("Energy", series.energy, function (e) { return e.score; }, "#00aa77", "yMood");
        line("Exercise Minutes", series.exercise, function (e) { return e.duration; }, "#3b82f6", "yExercise", { pointRadius: 7 });

        // Checklist progress: a stepped line climbing with each completed task.
        var taskTotal = Math.max(data.tasks.length, series.task.length) || 1;
        var running = 0;
        line("Checklist %", series.task, function () {
            running += 1;
            return Math.round((running / taskTotal) * 100);
        }, "#67a36a", "yProgress", {
            stepped: true,
            tension: 0,
            fill: false,
            borderDash: [6, 4],
            pointStyle: "rectRot",
            pointRadius: 7
        });

        function axis(position, min, max, title, shown) {
            return {
                display: shown,
                position: position,
                min: min,
                max: max,
                title: { display: true, text: title, color: textColor },
                ticks: { color: textColor },
                grid: { drawOnChartArea: position === "left", color: gridColor }
            };
        }

        var used = {};
        datasets.forEach(function (d) { used[d.yAxisID] = true; });

        if (chart) chart.destroy();

        chart = new Chart(canvas.getContext("2d"), {
            type: "line",
            data: { datasets: datasets },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: "nearest", intersect: false },
                scales: {
                    x: { type: "category", labels: labels, ticks: { color: textColor }, grid: { color: gridColor } },
                    y: axis("left", 0, 350, "Stats", true),
                    yMood: axis("right", 1, 10, "Mood / Stress / Energy / Sleep Quality", !!used.yMood),
                    yExercise: axis("right", 0, 120, "Exercise Minutes", !!used.yExercise),
                    ySleep: axis("right", 0, 16, "Sleep Hours", !!used.ySleep),
                    yProgress: axis("right", 0, 100, "Checklist %", !!used.yProgress)
                },
                plugins: {
                    legend: { display: true, labels: { boxWidth: 10, font: { size: 10 }, color: textColor } },
                    tooltip: { enabled: true }
                }
            }
        });
    }

    /* =========================================================
       EXCEL EXPORT
    ========================================================== */

    async function exportToExcel() {
        if (typeof ExcelJS === "undefined" || typeof saveAs === "undefined") {
            alert("Excel export libraries are not loaded. Check your internet connection.");
            return;
        }

        var workbook = new ExcelJS.Workbook();
        var sheet = workbook.addWorksheet("Daily Report");

        sheet.columns = [
            { width: 44 }, { width: 14 }, { width: 26 }, { width: 14 }, { width: 14 }, { width: 16 }, { width: 14 }
        ];

        sheet.mergeCells("A1:G1");
        sheet.getCell("A1").value = "Daily Graph Pro Report: " + fromISO(viewDay).toDateString();
        sheet.getCell("A1").font = { bold: true, size: 18 };
        sheet.getCell("A1").alignment = { horizontal: "center" };

        var row = 3;
        var canvas = document.getElementById("healthChart");
        if (canvas) {
            var imageId = workbook.addImage({ base64: canvas.toDataURL("image/png"), extension: "png" });
            sheet.addImage(imageId, { tl: { col: 0, row: row }, ext: { width: 900, height: 380 } });
            row += 24;
        }

        var stats = calculateDailyStats();
        sheet.getCell("A" + row).value = "Summary";
        sheet.getRow(row).font = { bold: true, size: 14 };
        row++;
        [
            ["Checklist completion", checklistPercentFor(viewDay) + "%"],
            ["Average glucose", stats ? stats.avg : "--"],
            ["High / Low", stats ? stats.max + " / " + stats.min : "--"],
            ["Time in range (70-180)", stats ? stats.timeInRange + "%" : "--"],
            ["Stability", stats ? stats.stability + "%" : "--"]
        ].forEach(function (pair) {
            sheet.getCell("A" + row).value = pair[0];
            sheet.getCell("B" + row).value = pair[1];
            row++;
        });

        row++;
        sheet.getCell("A" + row).value = "Completed Tasks";
        sheet.getCell("C" + row).value = "Symptoms Logged";
        sheet.getCell("E" + row).value = "Sleep Logged";
        sheet.getRow(row).font = { bold: true, size: 14 };
        row++;

        ["Task", "Time", "Symptom", "Time", "Hours", "Quality", "Time"].forEach(function (h, i) {
            sheet.getRow(row).getCell(i + 1).value = h;
        });
        sheet.getRow(row).font = { bold: true };
        row++;

        var tasks = entriesFor("task");
        var symptoms = entriesFor("symptom");
        var sleep = entriesFor("sleep");
        var rows = Math.max(tasks.length, symptoms.length, sleep.length, 1);

        for (var i = 0; i < rows; i++) {
            var r = sheet.getRow(row);
            if (tasks[i]) { r.getCell(1).value = tasks[i].text; r.getCell(2).value = tasks[i].time; }
            if (symptoms[i]) { r.getCell(3).value = symptoms[i].symptom; r.getCell(4).value = symptoms[i].time; }
            if (sleep[i]) {
                r.getCell(5).value = sleep[i].sleepHours || sleep[i].val;
                r.getCell(6).value = sleep[i].sleepQuality;
                r.getCell(7).value = sleep[i].time;
            }
            if (!tasks[i] && !symptoms[i] && !sleep[i]) {
                r.getCell(1).value = "No completed tasks.";
                r.getCell(3).value = "No symptoms logged.";
                r.getCell(5).value = "No sleep logged.";
            }
            row++;
        }

        // Every log entry for the day, one row each.
        var logSheet = workbook.addWorksheet("All Logs");
        logSheet.columns = [
            { header: "Time", key: "time", width: 10 },
            { header: "Type", key: "type", width: 14 },
            { header: "Entry", key: "entry", width: 48 }
        ];
        var all = [];
        Object.keys(formatters).forEach(function (type) {
            entriesFor(type).forEach(function (e) { all.push({ time: e.time, type: type, entry: formatters[type](e) }); });
        });
        entriesFor("symptom").forEach(function (e) { all.push({ time: e.time, type: "symptom", entry: e.symptom }); });
        tasks.forEach(function (e) { all.push({ time: e.time, type: "task", entry: e.text }); });
        all.sort(function (a, b) { return minutes(a.time) - minutes(b.time); });
        all.forEach(function (a) { logSheet.addRow(a); });
        logSheet.getRow(1).font = { bold: true };

        // The checklist itself.
        var listSheet = workbook.addWorksheet("Checklist");
        listSheet.columns = [
            { header: "Category", key: "category", width: 22 },
            { header: "Task", key: "text", width: 44 },
            { header: "Priority", key: "priority", width: 12 },
            { header: "Done today", key: "done", width: 12 }
        ];
        data.tasks.forEach(function (t) {
            listSheet.addRow({ category: t.category, text: t.text, priority: t.priority, done: t.completed ? "Yes" : "No" });
        });
        listSheet.getRow(1).font = { bold: true };

        sheet.eachRow(function (r) {
            r.eachCell(function (cell) { cell.alignment = { vertical: "middle", wrapText: true }; });
        });

        var buffer = await workbook.xlsx.writeBuffer();
        saveAs(new Blob([buffer]), "Daily_Graph_Pro_" + viewDay + ".xlsx");
    }

    // Small debugging/automation hook, like Daily Checklist Hub's.
    window.DailyGraphPro = {
        get data() { return data; },
        addTask: addTask,
        toggleTask: toggleTask,
        computeProgress: computeProgress,
        renderAll: renderAll
    };
})();
