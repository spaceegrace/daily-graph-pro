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

        document.querySelectorAll(".drop-btn").forEach(function (btn, index) {
            btn.addEventListener("click", function () {
                var active = btn.classList.contains("active");

                if (active) {
                    btn.classList.remove("active");
                    pondData.waterCount = Math.max(0, pondData.waterCount - 1);
                    saveAndRefresh();
                } else {
                    btn.classList.add("active");
                    pondData.waterCount = index + 1;

                    addLog("waterLog", {
                        type: "water",
                        val: pondData.waterCount,
                        icon: "💧",
                        fullDate: currentFullDate(getSelectedTime())
                    });
                }
            });
        });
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

        return (
            now.toLocaleDateString([], {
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
            id: Date.now(),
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

        saveAndRefresh();
    }

    function addHop() {
        var input = document.getElementById("dailyInput");
        var priority = document.getElementById("priorityInput");

        if (!input || !input.value.trim()) return;

        pondData.daily.push({
            id: Date.now(),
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
                id: Date.now(),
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

        var val = parseInt(input.value, 10);
        if (!val) return;

        addLog("sugarLog", {
            type: "sugar",
            val: val,
            color:
                val < 70 || val > 250
                    ? "#ff4d4d"
                    : val > 180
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

    function clearWater() {
        pondData.waterCount = 0;
        pondData.waterLog = [];
        saveAndRefresh();
    }

    function clearDayKeepGoals() {
        if (!confirm("Clear today's logs and completed goals? Your active goal list will stay.")) return;

        pondData.history = [];

        pondData.moodLog = [];
        pondData.sugarLog = [];
        pondData.carbLog = [];
        pondData.waterLog = [];
        pondData.insulinLog = [];
        pondData.sleepLog = [];
        pondData.stressLog = [];
        pondData.energyLog = [];
        pondData.symptomLog = [];
        pondData.exerciseLog = [];

        pondData.waterCount = 0;

        resetTimePicker();
        saveAndRefresh();
    }

    function resetDayEverything() {
        if (!confirm("Reset the entire day? This clears active goals, completed goals, and all tracker data.")) return;

        pondData.daily = [];
        pondData.history = [];

        pondData.moodLog = [];
        pondData.sugarLog = [];
        pondData.carbLog = [];
        pondData.waterLog = [];
        pondData.insulinLog = [];
        pondData.sleepLog = [];
        pondData.stressLog = [];
        pondData.energyLog = [];
        pondData.symptomLog = [];
        pondData.exerciseLog = [];

        pondData.waterCount = 0;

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

    function calculateStabilityScore() {
        var sortedSugar = sortByLoggedTime(pondData.sugarLog);

        if (sortedSugar.length < 2) return 100;

        var totalVariation = 0;

        for (var i = 1; i < sortedSugar.length; i++) {
            totalVariation += Math.abs(sortedSugar[i].val - sortedSugar[i - 1].val);
        }

        var avgVariation = totalVariation / (sortedSugar.length - 1);

        return Math.max(0, Math.round(100 - avgVariation));
    }

    function calculateDailyStats() {
        var sugars = pondData.sugarLog.map(function (s) {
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
            stability: calculateStabilityScore()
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

    var sortedSugar = sortByLoggedTime(pondData.sugarLog);
    var sortedMood = sortByLoggedTime(pondData.moodLog);
    var sortedSleep = sortByLoggedTime(pondData.sleepLog);
    var sortedStress = sortByLoggedTime(pondData.stressLog);
    var sortedEnergy = sortByLoggedTime(pondData.energyLog);
    var sortedExercise = sortByLoggedTime(pondData.exerciseLog);

    var stats = calculateDailyStats();

   if (!stats) {
       if (
           sortedMood.length ||
           sortedSleep.length ||
           sortedStress.length ||
           sortedEnergy.length ||
           sortedExercise.length ||
           pondData.symptomLog.length
       ) {
           insights.push("You have health data logged. Add glucose readings too if you want blood sugar pattern insights.");
       } else {
           insights.push("Log more data to unlock gentle pattern insights 🌸");
       }

       return insights;
   }

    if (stats.max > 180) {
        insights.push(
            "Higher glucose appeared today. Compare nearby carbs, stress, sleep, or symptoms."
        );
    }

    if (stats.min < 70) {
        insights.push(
            "A lower glucose reading appeared today. It may help to compare it with meals, insulin, or energy."
        );
    }

    if (stats.stability >= 80) {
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
            return (s.sleepHours || s.val) < 6;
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

    if (pondData.symptomLog.length >= 2) {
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

        var goals = pondData.history.slice().reverse();
        var symptoms = pondData.symptomLog.slice().reverse();
        var sleep = pondData.sleepLog.slice().reverse();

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
            "Progress_Pond_Report_" + new Date().toISOString().slice(0, 10) + ".xlsx"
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
        var currentDate = document.getElementById("currentDate");

        if (currentDate) {
            currentDate.textContent = new Date().toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric"
            });
        }

        document.querySelectorAll(".drop-btn").forEach(function (btn, i) {
            if (i < pondData.waterCount) {
                btn.classList.add("active");
            } else {
                btn.classList.remove("active");
            }
        });

        var waterText = document.getElementById("waterCountText");

        if (waterText) {
            waterText.textContent = pondData.waterCount + " / 8";
        }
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

        var total = pondData.daily.length + pondData.history.length;
        var percent = total ? Math.round((pondData.history.length / total) * 100) : 0;

        var progress = document.getElementById("dailyProgress");
        var progressText = document.getElementById("dailyProgressText");

        if (progress) progress.style.width = percent + "%";
        if (progressText) progressText.textContent = percent + "%";
    }

    function renderAnalytics() {
        var stats = calculateDailyStats();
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
            stats.avg +
            "</div>" +
            "<div>⬆️ High: " +
            stats.max +
            "</div>" +
            "<div>⬇️ Low: " +
            stats.min +
            "</div>" +
            "<div>🌊 Stability: " +
            stats.stability +
            "%</div>";
    }

       function renderHistory() {
       var hopHistory = document.getElementById("dailyHistoryList");

       if (hopHistory) {
           var hopHtml = "";
   
           pondData.history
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

           hopHistory.innerHTML = hopHtml || '<p class="muted small">No completed goals yet.</p>';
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

       pushItems(pondData.moodLog, function (m) {
           return (m.icon || "") + " " + m.val;
       }, "mood");

       pushItems(pondData.sugarLog, function (s) {
           return "🩸 " + s.val + " mg/dL";
       }, "sugar");

       pushItems(pondData.carbLog, function (c) {
           return "🥣 " + c.val + "g carbs";
       }, "carb");

       pushItems(pondData.insulinLog, function (i) {
           return "💉 " + i.val + " units";
       }, "insulin");

       pushItems(pondData.sleepLog, function (sl) {
           return "😴 Sleep: " + (sl.sleepHours || sl.val) + " hrs, " + sl.sleepQuality;
       }, "sleep");

       pushItems(pondData.waterLog, function (w) {
           return "💧 Water #" + w.val;
       }, "water");

       pushItems(pondData.stressLog, function (s) {
           return "🧠 Stress: " + s.val;
       }, "stress");

       pushItems(pondData.energyLog, function (e) {
           return "⚡ Energy: " + e.val;
       }, "energy");

       pushItems(pondData.exerciseLog, function (ex) {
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

           tracker.innerHTML = trackerHtml || '<p class="muted small">No stats logged yet.</p>';
       }

       var symptomHistory = document.getElementById("symptomHistoryList");

       if (symptomHistory) {
           var symptomHtml = "";

           pondData.symptomLog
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

           symptomHistory.innerHTML = symptomHtml || '<p class="muted small">No symptoms logged yet.</p>';
       }
   }

    function renderChart() {
        var canvas = document.getElementById("healthChart");

        if (!canvas || typeof Chart === "undefined") return;

        var ctx = canvas.getContext("2d");

        var sortedSugar = sortByLoggedTime(pondData.sugarLog);
        var sortedMood = sortByLoggedTime(pondData.moodLog);
        var sortedCarbs = sortByLoggedTime(pondData.carbLog);
        var sortedWater = sortByLoggedTime(pondData.waterLog);
        var sortedInsulin = sortByLoggedTime(pondData.insulinLog);
        var sortedSleep = sortByLoggedTime(pondData.sleepLog);
        var sortedStress = sortByLoggedTime(pondData.stressLog);
        var sortedEnergy = sortByLoggedTime(pondData.energyLog);
        var sortedExercise = sortByLoggedTime(pondData.exerciseLog);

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
            .sort(function (a, b) {
                return timeToMinutes(a.fullDate) - timeToMinutes(b.fullDate);
            });

        var labels = [];

        allEntries.forEach(function (entry) {
            var t = getTime(entry.fullDate);
            if (labels.indexOf(t) === -1) labels.push(t);
        });

        var datasets = [];

        if (sortedSugar.length > 0) {
            datasets.push({
                label: "Glucose",
                data: sortedSugar.map(function (s) {
                    return { x: getTime(s.fullDate), y: s.val };
                }),
                borderColor: "#ef4444",
                backgroundColor: "#ef4444",
                tension: 0.3,
                yAxisID: "y"
            });
        }

        if (sortedMood.length > 0) {
            datasets.push({
                label: "Mood",
                data: sortedMood.map(function (m) {
                    return { x: getTime(m.fullDate), y: moodScores[m.val] || 5 };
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
                    return { x: getTime(c.fullDate), y: c.val };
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
                    return { x: getTime(w.fullDate), y: w.val };
                }),
                backgroundColor: "#00d4ff",
                pointStyle: "triangle",
                showLine: false,
                pointRadius: 8,
                yAxisID: "y"
            });
        }

        if (sortedInsulin.length > 0) {
            datasets.push({
                label: "Insulin",
                data: sortedInsulin.map(function (i) {
                    return { x: getTime(i.fullDate), y: i.val };
                }),
                backgroundColor: "#8b5cf6",
                pointStyle: "star",
                showLine: false,
                pointRadius: 10,
                yAxisID: "y"
            });
        }

        if (sortedSleep.length > 0) {
            datasets.push({
                label: "Sleep Hours",
                data: sortedSleep.map(function (sl) {
                    return { x: getTime(sl.fullDate), y: sl.sleepHours || sl.val };
                }),
                borderColor: "#6366f1",
                backgroundColor: "#6366f1",
                tension: 0.3,
                pointStyle: "circle",
                pointRadius: 7,
                yAxisID: "ySleep"
            });

            datasets.push({
                label: "Sleep Quality",
                data: sortedSleep.map(function (sl) {
                    return { x: getTime(sl.fullDate), y: sl.score || sleepQualityScores[sl.sleepQuality] || 5 };
                }),
                borderColor: "#a855f7",
                backgroundColor: "#a855f7",
                tension: 0.3,
                pointStyle: "rectRounded",
                pointRadius: 7,
                yAxisID: "yMood"
            });
        }

        if (sortedStress.length > 0) {
            datasets.push({
                label: "Stress",
                data: sortedStress.map(function (s) {
                    return { x: getTime(s.fullDate), y: s.score };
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
                    return { x: getTime(e.fullDate), y: e.score };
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
                    return { x: getTime(ex.fullDate), y: ex.duration };
                }),
                borderColor: "#3b82f6",
                backgroundColor: "#3b82f6",
                tension: 0.3,
                pointStyle: "circle",
                pointRadius: 7,
                yAxisID: "yExercise"
            });
        }

        if (pondChart) pondChart.destroy();

        var textColor = isDarkMode() ? "#ffe6f1" : "#4a2c3d";
        var gridColor = isDarkMode() ? "rgba(255, 230, 241, 0.12)" : "rgba(214, 51, 127, 0.10)";
        Chart.defaults.color = textColor;
        Chart.defaults.borderColor = gridColor;
        Chart.defaults.font.family = '"Nunito", system-ui, sans-serif';

        // Only show the axes that have data (keeps the graph roomy, especially on phones).
        var usedAxes = { y: true };
        datasets.forEach(function (d) { usedAxes[d.yAxisID] = true; });

        pondChart = new Chart(ctx, {
            type: "line",
            data: {
                datasets: datasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: {
                    mode: "nearest",
                    intersect: false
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
                            boxWidth: 10,
                            font: {
                                size: 10
                            }
                        }
                    },
                    tooltip: {
                        enabled: true
                    }
                }
            }
        });
    }
    // Used by app.js when the Progress Pond tab is opened (the graph needs its real size).
    window.ProgressPond = {
        refresh: function () {
            renderAll();
        },
        get data() {
            return pondData;
        }
    };
})();
