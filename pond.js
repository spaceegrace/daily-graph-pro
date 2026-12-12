/* =========================================================
   PROGRESS POND (tab inside Daily Checklist Hub)
   Wellness + diabetes tracker: glucose, carbs, insulin, mood,
   sleep, stress, energy, symptoms, exercise, water and hops,
   all on one trend graph. Data stays in localStorage under
   "ProgressPond_V25", so data from the standalone Progress Pond
   app carries over on the same site.
========================================================== */

(function () {
    var pondData = {
        daily: [],
        history: [],
        moodLog: [],
        sugarLog: [],
        carbLog: [],
        waterLog: [],
        insulinLog: [],
        sleepLog: [],
        stressLog: [],
        energyLog: [],
        symptomLog: [],
        exerciseLog: [],
        analytics: [],
        waterCount: 0,
        streak: 0,
        lastStreakDate: null
    };

    var pondChart = null;
    var STORAGE_KEY = "ProgressPond_V25";
    var QUOTE_KEY = "ProgressPond_lastQuote";

    var moodScores = {
        Manic: 10,
        Happy: 9,
        Focused: 8,
        Calm: 7,
        Tired: 6,
        Confused: 5,
        Grumpy: 4,
        Angry: 3,
        Sad: 2,
        Crying: 1
    };

    var energyScores = {
        Exhausted: 1,
        Low: 3,
        Okay: 5,
        Good: 7,
        Energetic: 10
    };

    var stressScores = {
        Calm: 1,
        Mild: 3,
        Moderate: 5,
        High: 7,
        Extreme: 10
    };

    var sleepQualityScores = {
        Bad: 3,
        Good: 7,
        Great: 10
    };

    var moodEmojis = {
        Happy: "😊",
        Calm: "😌",
        Focused: "🧐",
        Tired: "😴",
        Grumpy: "😠",
        Confused: "😕",
        Angry: "😡",
        Sad: "😢",
        Crying: "😭",
        Manic: "🤪"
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

    document.addEventListener("DOMContentLoaded", function () {
        loadStorage();
        setMotivation();
        resetTimePicker();
        setupButtons();
        renderAll();
        document.dispatchEvent(new CustomEvent("pond:changed"));
    });

    function loadStorage() {
        var saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return;

        try {
            Object.assign(pondData, JSON.parse(saved));

            if (!pondData.sleepLog) pondData.sleepLog = [];
            if (!pondData.daily) pondData.daily = [];
            if (!pondData.history) pondData.history = [];
        } catch (e) {
            console.error("Load Error:", e);
        }
    }

    function saveAndRefresh() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(pondData));
        renderAll();
        // Let the Today tab refresh its Pond Averages, and cloud sync know there's a change.
        document.dispatchEvent(new CustomEvent("pond:changed"));
        document.dispatchEvent(new CustomEvent("pond:saved"));
    }

    // A different frog quote every time the app opens (never the same one twice in a row).
    function setMotivation() {
        var motivationText = document.getElementById("motivationText");
        if (!motivationText) return;

        var last = parseInt(localStorage.getItem(QUOTE_KEY), 10);
        var index = Math.floor(Math.random() * frogQuotes.length);

        if (frogQuotes.length > 1 && index === last) {
            index = (index + 1 + Math.floor(Math.random() * (frogQuotes.length - 1))) % frogQuotes.length;
        }

        try { localStorage.setItem(QUOTE_KEY, String(index)); } catch (e) { /* ignore */ }
        motivationText.textContent = frogQuotes[index];
    }

    /* ---------- Goals & units (set in the Settings tab; glucose is stored in mg/dL) ---------- */

    var DEFAULT_GOALS = { glucoseLow: 70, glucoseHigh: 180, unit: "mg/dL", water: 8, movement: 30, sleep: 7 };

    function goals() {
        var g = typeof window.getGoals === "function" ? window.getGoals() : {};
        return Object.assign({}, DEFAULT_GOALS, g || {});
    }

    function isMmol() { return goals().unit === "mmol/L"; }

    // mg/dL -> number in the chosen unit
    function toUnit(mg) {
        return isMmol() ? Math.round(mg / 18 * 10) / 10 : Math.round(mg);
    }

    function fmtG(mg, noUnit) {
        return toUnit(mg) + (noUnit ? "" : " " + goals().unit);
    }

    function inRangeMg(v) {
        var g = goals();
        return v >= g.glucoseLow && v <= g.glucoseHigh;
    }

    /* ---------- Which day is being logged / viewed ---------- */

    function getSelectedDay() {
        var el = document.getElementById("manualDateInput");
        var today = todayKey();
        var v = el && el.value ? el.value : today;
        return v > today ? today : v;
    }

    function isViewingToday() { return getSelectedDay() === todayKey(); }

    // The selected day's entries (the Progress Pond tab shows one day at a time).
    function V() {
        var d = getSelectedDay();
        return logsBetween(d, d);
    }

    var lastId = 0;
    function nextId() {
        var id = Date.now();
        if (id <= lastId) id = lastId + 1;
        lastId = id;
        return id;
    }

    function escapeHtml(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
        });
    }

    function isDarkMode() {
        return document.body.classList.contains("dark-mode");
    }

    function setupButtons() {
        setClick("addDailyBtn", addHop);
        setClick("addSugarBtn", addSugar);
        setClick("addCarbBtn", addCarb);
        setClick("addInsulinBtn", addInsulin);
        setClick("addSleepBtn", addSleep);
        setClick("resetPondBtn", clearDayKeepGoals);
        setClick("clearHistoryBtn", resetDayEverything);
        setClick("clearWaterBtn", clearWater);
        setClick("resetTimeBtn", resetTimePicker);
        setClick("exportExcelBtn", exportGoalsToExcel);

        setClick("historyToggle", function () {
            var footer = document.getElementById("historyFooter");
            var toggle = document.getElementById("historyToggle");
            if (!footer) return;
            var collapsed = footer.classList.toggle("collapsed");
            if (toggle) {
                toggle.setAttribute("aria-expanded", String(!collapsed));
                toggle.textContent = collapsed ? "Show \u25BC" : "Hide \u25B2";
            }
        });

        // Redraw the graph in the right colors when dark mode changes.
        var darkToggle = document.getElementById("darkModeToggle");
        if (darkToggle) darkToggle.addEventListener("change", renderChart);

        // Enter in the hop box adds the hop.
        var hopInput = document.getElementById("dailyInput");
        if (hopInput) {
            hopInput.addEventListener("keydown", function (e) {
                if (e.key === "Enter") { e.preventDefault(); addHop(); }
            });
        }

        // Pick up changes made in another browser tab.
        window.addEventListener("storage", function (e) {
            if (e.key !== STORAGE_KEY) return;
            loadStorage();
            renderAll();
            document.dispatchEvent(new CustomEvent("pond:changed"));
        });

        setClick("bannerClose", function () {
            var bar = document.getElementById("motivationBar");
            if (bar) bar.style.display = "none";
        });

        document.querySelectorAll(".mood-btn").forEach(function (btn) {
            btn.addEventListener("click", function () {
                var mood = btn.getAttribute("data-mood");

                addLog("moodLog", {
                    type: "mood",
                    val: mood,
                    icon: moodEmojis[mood],
                    fullDate: currentFullDate(getSelectedTime())
                });
            });
        });

        // Droplets show the selected day's glasses; they start empty each new day.
        var drops = document.querySelector(".droplet-container");
        if (drops) {
            drops.addEventListener("click", function (e) {
                var btn = e.target.closest(".drop-btn");
                if (!btn) return;
                setGlasses(Number(btn.dataset.index) + 1 === glassesFor(getSelectedDay()) ? Number(btn.dataset.index) : Number(btn.dataset.index) + 1);
            });
        }

        // Changing the day shows that day's entries (and new entries go to it).
        var dateInput = document.getElementById("manualDateInput");
        if (dateInput) dateInput.addEventListener("change", function () {
            if (!dateInput.value || dateInput.value > todayKey()) dateInput.value = todayKey();
            renderAll();
        });

        // New day while the app is open: show today.
        var lastSeen = todayKey();
        setInterval(function () {
            var t = todayKey();
            if (t === lastSeen) return;
            if (dateInput && dateInput.value === lastSeen) dateInput.value = t;
            if (dateInput) dateInput.max = t;
            lastSeen = t;
            syncTodayWater();
            saveAndRefresh();
        }, 30000);
    }

    // Glasses of water logged on a day (the highest droplet tapped).
    function glassesFor(dayKey) {
        return pondData.waterLog.reduce(function (m, w) {
            return entryDayKey(w) === dayKey ? Math.max(m, Number(w.val) || 0) : m;
        }, 0);
    }

    function syncTodayWater() {
        pondData.waterCount = glassesFor(todayKey());
    }

    // Tap droplet n to fill up to n glasses; tap the last full one to empty it.
    function setGlasses(n) {
        var day = getSelectedDay();
        var current = glassesFor(day);
        if (n > current) {
            addLog("waterLog", { type: "water", val: n, icon: "💧", fullDate: currentFullDate(getSelectedTime()) });
            return;
        }
        pondData.waterLog = pondData.waterLog.filter(function (w) {
            return !(entryDayKey(w) === day && Number(w.val) > n);
        });
        if (n > 0 && glassesFor(day) < n) {
            addLog("waterLog", { type: "water", val: n, icon: "💧", fullDate: currentFullDate(getSelectedTime()) });
            return;
        }
        syncTodayWater();
        saveAndRefresh();
    }

    function setClick(id, fn) {
        var el = document.getElementById(id);
        if (el) el.addEventListener("click", fn);
    }

    function getSelectedTime() {
        var timeInput = document.getElementById("manualTimeInput");
        return timeInput ? timeInput.value : null;
    }

    function resetTimePicker() {
        var timeInput = document.getElementById("manualTimeInput");
        var dateInput = document.getElementById("manualDateInput");
        if (dateInput) {
            dateInput.value = todayKey();
            dateInput.max = todayKey();
        }
        if (!timeInput) return;

        var now = new Date();

        timeInput.value =
            String(now.getHours()).padStart(2, "0") +
            ":" +
            String(now.getMinutes()).padStart(2, "0");
    }

    function currentFullDate(manualTime) {
        var now = new Date();

        var timeStr =
            manualTime ||
            now.toLocaleTimeString("en-GB", {
                hour: "2-digit",
                minute: "2-digit",
                hour12: false
            });

        var parts = getSelectedDay().split("-").map(Number);
        var day = new Date(parts[0], parts[1] - 1, parts[2]);

        return (
            day.toLocaleDateString([], {
                month: "short",
                day: "numeric"
            }) +
            " @ " +
            timeStr
        );
    }

    function getTime(fullDate) {
        if (!fullDate || fullDate.indexOf("@") === -1) return "00:00";
        return fullDate.split("@")[1].trim();
    }

    function timeToMinutes(fullDate) {
        var time = getTime(fullDate);
        var parts = time.split(":");

        var hours = parseInt(parts[0], 10) || 0;
        var minutes = parseInt(parts[1], 10) || 0;

        return hours * 60 + minutes;
    }

    function sortByLoggedTime(arr) {
        return arr.slice().sort(function (a, b) {
            return timeToMinutes(a.fullDate) - timeToMinutes(b.fullDate);
        });
    }

    function addLog(logArray, payload) {
        if (!pondData[logArray]) pondData[logArray] = [];

        pondData[logArray].push({
            id: nextId(),
            day: getSelectedDay(),
            type: payload.type || "",
            val: payload.val,
            icon: payload.icon,
            color: payload.color,
            score: payload.score,
            symptom: payload.symptom,
            exerciseType: payload.exerciseType,
            duration: payload.duration,
            intensity: payload.intensity,
            sleepHours: payload.sleepHours,
            sleepQuality: payload.sleepQuality,
            fullDate: payload.fullDate
        });

        if (logArray === "waterLog") syncTodayWater();
        saveAndRefresh();
    }

    function addHop() {
        var input = document.getElementById("dailyInput");
        var priority = document.getElementById("priorityInput");

        if (!input || !input.value.trim()) return;

        pondData.daily.push({
            id: nextId(),
            text: input.value.trim(),
            priority: priority ? priority.value : "Medium"
        });

        input.value = "";
        saveAndRefresh();
    }

    window.toggleHop = function (id) {
        var idx = pondData.daily.findIndex(function (g) {
            return g.id === id;
        });

        if (idx > -1) {
            var item = pondData.daily.splice(idx, 1)[0];

            pondData.history.push({
                id: nextId(),
                day: getSelectedDay(),
                text: "[" + item.priority + "] " + item.text,
                fullDate: currentFullDate(getSelectedTime())
            });

            saveAndRefresh();
        }
    };

    window.deleteHop = function (id) {
        pondData.daily = pondData.daily.filter(function (g) {
            return g.id !== id;
        });

        saveAndRefresh();
    };

    function addSugar() {
        var input = document.getElementById("sugarInput");
        if (!input) return;

        var entered = parseFloat(input.value);
        if (!entered || entered <= 0) return;
        // Stored in mg/dL; mmol/L readings are converted.
        var val = isMmol() ? Math.round(entered * 18) : Math.round(entered);
        var g = goals();

        addLog("sugarLog", {
            type: "sugar",
            val: val,
            color:
                val < g.glucoseLow || val > 250
                    ? "#ff4d4d"
                    : val > g.glucoseHigh
                    ? "#ffa500"
                    : "#2d5a27",
            fullDate: currentFullDate(getSelectedTime())
        });

        input.value = "";
    }

    function addCarb() {
        var input = document.getElementById("carbInput");
        if (!input) return;

        var val = parseInt(input.value, 10);
        if (!val) return;

        addLog("carbLog", {
            type: "carb",
            val: val,
            fullDate: currentFullDate(getSelectedTime())
        });

        input.value = "";
    }

    function addInsulin() {
        var input = document.getElementById("insulinInput");
        if (!input) return;

        var val = parseFloat(input.value);
        if (!val) return;

        addLog("insulinLog", {
            type: "insulin",
            val: val,
            fullDate: currentFullDate(getSelectedTime())
        });

        input.value = "";
    }

    function addSleep() {
        var hoursInput = document.getElementById("sleepHoursInput");
        var qualityInput = document.getElementById("sleepQualityInput");

        var hours = hoursInput ? parseFloat(hoursInput.value) : 0;
        var quality = qualityInput ? qualityInput.value : "";

        if (!hours || hours <= 0) {
            alert("Please enter how many hours you slept.");
            return;
        }

        if (!quality) {
            alert("Please choose sleep quality: Bad, Good, or Great.");
            return;
        }

        addLog("sleepLog", {
            type: "sleep",
            val: hours,
            sleepHours: hours,
            sleepQuality: quality,
            score: sleepQualityScores[quality] || 5,
            fullDate: currentFullDate(getSelectedTime())
        });

        hoursInput.value = "";
        if (qualityInput) qualityInput.value = "";
    }

    window.addSleepFromInput = function (quality) {
        var hoursInput = document.getElementById("sleepHoursInput");
        var hours = hoursInput ? parseFloat(hoursInput.value) : 0;

        if (!hours || hours <= 0) {
            alert("Please enter how many hours you slept.");
            return;
        }

        addLog("sleepLog", {
            type: "sleep",
            val: hours,
            sleepHours: hours,
            sleepQuality: quality,
            score: sleepQualityScores[quality] || 5,
            fullDate: currentFullDate(getSelectedTime())
        });

        hoursInput.value = "";
    };

    window.addStress = function (level) {
        addLog("stressLog", {
            type: "stress",
            val: level,
            score: stressScores[level],
            fullDate: currentFullDate(getSelectedTime())
        });
    };

    window.addEnergy = function (level) {
        addLog("energyLog", {
            type: "energy",
            val: level,
            score: energyScores[level],
            fullDate: currentFullDate(getSelectedTime())
        });
    };

    window.addSymptom = function (symptom) {
        addLog("symptomLog", {
            type: "symptom",
            symptom: symptom,
            fullDate: currentFullDate(getSelectedTime())
        });
    };

    window.addExerciseFromInput = function (type, intensity) {
        var input = document.getElementById("exerciseMinutesInput");
        var minutes = input ? parseInt(input.value, 10) : 0;

        if (!minutes || minutes < 1) {
            alert("Please enter exercise minutes first.");
            return;
        }

        addLog("exerciseLog", {
            type: "exercise",
            exerciseType: type,
            duration: minutes,
            intensity: intensity,
            fullDate: currentFullDate(getSelectedTime())
        });

        input.value = "";
    };

    function dayLabel() {
        return isViewingToday() ? "today" : shortDayLabel(getSelectedDay());
    }

    function removeDayEntries(names) {
        var day = getSelectedDay();
        names.forEach(function (name) {
            pondData[name] = (pondData[name] || []).filter(function (e) { return entryDayKey(e) !== day; });
        });
        syncTodayWater();
    }

    function clearWater() {
        removeDayEntries(["waterLog"]);
        saveAndRefresh();
    }

    // "Clear Day": the selected day's tracker entries and completed hops (open hops stay).
    function clearDayKeepGoals() {
        if (!confirm("Clear " + dayLabel() + "'s logs and completed hops? Your open hops will stay.")) return;
        removeDayEntries(TRACKER_LOGS.concat(["history"]));
        saveAndRefresh();
    }

    // "Reset All": the selected day's entries, its completed hops and all open hops. Other days are kept.
    function resetDayEverything() {
        if (!confirm("Reset " + dayLabel() + "? This clears that day's tracker data and completed hops, plus all open hops. Other days are kept.")) return;
        removeDayEntries(TRACKER_LOGS.concat(["history"]));
        pondData.daily = [];
        resetTimePicker();
        saveAndRefresh();
    }

    function clearEverything() {
        if (!confirm("Delete ALL Progress Pond data permanently?")) return;

        localStorage.removeItem(STORAGE_KEY);
        location.reload();
    }

    window.deleteLogItem = function (type, id) {
        if (!confirm("Delete entry?")) return;

        var map = {
            mood: "moodLog",
            sugar: "sugarLog",
            carb: "carbLog",
            insulin: "insulinLog",
            sleep: "sleepLog",
            water: "waterLog",
            stress: "stressLog",
            energy: "energyLog",
            symptom: "symptomLog",
            exercise: "exerciseLog",
            hop: "history"
        };

        if (map[type]) {
            pondData[map[type]] = pondData[map[type]].filter(function (item) {
                return item.id !== id;
            });
        }

        saveAndRefresh();
    };

    // Minutes since the epoch for an entry's logged day + time, so readings
    // from different days (week/month views) sort and space out correctly.
    function entryAbsoluteMinutes(entry) {
        var parts = entryDayKey(entry).split("-");
        var dayMs = parts.length === 3
            ? Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]))
            : 0;
        return (isNaN(dayMs) ? 0 : dayMs / 60000) + timeToMinutes(entry.fullDate);
    }

    // Shortest/longest time a pair of readings is treated as spanning.
    // The floor stops two readings logged at the same minute from counting
    // as an infinitely fast change; the cap stops a long unlogged gap
    // (e.g. overnight) from making a big swing look gentle.
    var STABILITY_MIN_GAP = 15;
    var STABILITY_MAX_GAP = 6 * 60;

    // 100 minus the average rate of change in mg/dL per hour, weighted by time:
    // a 40 mg/dL change over 4 hours costs far less than one over 15 minutes.
    function calculateStabilityScore(sugarLog) {
        var sortedSugar = (sugarLog || pondData.sugarLog)
            .map(function (s) { return { val: Number(s.val), at: entryAbsoluteMinutes(s) }; })
            .sort(function (a, b) { return a.at - b.at; });

        if (sortedSugar.length < 2) return 100;

        var totalVariation = 0;
        var totalMinutes = 0;

        for (var i = 1; i < sortedSugar.length; i++) {
            var gap = sortedSugar[i].at - sortedSugar[i - 1].at;
            totalVariation += Math.abs(sortedSugar[i].val - sortedSugar[i - 1].val);
            totalMinutes += Math.min(STABILITY_MAX_GAP, Math.max(STABILITY_MIN_GAP, gap));
        }

        var ratePerHour = totalVariation / totalMinutes * 60;

        return Math.max(0, Math.round(100 - ratePerHour));
    }

    function calculateDailyStats(sugarLog) {
        sugarLog = sugarLog || pondData.sugarLog;
        var sugars = sugarLog.map(function (s) {
            return s.val;
        });

        if (!sugars.length) return null;

        var avg =
            sugars.reduce(function (a, b) {
                return a + b;
            }, 0) / sugars.length;

        return {
            avg: Math.round(avg),
            max: Math.max.apply(null, sugars),
            min: Math.min.apply(null, sugars),
            stability: calculateStabilityScore(sugarLog)
        };
    }

   function average(list, getter) {
    if (!list || !list.length) return null;

    var total = 0;
    var count = 0;

    list.forEach(function (item) {
        var value = getter(item);

        if (value !== null && value !== undefined && !isNaN(value)) {
            total += Number(value);
            count++;
        }
    });

    return count ? total / count : null;
}

function getClosestEntryByTime(targetEntry, log, maxMinuteGap) {
    if (!targetEntry || !log || !log.length) return null;

    var targetMinutes = timeToMinutes(targetEntry.fullDate);
    var closest = null;
    var closestGap = Infinity;

    log.forEach(function (entry) {
        var gap = Math.abs(timeToMinutes(entry.fullDate) - targetMinutes);

        if (gap < closestGap && gap <= maxMinuteGap) {
            closest = entry;
            closestGap = gap;
        }
    });

    return closest;
}

function generateHealthInsights() {
    var insights = [];

    var view = V();
    var g = goals();
    var sortedSugar = sortByLoggedTime(view.sugarLog);
    var sortedMood = sortByLoggedTime(view.moodLog);
    var sortedSleep = sortByLoggedTime(view.sleepLog);
    var sortedStress = sortByLoggedTime(view.stressLog);
    var sortedEnergy = sortByLoggedTime(view.energyLog);
    var sortedExercise = sortByLoggedTime(view.exerciseLog);

    var stats = view.sugarLog.length ? calculateDailyStats(view.sugarLog) : null;

   if (!stats) {
       if (
           sortedMood.length ||
           sortedSleep.length ||
           sortedStress.length ||
           sortedEnergy.length ||
           sortedExercise.length ||
           view.symptomLog.length
       ) {
           insights.push("You have health data logged. Add glucose readings too if you want blood sugar pattern insights.");
       } else {
           insights.push("Log more data to unlock gentle pattern insights 🌸");
       }

       return insights;
   }

    if (stats.max > g.glucoseHigh) {
        insights.push(
            "Higher glucose appeared today. Compare nearby carbs, stress, sleep, or symptoms."
        );
    }

    if (stats.min < g.glucoseLow) {
        insights.push(
            "A lower glucose reading appeared today. It may help to compare it with meals, insulin, or energy."
        );
    }

    if (stats.stability >= 85) {
        insights.push(
            "Your glucose looked fairly steady today 🌿"
        );
    }

    if (stats.stability <= 50) {
        insights.push(
            "Your glucose changed a lot today. Time-based patterns may help explain why."
        );
    }

    if (sortedSleep.length && sortedSugar.length) {
        var lowSleep = sortedSleep.filter(function (s) {
            return (s.sleepHours || s.val) < g.sleep;
        });

        if (lowSleep.length) {
            insights.push(
                "Lower sleep may be affecting glucose or energy."
            );
        }
    }

    if (sortedStress.length >= 2) {
        insights.push(
            "Stress patterns were logged today. Compare them with glucose and symptoms."
        );
    }

    if (sortedExercise.length > 0) {
        var totalExercise = sortedExercise.reduce(function (sum, ex) {
            return sum + (Number(ex.duration) || 0);
        }, 0);

        insights.push(
            "You logged " + totalExercise + " minutes of movement today 💙"
        );
    }

    if (sortedEnergy.length && sortedSleep.length) {
        var avgSleep = average(sortedSleep, function (s) {
            return s.score || 5;
        });

        var avgEnergy = average(sortedEnergy, function (e) {
            return e.score || 5;
        });

        if (avgSleep >= 7 && avgEnergy >= 6) {
            insights.push(
                "Better sleep quality may be supporting your energy."
            );
        }
    }

    var pattern = timeOfDayPattern(view.sugarLog);
    if (pattern) insights.push(pattern);

    if (view.symptomLog.length >= 2) {
        insights.push(
            "Multiple symptoms were logged today. Over time this may reveal useful body patterns."
        );
    }

    if (!insights.length) {
        insights.push(
            "No strong patterns yet — keep logging gently ✨"
        );
    }

    return insights.slice(0, 5);
}

function renderInsightPanel() {
    var insightBox = document.getElementById("healthInsights");

    if (!insightBox) return;

    var insights = generateHealthInsights();

    insightBox.innerHTML =
        "<h3>🌸 Gentle Pattern Insights</h3>" +
        "<ul>" +
        insights
            .map(function (item) {
                return "<li>" + item + "</li>";
            })
            .join("") +
        "</ul>";
}

    async function exportGoalsToExcel() {
        if (typeof ExcelJS === "undefined" || typeof saveAs === "undefined") {
            alert("Excel export libraries are not loaded.");
            return;
        }

        var workbook = new ExcelJS.Workbook();
        var worksheet = workbook.addWorksheet("Goal + Symptom History");

        worksheet.columns = [
            { header: "Completed Goal", key: "goal", width: 50 },
            { header: "Goal Time", key: "goalTime", width: 24 },
            { header: "Symptom", key: "symptom", width: 30 },
            { header: "Symptom Time", key: "symptomTime", width: 24 },
            { header: "Sleep Hours", key: "sleepHours", width: 18 },
            { header: "Sleep Quality", key: "sleepQuality", width: 18 },
            { header: "Sleep Time", key: "sleepTime", width: 24 }
        ];

        worksheet.mergeCells("A1:G1");
        worksheet.getCell("A1").value = "Progress Pond Daily Report";
        worksheet.getCell("A1").font = { bold: true, size: 18 };
        worksheet.getCell("A1").alignment = { horizontal: "center" };

        var currentRow = 3;
        var canvas = document.getElementById("healthChart");

        if (canvas) {
            var imageId = workbook.addImage({
                base64: canvas.toDataURL("image/png"),
                extension: "png"
            });

            worksheet.addImage(imageId, {
                tl: { col: 0, row: currentRow },
                ext: { width: 900, height: 380 }
            });

            currentRow += 24;
        }

        worksheet.getCell("A" + currentRow).value = "Completed Goals";
        worksheet.getCell("C" + currentRow).value = "Symptoms Logged";
        worksheet.getCell("E" + currentRow).value = "Sleep Logged";
        worksheet.getRow(currentRow).font = { bold: true, size: 14 };

        currentRow++;

        worksheet.getCell("A" + currentRow).value = "Goal";
        worksheet.getCell("B" + currentRow).value = "Completed Time";
        worksheet.getCell("C" + currentRow).value = "Symptom";
        worksheet.getCell("D" + currentRow).value = "Logged Time";
        worksheet.getCell("E" + currentRow).value = "Sleep Hours";
        worksheet.getCell("F" + currentRow).value = "Sleep Quality";
        worksheet.getCell("G" + currentRow).value = "Sleep Time";
        worksheet.getRow(currentRow).font = { bold: true };

        currentRow++;

        var view = V();
        var goals = view.history.slice().reverse();
        var symptoms = view.symptomLog.slice().reverse();
        var sleep = view.sleepLog.slice().reverse();

        var maxRows = Math.max(goals.length, symptoms.length, sleep.length, 1);

        for (var i = 0; i < maxRows; i++) {
            if (goals[i]) {
                worksheet.getCell("A" + currentRow).value = goals[i].text;
                worksheet.getCell("B" + currentRow).value = goals[i].fullDate;
            }

            if (symptoms[i]) {
                worksheet.getCell("C" + currentRow).value = symptoms[i].symptom;
                worksheet.getCell("D" + currentRow).value = symptoms[i].fullDate;
            }

            if (sleep[i]) {
                worksheet.getCell("E" + currentRow).value = sleep[i].sleepHours || sleep[i].val;
                worksheet.getCell("F" + currentRow).value = sleep[i].sleepQuality;
                worksheet.getCell("G" + currentRow).value = sleep[i].fullDate;
            }

            if (!goals[i] && !symptoms[i] && !sleep[i]) {
                worksheet.getCell("A" + currentRow).value = "No completed goals yet.";
                worksheet.getCell("C" + currentRow).value = "No symptoms logged yet.";
                worksheet.getCell("E" + currentRow).value = "No sleep logged yet.";
            }

            currentRow++;
        }

        worksheet.eachRow(function (row) {
            row.eachCell(function (cell) {
                cell.alignment = {
                    vertical: "middle",
                    wrapText: true
                };
            });
        });

        var buffer = await workbook.xlsx.writeBuffer();

        saveAs(
            new Blob([buffer]),
            "Progress_Pond_Report_" + getSelectedDay() + ".xlsx"
        );
    }

   function renderAll() {
       renderBasicUI();
       renderTasks();
       renderAnalytics();
       renderHistory();
       renderChart();
       renderInsightPanel();
   }

    function renderBasicUI() {
        var day = getSelectedDay();
        var parts = day.split("-").map(Number);
        var label = new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric"
        });

        var currentDate = document.getElementById("currentDate");
        if (currentDate) currentDate.textContent = label;

        var note = document.getElementById("pastDayNote");
        if (note) {
            note.hidden = isViewingToday();
            note.textContent = "📅 Viewing " + label + ". New entries are saved to this day.";
        }

        var sugarInput = document.getElementById("sugarInput");
        if (sugarInput) {
            sugarInput.placeholder = goals().unit;
            sugarInput.step = isMmol() ? "0.1" : "1";
            sugarInput.setAttribute("aria-label", "Glucose in " + goals().unit);
        }

        var goal = Math.max(1, Math.min(16, Number(goals().water) || 8));
        var glasses = glassesFor(day);
        var drops = document.querySelector(".droplet-container");
        if (drops) {
            var html = "";
            for (var i = 0; i < Math.max(goal, glasses); i++) {
                html += '<button class="drop-btn' + (i < glasses ? " active" : "") + '" type="button" data-index="' + i +
                    '" aria-label="Glass ' + (i + 1) + '" aria-pressed="' + (i < glasses) + '">💧</button>';
            }
            drops.innerHTML = html;
        }

        var waterText = document.getElementById("waterCountText");
        if (waterText) waterText.textContent = glasses + " / " + goal;
    }

    function renderTasks() {
        var dailyList = document.getElementById("dailyList");
        if (!dailyList) return;

        var listHtml = "";

        var priorityRank = { High: 0, Medium: 1, Low: 2 };
        var priorityIcon = { High: "🔥", Medium: "🌿", Low: "🌱" };

        pondData.daily
            .slice()
            .sort(function (a, b) {
                return (priorityRank[a.priority] || 1) - (priorityRank[b.priority] || 1);
            })
            .forEach(function (g) {
                listHtml +=
                    '<li class="task-item">' +
                    '<input type="checkbox" aria-label="Complete hop: ' + escapeHtml(g.text) + '" onchange="toggleHop(' + Number(g.id) + ')">' +
                    '<span class="task-text">' +
                    escapeHtml(g.text) +
                    '</span><small class="task-meta">' +
                    (priorityIcon[g.priority] || "") + " " + escapeHtml(g.priority) +
                    "</small>" +
                    '<button class="btn tiny danger" type="button" aria-label="Delete hop" onclick="deleteHop(' +
                    Number(g.id) +
                    ')">×</button>' +
                    "</li>";
            });

        dailyList.innerHTML = listHtml || '<li class="muted small">No active hops yet. Add one above.</li>';

        // Progress for the selected day: hops done that day vs. still open (open ones only count today).
        var doneToday = V().history.length;
        var open = isViewingToday() ? pondData.daily.length : 0;
        var total = open + doneToday;
        var percent = total ? Math.round((doneToday / total) * 100) : 0;

        var progress = document.getElementById("dailyProgress");
        var progressText = document.getElementById("dailyProgressText");

        if (progress) progress.style.width = percent + "%";
        if (progressText) progressText.textContent = percent + "%";
    }

    function renderAnalytics() {
        var view = V();
        var stats = view.sugarLog.length ? calculateDailyStats(view.sugarLog) : null;
        var panel = document.getElementById("analyticsPanel");

        if (!panel) return;

        if (!stats) {
            panel.innerHTML =
                "<div>📊 Avg: --</div>" +
                "<div>⬆️ High: --</div>" +
                "<div>⬇️ Low: --</div>" +
                "<div>🌊 Stability: --</div>";
            return;
        }

        panel.innerHTML =
            "<div>📊 Avg: " +
            fmtG(stats.avg) +
            "</div>" +
            "<div>⬆️ High: " +
            fmtG(stats.max, true) +
            "</div>" +
            "<div>⬇️ Low: " +
            fmtG(stats.min, true) +
            "</div>" +
            "<div>🌊 Stability: " +
            stats.stability +
            "%</div>";
    }

       function renderHistory() {
       var view = V();
       var hopHistory = document.getElementById("dailyHistoryList");

       if (hopHistory) {
           var hopHtml = "";
   
           view.history
               .slice()
               .reverse()
               .slice(0, 40)
               .forEach(function (h) {
                   hopHtml +=
                       '<div class="history-item">' +
                       "<div>🌿 " +
                       escapeHtml(h.text) +
                       "<small>" +
                       escapeHtml(h.fullDate) +
                       "</small></div>" +
                       '<button type="button" aria-label="Delete" onclick="deleteLogItem(\'hop\', ' +
                       Number(h.id) +
                       ')">×</button>' +
                       "</div>";
               });   

           hopHistory.innerHTML = hopHtml || '<p class="muted small">No hops completed on this day yet.</p>';
       }

       var combined = [];

       function pushItems(log, formatter, type) {
           log.forEach(function (item) {
               combined.push({
                   id: item.id,
                   fullDate: item.fullDate,
                   display: formatter(item),
                   logType: type
               });
           });
       }

       pushItems(view.moodLog, function (m) {
           return (m.icon || "") + " " + m.val;
       }, "mood");

       // CGM readings (every 5 minutes) are on the graph, not listed one by one.
       pushItems(view.sugarLog.filter(function (s) { return !s.cgm; }), function (s) {
           return "🩸 " + fmtG(s.val);
       }, "sugar");

       pushItems(view.carbLog, function (c) {
           return "🥣 " + c.val + "g carbs";
       }, "carb");

       pushItems(view.insulinLog, function (i) {
           return "💉 " + i.val + " units";
       }, "insulin");

       pushItems(view.sleepLog, function (sl) {
           return "😴 Sleep: " + (sl.sleepHours || sl.val) + " hrs, " + sl.sleepQuality;
       }, "sleep");

       pushItems(view.waterLog, function (w) {
           return "💧 Water #" + w.val;
       }, "water");

       pushItems(view.stressLog, function (s) {
           return "🧠 Stress: " + s.val;
       }, "stress");

       pushItems(view.energyLog, function (e) {
           return "⚡ Energy: " + e.val;
       }, "energy");

       pushItems(view.exerciseLog, function (ex) {
           return "🏃 " + ex.exerciseType + " (" + ex.duration + " min, " + ex.intensity + ")";
       }, "exercise");

       combined.sort(function (a, b) {
           return b.id - a.id;
       });

       var tracker = document.getElementById("moodHistoryList");

       if (tracker) {
           var trackerHtml = "";

           combined.slice(0, 50).forEach(function (item) {
               trackerHtml +=
                   '<div class="history-item">' +
                   "<div>" +
                   escapeHtml(item.display) +
                   "<small>" +
                   escapeHtml(item.fullDate) +
                   "</small></div>" +
                   '<button type="button" aria-label="Delete" onclick="deleteLogItem(\'' +
                   item.logType +
                   "', " +
                   Number(item.id) +
                   ')">×</button>' +
                   "</div>";
           });

           tracker.innerHTML = trackerHtml || '<p class="muted small">Nothing logged on this day yet.</p>';
       }

       var symptomHistory = document.getElementById("symptomHistoryList");

       if (symptomHistory) {
           var symptomHtml = "";

           view.symptomLog
               .slice()
               .reverse()
               .slice(0, 50)
               .forEach(function (sym) {
                   symptomHtml +=
                       '<div class="history-item">' +
                       "<div>🩺 " +
                       escapeHtml(sym.symptom) +
                       "<small>" +
                       escapeHtml(sym.fullDate) +
                       "</small></div>" +
                       '<button type="button" aria-label="Delete" onclick="deleteLogItem(\'symptom\', ' +
                       Number(sym.id) +
                       ')">×</button>' +
                       "</div>";
               });

           symptomHistory.innerHTML = symptomHtml || '<p class="muted small">No symptoms logged on this day.</p>';
       }
   }

    function applyChartTheme(dark) {
        Chart.defaults.color = dark ? "#ffe6f1" : "#4a2c3d";
        Chart.defaults.borderColor = dark ? "rgba(255, 230, 241, 0.12)" : "rgba(214, 51, 127, 0.10)";
        Chart.defaults.font.family = '"Nunito", system-ui, sans-serif';
    }

    function renderChart() {
        var canvas = document.getElementById("healthChart");

        if (!canvas || typeof Chart === "undefined") return;

        if (pondChart) pondChart.destroy();
        applyChartTheme(isDarkMode());
        pondChart = new Chart(canvas.getContext("2d"), buildChartConfig(V(), false));
        canvas._makeConfig = function () { return buildChartConfig(V(), false); };
        var dateText = (document.getElementById("currentDate") || {}).textContent;
        canvas._popoutTitle = "Pond Trends" + (dateText ? " · " + dateText : "");
        enableChartZoom(canvas);
    }

    /* ---------- Graph zoom (like zooming into a picture) ----------
       The page itself can't be zoomed (see index.html / styles.css), but each graph can,
       like a magnifying glass over the whole graph: lines, axes, labels and legend.
       Pinch in or out, or use the 🔍 buttons; drag to look around when zoomed in;
       zoom out below 100% (down to 10%) to see everything smaller, still filling the box;
       double-tap zooms in there, or back to 100% if zoomed. On a computer, Ctrl +
       scroll or a trackpad pinch zooms and dragging moves. When not zoomed, one finger
       scrolls the page as usual. The canvas sits in a .zoom-stage that gets a CSS
       transform; the chart is redrawn at a higher resolution so it stays sharp. */
    // How close (in graph pixels at 100%) a tap must be to a point to select it.
    var POINT_HIT = 14;
    var ZOOM_MIN = 0.1, ZOOM_MAX = 5;
    // The levels the 🔍 buttons step through.
    var ZOOM_STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5];

    function enableChartZoom(canvas, opts) {
        var stage = canvas.parentElement;
        var holder = stage && stage.parentElement;
        if (!stage || !holder || !stage.classList.contains("zoom-stage")) return;
        if (stage._zoom) { stage._zoom.sharpen(); return; } // new chart, same canvas: keep the zoom

        var z = { s: 1, x: 0, y: 0 };
        var sharpenTimer = null;

        // Toolbar under the graph: zoom out, zoom level, zoom in, reset.
        var bar = document.createElement("div");
        bar.className = "zoom-bar";
        bar.innerHTML =
            '<button type="button" class="zoom-btn" data-z="out" aria-label="Zoom out of the graph">🔍➖</button>' +
            '<span class="zoom-level" aria-live="polite">100%</span>' +
            '<button type="button" class="zoom-btn" data-z="in" aria-label="Zoom into the graph">🔍➕</button>' +
            '<button type="button" class="zoom-btn zoom-reset-btn" data-z="reset" hidden>Reset</button>' +
            (opts && opts.noPopout ? "" : '<button type="button" class="zoom-btn" data-z="popout" aria-label="Pop out the graph to full screen">⤢ Pop out</button>');
        holder.insertAdjacentElement("afterend", bar);
        var level = bar.querySelector(".zoom-level");
        var resetBtn = bar.querySelector("[data-z=reset]");
        var inBtn = bar.querySelector("[data-z=in]"), outBtn = bar.querySelector("[data-z=out]");
        // Next level up or down from the current zoom (pinching can land between levels).
        function step(dir) {
            var i;
            if (dir > 0) { for (i = 0; i < ZOOM_STEPS.length; i++) if (ZOOM_STEPS[i] > z.s + 0.001) return ZOOM_STEPS[i]; return ZOOM_MAX; }
            for (i = ZOOM_STEPS.length - 1; i >= 0; i--) if (ZOOM_STEPS[i] < z.s - 0.001) return ZOOM_STEPS[i];
            return ZOOM_MIN;
        }

        function size() { return { w: holder.clientWidth, h: holder.clientHeight }; }
        function apply() {
            var d = size();
            z.s = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z.s));
            if (z.s < 1) {
                // Zoomed out: the graph is drawn on a bigger sheet (box size / zoom) and shrunk
                // to fit, so it still fills the whole box: everything in it gets proportionally
                // smaller, with more room around it, instead of becoming a small square.
                z.x = 0;
                z.y = 0;
            } else {
                // Zoomed in: keep the graph covering the box, no empty space at the edges.
                z.x = Math.min(0, Math.max(d.w - d.w * z.s, z.x));
                z.y = Math.min(0, Math.max(d.h - d.h * z.s, z.y));
            }
            var normal = Math.abs(z.s - 1) < 0.001;
            stage.style.width = z.s < 1 ? d.w / z.s + "px" : "";
            stage.style.height = z.s < 1 ? d.h / z.s + "px" : "";
            stage.style.transform = normal ? "" : "translate(" + z.x + "px," + z.y + "px) scale(" + z.s + ")";
            holder.classList.toggle("zoomed", z.s > 1.001);
            holder.classList.toggle("zoomed-out", z.s < 0.999);
            level.textContent = Math.round(z.s * 100) + "%";
            resetBtn.hidden = normal;
            outBtn.disabled = z.s <= ZOOM_MIN + 0.001;
            inBtn.disabled = z.s >= ZOOM_MAX - 0.001;
            clearTimeout(sharpenTimer);
            // Zoomed out, redraw straight away so the bigger sheet is filled at once.
            if (z.s < 1 || normal) sharpen(); else sharpenTimer = setTimeout(sharpen, 150);
        }
        // Redraw at a resolution that matches the zoom (capped so phones don't run out of memory).
        function sharpen() {
            var c = Chart.getChart(canvas);
            if (!c) return;
            // Keep points about a fingertip wide to tap, however far in or out the graph is zoomed.
            var hit = POINT_HIT / z.s;
            if (c.options.elements.point.hitRadius !== hit) {
                c.options.elements.point.hitRadius = hit;
                c.update("none");
            }
            var d = size();
            var out = z.s < 1;
            var w = out ? d.w / z.s : d.w, h = out ? d.h / z.s : d.h; // size of the sheet drawn on
            var want = (window.devicePixelRatio || 1) * z.s;
            var cap = Math.sqrt(8e6 / Math.max(1, w * h)); // at most ~8 million pixels
            var ratio = Math.max(out ? 0.1 : 1, Math.min(want, cap));
            if (Math.abs((c.options.devicePixelRatio || 0) - ratio) < 0.01 && Math.abs(c.width - w) < 1 && Math.abs(c.height - h) < 1) return;
            c.options.devicePixelRatio = ratio;
            // Pass the size: measuring the zoomed (transformed) canvas would give the wrong one.
            c.resize(w, h);
        }
        // Zoom to scale s, keeping the point (px, py) in the box where it is.
        function zoomTo(s, px, py) {
            s = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, s));
            var gx = (px - z.x) / z.s, gy = (py - z.y) / z.s; // point on the unzoomed graph
            z.s = s;
            z.x = px - gx * s;
            z.y = py - gy * s;
            apply();
        }
        function centre() { var d = size(); return [d.w / 2, d.h / 2]; }
        function local(clientX, clientY) {
            var r = holder.getBoundingClientRect();
            return [clientX - r.left, clientY - r.top];
        }
        function reset() { z = { s: 1, x: 0, y: 0 }; apply(); }

        bar.addEventListener("click", function (e) {
            var btn = e.target.closest("[data-z]");
            if (!btn) return;
            if (btn.dataset.z === "popout") { openChartPopout(canvas, btn); return; }
            var c = centre();
            if (btn.dataset.z === "in") zoomTo(step(1), c[0], c[1]);
            else if (btn.dataset.z === "out") zoomTo(step(-1), c[0], c[1]);
            else reset();
        });

        // Touch: pinch zooms (in or out), one finger moves around when zoomed, double-tap zooms.
        var pinch = null, drag = null, lastTap = null;
        holder.addEventListener("touchstart", function (e) {
            if (e.touches.length === 2) {
                var a = e.touches[0], b = e.touches[1];
                var mid = local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
                pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, s: z.s, x: z.x, y: z.y, mid: mid };
                drag = null;
                e.preventDefault();
            } else if (e.touches.length === 1) {
                drag = { cx: e.touches[0].clientX, cy: e.touches[0].clientY, x: z.x, y: z.y, moved: false };
            }
        }, { passive: false });
        holder.addEventListener("touchmove", function (e) {
            if (pinch && e.touches.length === 2) {
                var a = e.touches[0], b = e.touches[1];
                var mid = local((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
                var s = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, pinch.s * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.d));
                // The graph point that was under the fingers' midpoint follows the midpoint.
                var gx = (pinch.mid[0] - pinch.x) / pinch.s, gy = (pinch.mid[1] - pinch.y) / pinch.s;
                z.s = s;
                z.x = mid[0] - gx * s;
                z.y = mid[1] - gy * s;
                apply();
                e.preventDefault();
            } else if (drag && e.touches.length === 1 && z.s > 1.001) {
                var dx = e.touches[0].clientX - drag.cx, dy = e.touches[0].clientY - drag.cy;
                if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
                z.x = drag.x + dx;
                z.y = drag.y + dy;
                apply();
                e.preventDefault();
            } else if (drag) {
                var t = e.touches[0];
                if (Math.abs(t.clientX - drag.cx) + Math.abs(t.clientY - drag.cy) > 6) drag.moved = true;
            }
        }, { passive: false });
        holder.addEventListener("touchend", function (e) {
            if (e.touches.length < 2) pinch = null;
            if (e.touches.length === 1) { // one finger lifted after a pinch: carry on moving with the other
                drag = { cx: e.touches[0].clientX, cy: e.touches[0].clientY, x: z.x, y: z.y, moved: true };
                return;
            }
            if (e.touches.length) return;
            var t = e.changedTouches[0];
            var tapped = drag && !drag.moved && e.changedTouches.length === 1;
            drag = null;
            if (!tapped) { lastTap = null; return; }
            var now = Date.now(), p = local(t.clientX, t.clientY);
            if (lastTap && now - lastTap.t < 320 && Math.hypot(p[0] - lastTap.p[0], p[1] - lastTap.p[1]) < 40) {
                if (Math.abs(z.s - 1) > 0.001) reset(); else zoomTo(2.5, p[0], p[1]);
                lastTap = null;
                e.preventDefault();
            } else {
                lastTap = { t: now, p: p };
            }
        }, { passive: false });

        // Mouse / trackpad.
        holder.addEventListener("wheel", function (e) {
            if (!e.ctrlKey) return; // plain scrolling keeps scrolling the page
            e.preventDefault();
            var p = local(e.clientX, e.clientY);
            zoomTo(z.s * Math.exp(-e.deltaY * 0.01), p[0], p[1]);
        }, { passive: false });
        var mouse = null;
        holder.addEventListener("mousedown", function (e) {
            if (z.s > 1.001) { mouse = { cx: e.clientX, cy: e.clientY, x: z.x, y: z.y }; e.preventDefault(); }
        });
        window.addEventListener("mousemove", function (e) {
            if (!mouse) return;
            z.x = mouse.x + e.clientX - mouse.cx;
            z.y = mouse.y + e.clientY - mouse.cy;
            apply();
        });
        window.addEventListener("mouseup", function () { mouse = null; });
        holder.addEventListener("dblclick", function (e) {
            var p = local(e.clientX, e.clientY);
            if (Math.abs(z.s - 1) > 0.001) reset(); else zoomTo(2.5, p[0], p[1]);
        });
        window.addEventListener("resize", function () { if (Math.abs(z.s - 1) > 0.001) apply(); });

        stage._zoom = { sharpen: sharpen, reset: reset };
    }

    /* ---------- Pop-out graph ----------
       "⤢ Pop out" (next to the 🔍 buttons on every graph) opens a full-screen copy of
       that graph, drawn fresh from the same data, with the same things shown or hidden.
       It zooms like the others. Close with ✕, Esc, or by tapping outside on a computer.
       Pages can hook in: canvas._makeConfig builds the graph, canvas._popoutTitle names it,
       canvas._popoutExtras(chart, box) adds controls (History adds its compare boxes),
       canvas._popoutClosed() runs on close. */
    var popout = null;

    function buildPopout() {
        var el = document.createElement("div");
        el.className = "chart-popout";
        el.hidden = true;
        el.setAttribute("role", "dialog");
        el.setAttribute("aria-modal", "true");
        el.setAttribute("aria-labelledby", "chartPopoutTitle");
        el.innerHTML =
            '<div class="chart-popout-card">' +
            '<div class="chart-popout-head"><h2 id="chartPopoutTitle"></h2>' +
            '<button type="button" class="zoom-btn chart-popout-close" aria-label="Close the full-screen graph">✕ Close</button></div>' +
            '<div class="chart-popout-extras"></div>' +
            '<div class="chart-container chart-popout-box"><div class="zoom-stage"><canvas role="img" aria-label="Full-screen graph"></canvas></div></div>' +
            '<p class="muted small chart-hint chart-popout-tip">Tip: turn your phone sideways for a wider graph.</p>' +
            '</div>';
        document.body.appendChild(el);
        var p = {
            el: el,
            title: el.querySelector("#chartPopoutTitle"),
            extras: el.querySelector(".chart-popout-extras"),
            canvas: el.querySelector("canvas"),
            chart: null, source: null, opener: null
        };
        el.querySelector(".chart-popout-close").addEventListener("click", closeChartPopout);
        el.addEventListener("click", function (e) { if (e.target === el) closeChartPopout(); });
        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && !el.hidden) { e.preventDefault(); closeChartPopout(); }
        });
        return p;
    }

    function openChartPopout(source, opener) {
        var src = Chart.getChart(source);
        if (!src || !source._makeConfig) return;
        if (!popout) popout = buildPopout();
        if (popout.chart) { popout.chart.destroy(); popout.chart = null; }
        popout.source = source;
        popout.opener = opener;
        popout.title.textContent = source._popoutTitle || source.getAttribute("aria-label") || "Graph";
        popout.extras.innerHTML = "";
        popout.el.hidden = false;
        document.body.classList.add("popout-open");

        applyChartTheme(isDarkMode());
        var chart = new Chart(popout.canvas.getContext("2d"), source._makeConfig());
        popout.chart = chart;
        // Show and hide the same things as the graph it came from.
        chart.data.datasets.forEach(function (ds, i) { chart.setDatasetVisibility(i, src.isDatasetVisible(i)); });
        Object.keys(chart.options.scales).forEach(function (id) {
            if (src.options.scales[id]) chart.options.scales[id].display = src.options.scales[id].display;
        });
        chart.options.plugins.legend.labels.font = { size: 13 };
        chart.update("none");
        if (source._popoutExtras) source._popoutExtras(chart, popout.extras);
        enableChartZoom(popout.canvas, { noPopout: true });
        var stage = popout.canvas.parentElement;
        if (stage._zoom) stage._zoom.reset();
        popout.el.querySelector(".chart-popout-close").focus();
    }

    function closeChartPopout() {
        if (!popout || popout.el.hidden) return;
        popout.el.hidden = true;
        document.body.classList.remove("popout-open");
        if (popout.chart) { popout.chart.destroy(); popout.chart = null; }
        popout.extras.innerHTML = "";
        var source = popout.source, opener = popout.opener;
        popout.source = popout.opener = null;
        if (source && source.isConnected && source._popoutClosed) source._popoutClosed();
        if (opener && opener.isConnected) opener.focus();
    }

    /* ---------- Day helpers (used for the PDF report) ---------- */

    // New entries store the day they were logged for (any date can be picked).
    // Older entries don't, but their id is the creation timestamp, so it tells us the day.
    function entryDayKey(entry) {
        if (entry && entry.day) return entry.day;
        var d = new Date(Number(entry.id));
        if (isNaN(d.getTime())) return "";
        return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    }

    function entrySortKey(entry) {
        return entryDayKey(entry) + " " + getTime(entry.fullDate);
    }

    function shortDayLabel(dayKey) {
        var parts = dayKey.split("-").map(Number);
        return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString([], { month: "short", day: "numeric" });
    }

    var TRACKER_LOGS = ["sugarLog", "moodLog", "carbLog", "waterLog", "insulinLog", "sleepLog", "stressLog", "energyLog", "exerciseLog", "symptomLog"];

    // Checklist tasks completed between two days (from the Today tab's saved history),
    // shaped like Progress Pond entries so they can go on the graph.
    function completedTasksBetween(startKey, endKey) {
        var hub = window.DailyChecklistHub;
        var history = hub && hub.state && hub.state.history;
        if (!history) return [];
        var out = [];
        Object.keys(history).forEach(function (day) {
            if (day < startKey || day > endKey) return;
            ((history[day] && history[day].tasks) || []).forEach(function (t) {
                if (!t || !t.completed || !t.completedAt) return;
                var at = new Date(t.completedAt);
                if (isNaN(at.getTime())) return;
                var time = String(at.getHours()).padStart(2, "0") + ":" + String(at.getMinutes()).padStart(2, "0");
                out.push({ id: t.id, day: day, fullDate: day + " @ " + time, text: t.text, category: t.category || "Other" });
            });
        });
        return out;
    }

    // One triangle colour per task category, in the order of your routines.
    var TASK_COLORS = ["#f97316", "#ec4899", "#eab308", "#84cc16", "#a16207", "#64748b", "#be123c", "#0d9488"];
    function taskCategoryColor(category) {
        var hub = window.DailyChecklistHub;
        var cats = (hub && hub.categories && hub.categories()) || [];
        var i = cats.indexOf(category);
        if (i === -1) {
            i = 0;
            for (var c = 0; c < category.length; c++) i = (i * 31 + category.charCodeAt(c)) >>> 0;
        }
        return TASK_COLORS[i % TASK_COLORS.length];
    }

    function logsBetween(startKey, endKey) {
        var out = {};
        TRACKER_LOGS.concat(["history"]).forEach(function (name) {
            out[name] = (pondData[name] || []).filter(function (e) {
                var k = entryDayKey(e);
                return k && k >= startKey && k <= endKey;
            });
        });
        out.taskLog = completedTasksBetween(startKey, endKey);
        // Readings from your Nightscout (CGM) count as glucose everywhere: graph, stats, PDFs.
        if (window.NightscoutCGM) out.sugarLog = out.sugarLog.concat(window.NightscoutCGM.readingsBetween(startKey, endKey));
        return out;
    }

    // Days (YYYY-MM-DD) that have any Progress Pond tracker entries.
    function daysWithData() {
        var days = {};
        TRACKER_LOGS.concat(["history"]).forEach(function (name) {
            (pondData[name] || []).forEach(function (e) {
                var k = entryDayKey(e);
                if (k) days[k] = true;
            });
        });
        if (window.NightscoutCGM) window.NightscoutCGM.daysWithReadings().forEach(function (k) { days[k] = true; });
        return Object.keys(days).sort();
    }

    function sum(list, getter) {
        return list.reduce(function (total, item) { return total + (Number(getter(item)) || 0); }, 0);
    }

    function countBy(list, getter) {
        var counts = {};
        list.forEach(function (item) {
            var key = getter(item);
            if (key) counts[key] = (counts[key] || 0) + 1;
        });
        return Object.keys(counts)
            .sort(function (a, b) { return counts[b] - counts[a]; })
            .map(function (key) { return key + (counts[key] > 1 ? " x" + counts[key] : ""); })
            .join(", ");
    }

    function plural(n, one, many) {
        return n + " " + (n === 1 ? one : many);
    }

    function summaryLines(logs) {
        var lines = [];
        var stats = calculateDailyStats(logs.sugarLog);
        if (stats) {
            var gs = glucoseStats(logs.sugarLog);
            lines.push("Glucose: avg " + fmtG(stats.avg) + ", high " + fmtG(stats.max, true) + ", low " + fmtG(stats.min, true) +
                ", " + gs.inRange + "% in range (" + fmtG(goals().glucoseLow, true) + "-" + fmtG(goals().glucoseHigh) + "), stability " +
                stats.stability + "% (" + plural(logs.sugarLog.length, "reading", "readings") + ")");
            var tod = timeOfDayPattern(logs.sugarLog);
            if (tod) lines.push("Pattern: " + tod);
        }
        if (logs.carbLog.length) lines.push("Carbs: " + sum(logs.carbLog, function (c) { return c.val; }) + " g total (" + plural(logs.carbLog.length, "entry", "entries") + ")");
        if (logs.insulinLog.length) lines.push("Insulin: " + Math.round(sum(logs.insulinLog, function (i) { return i.val; }) * 10) / 10 + " units total (" + plural(logs.insulinLog.length, "dose", "doses") + ")");
        if (logs.waterLog.length) {
            var waterByDay = {};
            logs.waterLog.forEach(function (w) {
                var k = entryDayKey(w);
                waterByDay[k] = Math.max(waterByDay[k] || 0, Number(w.val) || 0);
            });
            var glasses = Object.keys(waterByDay).reduce(function (t, k) { return t + waterByDay[k]; }, 0);
            lines.push("Water: " + glasses + " glass" + (glasses === 1 ? "" : "es"));
        }
        if (logs.sleepLog.length) {
            lines.push("Sleep: avg " + Math.round(average(logs.sleepLog, function (s) { return s.sleepHours || s.val; }) * 10) / 10 +
                " hrs (" + countBy(logs.sleepLog, function (s) { return s.sleepQuality; }) + ")");
        }
        if (logs.moodLog.length) lines.push("Moods: " + countBy(logs.moodLog, function (m) { return m.val; }));
        if (logs.stressLog.length) lines.push("Stress: " + countBy(logs.stressLog, function (s) { return s.val; }));
        if (logs.energyLog.length) lines.push("Energy: " + countBy(logs.energyLog, function (e) { return e.val; }));
        if (logs.exerciseLog.length) {
            lines.push("Exercise: " + sum(logs.exerciseLog, function (e) { return e.duration; }) + " min (" +
                countBy(logs.exerciseLog, function (e) { return e.exerciseType; }) + ")");
        }
        if (logs.symptomLog.length) lines.push("Symptoms: " + countBy(logs.symptomLog, function (s) { return s.symptom; }));
        if (logs.history.length) lines.push("Hops completed: " + logs.history.length);

        return lines;
    }

    function todayKey() {
        return entryDayKey({ id: Date.now() });
    }

    // Plain-text summary of the tracker data in a date range (for History and the PDF).
    function rangeSummary(startKey, endKey) {
        var logs = logsBetween(startKey, endKey);
        var hasData = TRACKER_LOGS.some(function (name) { return logs[name].length; });
        return { hasData: hasData, lines: hasData ? summaryLines(logs) : [] };
    }

    // Hops completed in a date range, plus open hops when the range includes today.
    function hopsBetween(startKey, endKey) {
        var completed = (pondData.history || [])
            .filter(function (h) {
                var k = entryDayKey(h);
                return k && k >= startKey && k <= endKey;
            })
            .sort(function (a, b) {
                return entrySortKey(a) < entrySortKey(b) ? -1 : entrySortKey(a) > entrySortKey(b) ? 1 : 0;
            })
            .map(function (h) {
                return { day: entryDayKey(h), time: getTime(h.fullDate), text: h.text };
            });

        var today = todayKey();
        var open = today >= startKey && today <= endKey
            ? (pondData.daily || []).map(function (g) { return { text: g.text, priority: g.priority }; })
            : [];

        return { completed: completed, open: open };
    }

    // Label whose score is closest to the given average (e.g. avg mood 8.6 -> "Happy").
    function nearestLabel(scores, value) {
        var best = null, gap = Infinity;
        Object.keys(scores).forEach(function (k) {
            var d = Math.abs(scores[k] - value);
            if (d < gap) { gap = d; best = k; }
        });
        return best;
    }

    function round1(n) { return Math.round(n * 10) / 10; }

    function glucoseStats(sugarLog) {
        var sugars = sugarLog.map(function (s) { return Number(s.val); }).filter(function (v) { return v > 0; });
        if (!sugars.length) return null;
        var stats = calculateDailyStats(sugarLog.filter(function (s) { return Number(s.val) > 0; }));
        return {
            avg: stats.avg, high: stats.max, low: stats.min, stability: stats.stability, count: sugars.length,
            inRange: Math.round(sugars.filter(inRangeMg).length / sugars.length * 100),
            below: Math.round(sugars.filter(function (v) { return v < goals().glucoseLow; }).length / sugars.length * 100),
            above: Math.round(sugars.filter(function (v) { return v > goals().glucoseHigh; }).length / sugars.length * 100),
            // Glucose Management Indicator (an estimated A1C from the average; needs lots of readings to mean much)
            gmi: round1(3.31 + 0.02392 * stats.avg),
            byTime: glucoseByTime(sugarLog)
        };
    }

    /* ---------- Time-of-day glucose patterns ---------- */

    var TIME_BUCKETS = [
        { key: "morning", label: "Morning", emoji: "🌅", from: 5 * 60, to: 11 * 60 },
        { key: "afternoon", label: "Afternoon", emoji: "☀️", from: 11 * 60, to: 17 * 60 },
        { key: "evening", label: "Evening", emoji: "🌇", from: 17 * 60, to: 22 * 60 },
        { key: "night", label: "Night", emoji: "🌙", from: 22 * 60, to: 29 * 60 }
    ];

    function bucketOf(entry) {
        var m = timeToMinutes(entry.fullDate);
        if (m < 5 * 60) m += 24 * 60;
        for (var i = 0; i < TIME_BUCKETS.length; i++) {
            if (m >= TIME_BUCKETS[i].from && m < TIME_BUCKETS[i].to) return TIME_BUCKETS[i];
        }
        return TIME_BUCKETS[3];
    }

    // Average, highs and lows for each part of the day.
    function glucoseByTime(sugarLog) {
        var g = goals();
        return TIME_BUCKETS.map(function (b) {
            var vals = sugarLog.filter(function (s) { return Number(s.val) > 0 && bucketOf(s) === b; }).map(function (s) { return Number(s.val); });
            return {
                key: b.key, label: b.label, emoji: b.emoji, count: vals.length,
                avg: vals.length ? Math.round(vals.reduce(function (a, v) { return a + v; }, 0) / vals.length) : null,
                highs: vals.filter(function (v) { return v > g.glucoseHigh; }).length,
                lows: vals.filter(function (v) { return v < g.glucoseLow; }).length
            };
        }).filter(function (b) { return b.count; });
    }

    // A gentle one-line note on when highs or lows tend to happen (null if there's no clear pattern).
    function timeOfDayPattern(sugarLog) {
        var buckets = glucoseByTime(sugarLog);
        var parts = [];
        ["highs", "lows"].forEach(function (kind) {
            var total = buckets.reduce(function (t, b) { return t + b[kind]; }, 0);
            if (total < 2) return;
            var top = buckets.slice().sort(function (a, b) { return b[kind] - a[kind]; })[0];
            if (top[kind] / total >= 0.5) {
                parts.push(top.emoji + " " + (kind === "highs" ? "Highs" : "Lows") + " cluster in the " + top.label.toLowerCase() +
                    " (" + top[kind] + " of " + total + ")");
            }
        });
        return parts.length ? parts.join("; ") + "." : null;
    }

    function groupByDay(list) {
        var days = {};
        list.forEach(function (e) {
            var k = entryDayKey(e);
            if (!k) return;
            (days[k] = days[k] || []).push(e);
        });
        return days;
    }

    // Glasses of water per day (the highest droplet tapped that day).
    function waterByDay(waterLog) {
        var days = {};
        waterLog.forEach(function (w) {
            var k = entryDayKey(w);
            if (k) days[k] = Math.max(days[k] || 0, Number(w.val) || 0);
        });
        return days;
    }

    // Averages for a date range (one day for Today, or a week/month in History).
    // Per-day figures divide by the number of days that had that kind of entry.
    function periodAverages(startKey, endKey) {
        var logs = logsBetween(startKey, endKey);
        var single = startKey === endKey;
        var today = todayKey();
        var out = { start: startKey, end: endKey, single: single };

        out.glucose = glucoseStats(logs.sugarLog);

        if (logs.moodLog.length) {
            var moodAvg = average(logs.moodLog, function (m) { return moodScores[m.val]; });
            var mostly = nearestLabel(moodScores, moodAvg);
            out.mood = {
                avg: round1(moodAvg), label: mostly, emoji: moodEmojis[mostly], count: logs.moodLog.length,
                counts: countBy(logs.moodLog, function (m) { return (moodEmojis[m.val] || "") + " " + m.val; }),
                logged: sortByLoggedTime(logs.moodLog).map(function (m) { return { emoji: m.icon || moodEmojis[m.val] || "", name: m.val, time: getTime(m.fullDate), day: entryDayKey(m) }; })
            };
        }
        if (logs.stressLog.length) {
            var stressAvg = average(logs.stressLog, function (x) { return x.score || stressScores[x.val]; });
            out.stress = { avg: round1(stressAvg), label: nearestLabel(stressScores, stressAvg), count: logs.stressLog.length };
        }
        if (logs.energyLog.length) {
            var energyAvg = average(logs.energyLog, function (e) { return e.score || energyScores[e.val]; });
            out.energy = { avg: round1(energyAvg), label: nearestLabel(energyScores, energyAvg), count: logs.energyLog.length };
        }

        var hopDays = Object.keys(groupByDay(logs.history)).length;
        out.hops = {
            done: logs.history.map(function (h) {
                var m = /^\[(High|Medium|Low)\]\s*/.exec(h.text || "");
                return { text: m ? h.text.slice(m[0].length) : h.text, priority: m ? m[1] : "", time: getTime(h.fullDate), day: entryDayKey(h) };
            }).sort(function (x, y) { return (x.day + x.time) < (y.day + y.time) ? -1 : 1; }),
            open: today >= startKey && today <= endKey
                ? (pondData.daily || []).map(function (g) { return { text: g.text, priority: g.priority }; })
                : [],
            days: hopDays
        };

        var water = waterByDay(logs.waterLog);
        var waterGoal = Number(goals().water) || 8;
        var waterDays = Object.keys(water).filter(function (k) { return water[k] > 0; });
        var totalGlasses = waterDays.reduce(function (t, k) { return t + water[k]; }, 0);
        out.water = {
            goal: waterGoal,
            glasses: single ? (water[startKey] || 0) : totalGlasses,
            perDay: waterDays.length ? round1(totalGlasses / waterDays.length) : 0,
            days: waterDays.length,
            goalDays: waterDays.filter(function (k) { return water[k] >= waterGoal; }).length
        };

        if (logs.sleepLog.length) {
            var last = sortByLoggedTime(logs.sleepLog).slice(-1)[0];
            out.sleep = {
                avg: round1(average(logs.sleepLog, function (x) { return x.sleepHours || x.val; })),
                quality: last.sleepQuality,
                qualities: countBy(logs.sleepLog, function (x) { return x.sleepQuality; }),
                count: logs.sleepLog.length
            };
        }
        if (logs.exerciseLog.length) {
            var exDays = Object.keys(groupByDay(logs.exerciseLog)).length;
            var minutes = sum(logs.exerciseLog, function (e) { return e.duration; });
            out.exercise = {
                minutes: minutes, days: exDays, perDay: Math.round(minutes / exDays),
                types: countBy(logs.exerciseLog, function (e) { return e.exerciseType; })
            };
        }
        if (logs.carbLog.length || logs.insulinLog.length) {
            var carbDays = Object.keys(groupByDay(logs.carbLog)).length;
            var insulinDays = Object.keys(groupByDay(logs.insulinLog)).length;
            var carbs = sum(logs.carbLog, function (c) { return c.val; });
            var insulin = round1(sum(logs.insulinLog, function (i) { return i.val; }));
            out.food = {
                carbs: carbs, carbEntries: logs.carbLog.length, carbsPerDay: carbDays ? Math.round(carbs / carbDays) : 0,
                insulin: insulin, doses: logs.insulinLog.length, insulinPerDay: insulinDays ? round1(insulin / insulinDays) : 0
            };
        }
        if (logs.symptomLog.length) out.symptoms = countBy(logs.symptomLog, function (x) { return x.symptom; });
        return out;
    }

    function dayAverages(dayKey) {
        return periodAverages(dayKey, dayKey);
    }

    // One row per day with Progress Pond data, for "Mood vs. tasks" comparisons.
    function dailyMetrics(startKey, endKey) {
        var logs = logsBetween(startKey, endKey);
        var days = {};
        function day(k) { return (days[k] = days[k] || {}); }

        var sleep = groupByDay(logs.sleepLog);
        Object.keys(sleep).forEach(function (k) { day(k).sleep = average(sleep[k], function (x) { return x.sleepHours || x.val; }); });
        var stress = groupByDay(logs.stressLog);
        Object.keys(stress).forEach(function (k) { day(k).stress = average(stress[k], function (x) { return x.score || stressScores[x.val]; }); });
        var mood = groupByDay(logs.moodLog);
        Object.keys(mood).forEach(function (k) { day(k).mood = average(mood[k], function (x) { return moodScores[x.val]; }); });
        var energy = groupByDay(logs.energyLog);
        Object.keys(energy).forEach(function (k) { day(k).energy = average(energy[k], function (x) { return x.score || energyScores[x.val]; }); });
        var sugar = groupByDay(logs.sugarLog);
        Object.keys(sugar).forEach(function (k) { var g = glucoseStats(sugar[k]); if (g) day(k).inRange = g.inRange; });
        var water = waterByDay(logs.waterLog);
        Object.keys(water).forEach(function (k) { day(k).water = water[k]; });
        var ex = groupByDay(logs.exerciseLog);
        Object.keys(ex).forEach(function (k) { day(k).exercise = sum(ex[k], function (e) { return e.duration; }); });
        return days;
    }

    // Draws the trend graph for a date range into a visible canvas (History tab).
    function renderRangeChart(canvas, startKey, endKey) {
        if (!canvas || typeof Chart === "undefined") return null;
        var logs = logsBetween(startKey, endKey);
        var hasData = logs.taskLog.length || TRACKER_LOGS.some(function (name) { return logs[name].length; });
        if (!hasData) return null;
        applyChartTheme(isDarkMode());
        var chart = new Chart(canvas.getContext("2d"), buildChartConfig(logs, startKey !== endKey));
        canvas._makeConfig = function () { return buildChartConfig(logsBetween(startKey, endKey), startKey !== endKey); };
        enableChartZoom(canvas);
        return chart;
    }

    // Graph image + plain-text summary of the Progress Pond data for a date range (for the PDF).
    function pdfReport(startKey, endKey) {
        if (typeof Chart === "undefined") return null;

        var logs = logsBetween(startKey, endKey);
        var hasData = logs.taskLog.length || TRACKER_LOGS.some(function (name) { return logs[name].length; });
        if (!hasData) return null;

        var multiDay = startKey !== endKey;
        var width = 1600, height = 760;
        var holder = document.createElement("div");
        holder.style.cssText = "position:fixed;left:-10000px;top:0;width:" + width + "px;height:" + height + "px;";
        var canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        holder.appendChild(canvas);
        document.body.appendChild(holder);

        var config = buildChartConfig(logs, multiDay);
        config.options.responsive = false;
        config.options.animation = false;
        config.options.devicePixelRatio = 1;
        config.options.plugins.legend.labels.font = { size: 18 };
        config.plugins = [{
            id: "whiteBackground",
            beforeDraw: function (chart) {
                var c = chart.ctx;
                c.save();
                c.fillStyle = "#ffffff";
                c.fillRect(0, 0, chart.width, chart.height);
                c.restore();
            }
        }];

        var image = null;
        var previous = { color: Chart.defaults.color, borderColor: Chart.defaults.borderColor, size: Chart.defaults.font.size };
        try {
            applyChartTheme(false);
            Chart.defaults.font.size = 16;
            var chart = new Chart(canvas.getContext("2d"), config);
            image = canvas.toDataURL("image/png");
            chart.destroy();
        } finally {
            Chart.defaults.color = previous.color;
            Chart.defaults.borderColor = previous.borderColor;
            Chart.defaults.font.size = previous.size;
            holder.remove();
        }

        var lines = summaryLines(logs);

        return { image: image, width: width, height: height, lines: lines };
    }

    // Builds the Chart.js config. multiDay labels points with the date as well as the time.
    function buildChartConfig(logs, multiDay) {
        var labelOf = multiDay
            ? function (e) { return shortDayLabel(entryDayKey(e)) + " " + getTime(e.fullDate); }
            : function (e) { return getTime(e.fullDate); };
        var compareFn = multiDay
            ? function (a, b) { return entrySortKey(a) < entrySortKey(b) ? -1 : entrySortKey(a) > entrySortKey(b) ? 1 : 0; }
            : function (a, b) { return timeToMinutes(a.fullDate) - timeToMinutes(b.fullDate); };
        var sortFn = function (arr) { return (arr || []).slice().sort(compareFn); };

        var sortedSugar = sortFn(logs.sugarLog);
        // Over several days, one CGM reading every 30 minutes keeps the graph quick and readable.
        if (multiDay) {
            var seenSlot = {};
            sortedSugar = sortedSugar.filter(function (s) {
                if (!s.cgm) return true;
                var slot = entryDayKey(s) + " " + Math.floor(timeToMinutes(s.fullDate) / 30);
                if (seenSlot[slot]) return false;
                seenSlot[slot] = true;
                return true;
            });
        }
        var sortedMood = sortFn(logs.moodLog);
        var sortedCarbs = sortFn(logs.carbLog);
        var sortedWater = sortFn(logs.waterLog);
        var sortedInsulin = sortFn(logs.insulinLog);
        var sortedSleep = sortFn(logs.sleepLog);
        var sortedStress = sortFn(logs.stressLog);
        var sortedEnergy = sortFn(logs.energyLog);
        var sortedExercise = sortFn(logs.exerciseLog);
        var sortedTasks = sortFn(logs.taskLog);

        // Each sleep entry is drawn as a bar reaching back from when it was logged (waking up)
        // to when the sleep began. The graph only shows the days in view, so a sleep that began
        // the night before starts at the left edge (midnight of the first day shown).
        var firstDay = null;
        TRACKER_LOGS.concat(["taskLog"]).forEach(function (name) {
            (logs[name] || []).forEach(function (e) {
                var k = entryDayKey(e);
                if (k && (!firstDay || k < firstDay)) firstDay = k;
            });
        });
        var rangeStartMs = firstDay ? entryMs({ day: firstDay, fullDate: firstDay + " @ 00:00" }) : 0;
        var sleepStarts = [];
        var sleepSpans = sortedSleep.map(function (sl) {
            var end = entryMs(sl);
            var hours = Number(sl.sleepHours || sl.val) || 0;
            var start = Math.max(rangeStartMs, end - hours * 3600000);
            var startDate = new Date(start);
            var startDay = startDate.getFullYear() + "-" + String(startDate.getMonth() + 1).padStart(2, "0") + "-" + String(startDate.getDate()).padStart(2, "0");
            var startEntry = {
                day: startDay,
                fullDate: startDay + " @ " + String(startDate.getHours()).padStart(2, "0") + ":" + String(startDate.getMinutes()).padStart(2, "0")
            };
            sleepStarts.push(startEntry);
            return { startMs: start, endMs: end, clipped: end - hours * 3600000 < rangeStartMs };
        });

        var allEntries = []
            .concat(sortedSugar)
            .concat(sortedMood)
            .concat(sortedCarbs)
            .concat(sortedWater)
            .concat(sortedInsulin)
            .concat(sortedSleep)
            .concat(sortedStress)
            .concat(sortedEnergy)
            .concat(sortedExercise)
            .concat(sortedTasks)
            .concat(sleepStarts) // so the x-axis reaches back to when each sleep began
            .sort(compareFn);

        var labels = [];
        var labelSeen = {};
        var labelTimes = []; // the time of each label, so the sleep bars can be placed between labels

        allEntries.forEach(function (entry) {
            var t = labelOf(entry);
            if (!labelSeen[t]) {
                labelSeen[t] = true;
                labels.push(t);
                labelTimes.push(entryMs(entry));
            }
        });

        var datasets = [];

        if (sortedSugar.length > 0) {
            datasets.push({
                label: "Glucose",
                data: sortedSugar.map(function (s) {
                    return { x: labelOf(s), y: toUnit(Number(s.val)) };
                }),
                borderColor: "#ef4444",
                backgroundColor: "#ef4444",
                tension: 0.3,
                // CGM readings are small dots; glucose you logged yourself stays a full point.
                pointRadius: sortedSugar.map(function (s) { return s.cgm ? 1.5 : 4; }),
                borderWidth: sortedSugar.some(function (s) { return s.cgm; }) ? 2 : 3,
                yAxisID: isMmol() ? "yGlucose" : "y"
            });
        }

        if (sortedMood.length > 0) {
            datasets.push({
                label: "Mood",
                data: sortedMood.map(function (m) {
                    return { x: labelOf(m), y: moodScores[m.val] || 5 };
                }),
                borderColor: "#f59e0b",
                backgroundColor: "#f59e0b",
                tension: 0.3,
                yAxisID: "yMood"
            });
        }

        if (sortedCarbs.length > 0) {
            datasets.push({
                label: "Carbs",
                data: sortedCarbs.map(function (c) {
                    return { x: labelOf(c), y: c.val };
                }),
                backgroundColor: "#10b981",
                pointStyle: "rect",
                showLine: false,
                pointRadius: 8,
                yAxisID: "y"
            });
        }

        if (sortedWater.length > 0) {
            datasets.push({
                label: "Water",
                data: sortedWater.map(function (w) {
                    return { x: labelOf(w), y: w.val };
                }),
                backgroundColor: "#00d4ff",
                pointStyle: "rectRot",
                showLine: false,
                pointRadius: 8,
                yAxisID: "y"
            });
        }

        if (sortedInsulin.length > 0) {
            datasets.push({
                label: "Insulin",
                data: sortedInsulin.map(function (i) {
                    return { x: labelOf(i), y: i.val };
                }),
                // Star points are drawn as outlines, so they need a border colour to be visible.
                borderColor: "#8b5cf6",
                backgroundColor: "#8b5cf6",
                borderWidth: 3,
                pointStyle: "star",
                showLine: false,
                pointRadius: 11,
                pointHoverRadius: 13,
                pointBorderWidth: 3,
                yAxisID: "yInsulin"
            });
        }

        if (sortedSleep.length > 0) {
            datasets.push({
                label: "Sleep Hours",
                data: sortedSleep.map(function (sl) {
                    return { x: labelOf(sl), y: sl.sleepHours || sl.val };
                }),
                borderColor: "#6366f1",
                backgroundColor: "#6366f1",
                showLine: false,
                sleepSpans: sleepSpans,
                labelTimes: labelTimes,
                pointStyle: "circle",
                pointRadius: 7,
                yAxisID: "ySleep"
            });

            datasets.push({
                label: "Sleep Quality",
                data: sortedSleep.map(function (sl) {
                    return { x: labelOf(sl), y: sl.score || sleepQualityScores[sl.sleepQuality] || 5 };
                }),
                borderColor: "#a855f7",
                backgroundColor: "#a855f7",
                // Not joined to each other: each one is a small notch at its quality score.
                showLine: false,
                pointStyle: "line",
                pointRadius: 9,
                pointHoverRadius: 11,
                pointBorderWidth: 4,
                pointHoverBorderWidth: 5,
                yAxisID: "yMood"
            });
        }

        if (sortedStress.length > 0) {
            datasets.push({
                label: "Stress",
                data: sortedStress.map(function (s) {
                    return { x: labelOf(s), y: s.score };
                }),
                borderColor: "#ff00aa",
                backgroundColor: "#ff00aa",
                tension: 0.3,
                yAxisID: "yMood"
            });
        }

        if (sortedEnergy.length > 0) {
            datasets.push({
                label: "Energy",
                data: sortedEnergy.map(function (e) {
                    return { x: labelOf(e), y: e.score };
                }),
                borderColor: "#00aa77",
                backgroundColor: "#00aa77",
                tension: 0.3,
                yAxisID: "yMood"
            });
        }

        if (sortedExercise.length > 0) {
            datasets.push({
                label: "Exercise Minutes",
                data: sortedExercise.map(function (ex) {
                    return { x: labelOf(ex), y: ex.duration };
                }),
                borderColor: "#3b82f6",
                backgroundColor: "#3b82f6",
                tension: 0.3,
                pointStyle: "circle",
                pointRadius: 7,
                yAxisID: "yExercise"
            });
        }

        // Completed checklist tasks: a triangle per task, one dataset (and colour) per category,
        // drawn in a band along the top of the graph.
        var taskCats = [];
        sortedTasks.forEach(function (t) { if (taskCats.indexOf(t.category) === -1) taskCats.push(t.category); });
        taskCats.forEach(function (cat, i) {
            var color = taskCategoryColor(cat);
            datasets.push({
                label: "\u2705 " + cat,
                isTask: true,
                data: sortedTasks.filter(function (t) { return t.category === cat; }).map(function (t) {
                    return { x: labelOf(t), y: 9.4 - (i % 4) * 0.35, text: t.text };
                }),
                borderColor: color,
                backgroundColor: color,
                pointStyle: "triangle",
                showLine: false,
                pointRadius: 9,
                pointHoverRadius: 11,
                yAxisID: "yTasks"
            });
        });

        // Only show the axes that have data (keeps the graph roomy, especially on phones).
        var usedAxes = { y: true };
        datasets.forEach(function (d) { usedAxes[d.yAxisID] = true; });

        // Insulin gets its own scale: a few units would vanish on the 0-350 "Stats" axis.
        var maxInsulin = 0;
        sortedInsulin.forEach(function (i) { maxInsulin = Math.max(maxInsulin, Number(i.val) || 0); });
        var insulinMax = Math.max(10, Math.ceil(maxInsulin * 1.25 / 5) * 5);

        return {
            type: "line",
            data: {
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                // Only a tap on (or near) a point selects it; tapping empty space clears it.
                interaction: {
                    mode: "nearest",
                    intersect: true
                },
                elements: {
                    point: { hitRadius: POINT_HIT }
                },
                scales: {
                    x: {
                        type: "category",
                        labels: labels
                    },
                    y: {
                        position: "left",
                        min: 0,
                        max: 350,
                        title: {
                            display: true,
                            text: "Stats"
                        }
                    },
                    yGlucose: {
                        position: "left",
                        display: !!usedAxes.yGlucose,
                        min: 0,
                        max: 20,
                        title: {
                            display: true,
                            text: "Glucose (mmol/L)"
                        },
                        grid: {
                            drawOnChartArea: false
                        }
                    },
                    yMood: {
                        position: "right",
                        display: !!usedAxes.yMood,
                        min: 1,
                        max: 10,
                        title: {
                            display: true,
                            text: "Mood / Stress / Energy / Sleep Quality"
                        },
                        grid: {
                            drawOnChartArea: false
                        }
                    },
                    yTasks: {
                        display: false,
                        min: 0,
                        max: 10
                    },
                    yInsulin: {
                        position: "right",
                        display: !!usedAxes.yInsulin,
                        min: 0,
                        max: insulinMax,
                        title: {
                            display: true,
                            text: "Insulin (units)"
                        },
                        grid: {
                            drawOnChartArea: false
                        }
                    },
                    yExercise: {
                        position: "right",
                        display: !!usedAxes.yExercise,
                        min: 0,
                        max: 120,
                        title: {
                            display: true,
                            text: "Exercise Minutes"
                        },
                        grid: {
                            drawOnChartArea: false
                        }
                    },
                    ySleep: {
                        position: "right",
                        display: !!usedAxes.ySleep,
                        min: 0,
                        max: 16,
                        title: {
                            display: true,
                            text: "Sleep Hours"
                        },
                        grid: {
                            drawOnChartArea: false
                        }
                    }
                },
                plugins: {
                    legend: {
                        display: true,
                        labels: {
                            usePointStyle: true,
                            boxWidth: 10,
                            font: {
                                size: 10
                            }
                        }
                    },
                    tooltip: {
                        enabled: true,
                        callbacks: {
                            label: function (ctx) {
                                if (ctx.dataset.isTask) return "Done: " + ctx.raw.text + " (" + ctx.dataset.label.replace("\u2705 ", "") + ")";
                                if (ctx.dataset.sleepSpans) {
                                    var span = ctx.dataset.sleepSpans[ctx.dataIndex];
                                    var from = span && new Date(span.endMs - Number(ctx.raw.y) * 3600000);
                                    return "Sleep: " + ctx.formattedValue + " hrs" + (from ? " (from " +
                                        String(from.getHours()).padStart(2, "0") + ":" + String(from.getMinutes()).padStart(2, "0") + ")" : "");
                                }
                                return ctx.dataset.label + ": " + ctx.formattedValue;
                            }
                        }
                    }
                }
            }
        };
    }

    // The time of an entry (its day and logged time), in milliseconds.
    function entryMs(entry) {
        var p = entryDayKey(entry).split("-").map(Number);
        var t = getTime(entry.fullDate).split(":").map(Number);
        return new Date(p[0], (p[1] || 1) - 1, p[2] || 1, t[0] || 0, t[1] || 0).getTime();
    }

    // Draws each sleep entry as a bar from when the sleep began to when it was logged.
    // The x-axis is a list of logged times, so a time between two labels is placed in proportion.
    if (typeof Chart !== "undefined") {
        Chart.register({
            id: "sleepSpans",
            beforeDatasetsDraw: function (chart) {
                var x = chart.scales.x;
                var area = chart.chartArea;
                if (!x || !area) return;
                chart.data.datasets.forEach(function (ds, di) {
                    if (!ds.sleepSpans || !chart.isDatasetVisible(di)) return;
                    var times = ds.labelTimes || [];
                    var meta = chart.getDatasetMeta(di);
                    function xOf(ms) {
                        if (!times.length) return area.left;
                        if (ms <= times[0]) return x.getPixelForValue(0);
                        for (var i = 1; i < times.length; i++) {
                            if (ms <= times[i]) {
                                var a = x.getPixelForValue(i - 1), b = x.getPixelForValue(i);
                                var f = times[i] === times[i - 1] ? 1 : (ms - times[i - 1]) / (times[i] - times[i - 1]);
                                return a + (b - a) * f;
                            }
                        }
                        return x.getPixelForValue(times.length - 1);
                    }
                    var ctx = chart.ctx;
                    ctx.save();
                    ctx.beginPath();
                    ctx.rect(area.left, area.top, area.right - area.left, area.bottom - area.top);
                    ctx.clip();
                    ctx.lineCap = "round";
                    ctx.strokeStyle = ds.borderColor;
                    ctx.globalAlpha = 0.45;
                    ctx.lineWidth = Math.max(6, (ds.pointRadius || 7) * 1.2);
                    ds.sleepSpans.forEach(function (span, i) {
                        var el = meta.data[i];
                        if (!el) return;
                        var x0 = xOf(span.startMs), x1 = el.x;
                        ctx.beginPath();
                        ctx.moveTo(x0, el.y);
                        ctx.lineTo(x1, el.y);
                        ctx.stroke();
                        if (span.clipped) {
                            // The sleep began before the first day shown: a small arrow at the left edge.
                            ctx.globalAlpha = 0.8;
                            ctx.fillStyle = ds.borderColor;
                            ctx.beginPath();
                            ctx.moveTo(x0 - 4, el.y);
                            ctx.lineTo(x0 + 6, el.y - 7);
                            ctx.lineTo(x0 + 6, el.y + 7);
                            ctx.closePath();
                            ctx.fill();
                            ctx.globalAlpha = 0.45;
                        }
                    });
                    ctx.restore();
                });
            }
        });
    }

    // Chart.js works out where a finger touched without allowing for the graph's zoom
    // (a CSS transform), so taps on a zoomed graph landed in the wrong place. Recompute the
    // touch position from the canvas's on-screen size before the chart uses it.
    if (typeof Chart !== "undefined") {
        Chart.register({
            id: "zoomedTouchPosition",
            beforeEvent: function (chart, args) {
                var e = args.event, n = e && e.native;
                if (!n || !(n.touches || n.changedTouches)) return;
                var t = (n.touches && n.touches[0]) || (n.changedTouches && n.changedTouches[0]);
                if (!t) return;
                var r = chart.canvas.getBoundingClientRect();
                if (!r.width || !r.height) return;
                e.x = (t.clientX - r.left) * chart.width / r.width;
                e.y = (t.clientY - r.top) * chart.height / r.height;
                var a = chart.chartArea;
                args.inChartArea = !!a && e.x >= a.left && e.x <= a.right && e.y >= a.top && e.y <= a.bottom;
            }
        });
    }

    // Tapping or clicking anywhere outside a graph clears its selected point.
    function clearChartSelection(chart) {
        if (!chart.getActiveElements().length && !(chart.tooltip && chart.tooltip.getActiveElements().length)) return;
        chart.setActiveElements([]);
        if (chart.tooltip) chart.tooltip.setActiveElements([], { x: 0, y: 0 });
        chart.update("none");
    }
    document.addEventListener("pointerdown", function (e) {
        if (typeof Chart === "undefined") return;
        Object.values(Chart.instances).forEach(function (chart) {
            if (chart.canvas && !chart.canvas.contains(e.target)) clearChartSelection(chart);
        });
    }, true);

    // New readings from Nightscout: redraw the graph, stats and the Today tab's averages.
    document.addEventListener("cgm:updated", function () {
        renderAll();
        document.dispatchEvent(new CustomEvent("pond:changed"));
    });

    // Ticking a task on the Today tab updates the graph's triangles.
    document.addEventListener("hub:saved", function () { renderChart(); });

    // Used by app.js when the Progress Pond tab is opened (the graph needs its real size).
    window.ProgressPond = {
        refresh: function () {
            renderAll();
        },
        // Re-read saved data (after cloud sync brings in changes from another device).
        reload: function () {
            loadStorage();
            renderAll();
            document.dispatchEvent(new CustomEvent("pond:changed"));
        },
        pdfReport: pdfReport,
        rangeSummary: rangeSummary,
        dayAverages: dayAverages,
        periodAverages: periodAverages,
        dailyMetrics: dailyMetrics,
        hopsBetween: hopsBetween,
        glucoseStats: glucoseStats,
        logsBetween: logsBetween,
        entryDayKey: entryDayKey,
        fmtG: fmtG,
        toUnit: toUnit,
        timeOfDayPattern: timeOfDayPattern,
        selectedDay: getSelectedDay,
        renderRangeChart: renderRangeChart,
        daysWithData: daysWithData,
        get data() {
            return pondData;
        }
    };
})();
