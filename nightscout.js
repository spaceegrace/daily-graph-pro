/* =========================================================
   NIGHTSCOUT (CGM) CONNECTION
   Reads your continuous glucose monitor readings from your own
   Nightscout site, with a read-only ("readable") access token,
   so they appear on the Progress Pond graph and in its stats,
   averages, insights and PDFs next to everything else you log.

   - Readings go straight from your Nightscout to this device.
   - The address, token and readings are kept only on this device
     (localStorage "NightscoutCGM_V1"); they are not part of Google
     Drive sync, so connect each device once.
   - The last 90 days are kept. The app checks for new readings
     when it opens and every 5 minutes while it's open.
   - Never use your API_SECRET here: make a token with the role
     "readable" (Nightscout menu > Admin Tools > Subjects).
========================================================== */

(function () {
    var STORE_KEY = "NightscoutCGM_V1";
    var KEEP_DAYS = 90;
    var FIRST_DAYS = 14;          // how far back to read when first connected
    var SYNC_EVERY_MS = 5 * 60 * 1000;
    var MAX_PER_REQUEST = 6000;   // about 3 weeks of 5-minute readings

    var ARROWS = {
        DoubleUp: "⇈", SingleUp: "↑", FortyFiveUp: "↗", Flat: "→",
        FortyFiveDown: "↘", SingleDown: "↓", DoubleDown: "⇊"
    };
    var TREND_WORDS = {
        DoubleUp: "rising fast", SingleUp: "rising", FortyFiveUp: "rising slowly", Flat: "steady",
        FortyFiveDown: "falling slowly", SingleDown: "falling", DoubleDown: "falling fast"
    };

    // { url, token, readings: [[seconds, mg/dL], ...] oldest first, latest: {date, sgv, direction}, lastSync, lastError }
    var store = load();
    var byDay = null;        // day key -> Progress Pond-shaped entries (built when needed)
    var syncing = null;
    var timer = null;

    function load() {
        try {
            var s = JSON.parse(localStorage.getItem(STORE_KEY));
            if (s && typeof s === "object") {
                if (!Array.isArray(s.readings)) s.readings = [];
                return s;
            }
        } catch (e) { /* start fresh */ }
        return { url: "", token: "", readings: [], latest: null, lastSync: 0, lastError: "" };
    }

    function save() {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify(store));
        } catch (e) {
            // Storage full: keep fewer days rather than failing.
            store.readings = store.readings.slice(Math.floor(store.readings.length / 2));
            try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e2) { /* give up quietly */ }
        }
    }

    function isConnected() { return !!(store.url && store.token); }

    function pad(n) { return String(n).padStart(2, "0"); }
    function dayKeyOf(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

    // "geacgm.mooo.com", "https://geacgm.mooo.com/", ".../api/v1" -> "https://geacgm.mooo.com"
    function normalizeUrl(raw) {
        var s = String(raw || "").trim();
        if (!s) return "";
        if (!/^https?:\/\//i.test(s)) s = "https://" + s;
        try {
            var u = new URL(s);
            var path = u.pathname.replace(/\/(api(\/v\d)?)?\/?$/i, "").replace(/\/+$/, "");
            return u.origin + path;
        } catch (e) {
            return "";
        }
    }

    // A pasted link like "https://site/?token=abc" carries the token too.
    function tokenFromUrl(raw) {
        var m = /[?&]token=([^&#\s]+)/i.exec(String(raw || ""));
        return m ? decodeURIComponent(m[1]) : "";
    }

    /* ---------- Readings for the Progress Pond ---------- */

    function buildIndex() {
        byDay = {};
        store.readings.forEach(function (r) {
            var d = new Date(r[0] * 1000);
            var key = dayKeyOf(d);
            (byDay[key] = byDay[key] || []).push({
                id: "cgm-" + r[0],
                day: key,
                type: "sugar",
                val: r[1],
                cgm: true,
                fullDate: key + " @ " + pad(d.getHours()) + ":" + pad(d.getMinutes())
            });
        });
    }

    // CGM readings between two day keys (inclusive), shaped like Progress Pond glucose entries.
    function readingsBetween(startKey, endKey) {
        if (!store.readings.length) return [];
        if (!byDay) buildIndex();
        var out = [];
        Object.keys(byDay).forEach(function (k) {
            if (k >= startKey && k <= endKey) out = out.concat(byDay[k]);
        });
        return out;
    }

    function daysWithReadings() {
        if (!store.readings.length) return [];
        if (!byDay) buildIndex();
        return Object.keys(byDay);
    }

    /* ---------- Talking to Nightscout ---------- */

    function apiUrl(since, count) {
        var q = "count=" + count +
            "&find%5Bdate%5D%5B%24gt%5D=" + since +
            "&token=" + encodeURIComponent(store.token);
        return store.url + "/api/v1/entries/sgv.json?" + q;
    }

    function friendlyError(err, status) {
        if (status === 401 || status === 403) {
            return "Nightscout didn't accept the token. Use the access token of a Subject with the role \"readable\" (Admin Tools > Subjects).";
        }
        if (status === 404) return "No Nightscout found at that address. Check it, e.g. https://yourname.mooo.com";
        if (status) return "Nightscout answered with an error (" + status + "). Try again in a minute.";
        if (typeof navigator !== "undefined" && navigator.onLine === false) return "You're offline. Readings will update when you're back online.";
        return "Couldn't reach Nightscout. Check the address, that the site opens in your browser, and that \"cors\" is in its ENABLE setting.";
    }

    function merge(entries) {
        var known = {};
        store.readings.forEach(function (r) { known[r[0]] = true; });
        var added = 0;
        entries.forEach(function (e) {
            var ms = Number(e.date || e.mills);
            var v = Number(e.sgv);
            if (!ms || !(v > 0) || (e.type && e.type !== "sgv")) return;
            var sec = Math.round(ms / 1000);
            if (!known[sec]) {
                known[sec] = true;
                store.readings.push([sec, Math.round(v)]);
                added++;
            }
            if (!store.latest || ms > store.latest.date) {
                store.latest = { date: ms, sgv: Math.round(v), direction: e.direction || "" };
            }
        });
        store.readings.sort(function (a, b) { return a[0] - b[0]; });
        var cutoff = Date.now() / 1000 - KEEP_DAYS * 86400;
        while (store.readings.length && store.readings[0][0] < cutoff) store.readings.shift();
        return added;
    }

    // Fetch readings newer than what we have. Resolves to the number of new readings.
    function sync() {
        if (!isConnected()) return Promise.resolve(0);
        if (syncing) return syncing;
        var newest = store.readings.length ? store.readings[store.readings.length - 1][0] * 1000 : 0;
        var since = newest || (Date.now() - FIRST_DAYS * 86400000);
        var count = Math.min(MAX_PER_REQUEST, Math.ceil((Date.now() - since) / 300000) + 50);
        setStatus("Checking Nightscout…");
        syncing = fetch(apiUrl(since, count), { headers: { Accept: "application/json" }, cache: "no-store" })
            .then(function (res) {
                if (!res.ok) {
                    var err = new Error("HTTP " + res.status);
                    err.status = res.status;
                    throw err;
                }
                return res.json();
            })
            .then(function (entries) {
                if (!Array.isArray(entries)) throw new Error("Unexpected answer");
                var added = merge(entries);
                store.lastSync = Date.now();
                store.lastError = "";
                save();
                if (added) {
                    byDay = null;
                    document.dispatchEvent(new CustomEvent("cgm:updated"));
                }
                renderStatus();
                return added;
            })
            .catch(function (err) {
                store.lastError = friendlyError(err, err && err.status);
                save();
                renderStatus();
                return 0;
            })
            .then(function (added) {
                syncing = null;
                return added;
            });
        return syncing;
    }

    function startTimer() {
        stopTimer();
        if (!isConnected()) return;
        timer = setInterval(function () {
            if (document.visibilityState !== "hidden") sync();
        }, SYNC_EVERY_MS);
    }

    function stopTimer() {
        if (timer) clearInterval(timer);
        timer = null;
    }

    /* ---------- Display ---------- */

    function $(id) { return document.getElementById(id); }

    function fmt(mg) {
        var pond = window.ProgressPond;
        return pond && pond.fmtG ? pond.fmtG(mg) : mg + " mg/dL";
    }

    function ago(ms) {
        var min = Math.round((Date.now() - ms) / 60000);
        if (min < 1) return "just now";
        if (min < 60) return min + " min ago";
        var h = Math.round(min / 60);
        if (h < 48) return h + " h ago";
        return Math.round(h / 24) + " days ago";
    }

    function latestText() {
        var l = store.latest;
        if (!l) return "";
        var arrow = ARROWS[l.direction] || "";
        return fmt(l.sgv) + (arrow ? " " + arrow : "") + " · " + ago(l.date);
    }

    function setStatus(text) {
        var el = $("nsStatus");
        if (el) el.textContent = text;
    }

    function renderStatus() {
        var connected = isConnected();
        var form = $("nsForm"), live = $("nsConnected");
        // A first connection that failed (e.g. a mistyped token) leaves the form open to fix it.
        if (form) form.hidden = connected && !(store.lastError && !store.readings.length);
        if (live) live.hidden = !connected;
        var site = $("nsSite");
        if (site) site.textContent = connected ? store.url.replace(/^https?:\/\//, "") : "";

        if (!connected) {
            setStatus("");
        } else if (store.lastError) {
            setStatus("⚠️ " + store.lastError);
        } else if (store.latest) {
            var stale = Date.now() - store.latest.date > 20 * 60000;
            setStatus((stale ? "⚠️ No new reading for a while. " : "✅ ") + "Latest: " + latestText() +
                ". " + store.readings.length + " readings saved on this device.");
        } else if (store.lastSync) {
            setStatus("Connected, but Nightscout has no readings from the last " + FIRST_DAYS + " days yet.");
        } else {
            setStatus("Connecting…");
        }

        var now = $("cgmNow");
        if (now) {
            var l = store.latest;
            if (connected && l) {
                var stale2 = Date.now() - l.date > 20 * 60000;
                now.hidden = false;
                now.classList.toggle("stale", stale2);
                now.textContent = "📡 CGM: " + latestText() + (TREND_WORDS[l.direction] ? " (" + TREND_WORDS[l.direction] + ")" : "");
            } else {
                now.hidden = true;
            }
        }
    }

    /* ---------- Settings ---------- */

    function connect(e) {
        e.preventDefault();
        var rawUrl = $("nsUrl").value;
        var url = normalizeUrl(rawUrl);
        var token = $("nsToken").value.trim() || tokenFromUrl(rawUrl);
        if (!url) { setStatus("Enter your Nightscout address, e.g. https://yourname.mooo.com"); return; }
        if (!token) { setStatus("Paste a readable access token (Admin Tools > Subjects in Nightscout)."); return; }
        var changedSite = url !== store.url;
        store.url = url;
        store.token = token;
        if (changedSite) { store.readings = []; store.latest = null; byDay = null; }
        store.lastSync = 0;
        store.lastError = "";
        save();
        $("nsToken").value = "";
        renderStatus();
        sync().then(startTimer);
    }

    function disconnect() {
        if (!confirm("Disconnect Nightscout on this device? Its CGM readings are removed from this device's graph (your Nightscout keeps them). Glucose you logged by hand stays.")) return;
        stopTimer();
        store = { url: "", token: "", readings: [], latest: null, lastSync: 0, lastError: "" };
        byDay = null;
        try { localStorage.removeItem(STORE_KEY); } catch (err) { /* ignore */ }
        var u = $("nsUrl");
        if (u) u.value = "";
        renderStatus();
        document.dispatchEvent(new CustomEvent("cgm:updated"));
    }

    document.addEventListener("DOMContentLoaded", function () {
        var form = $("nsForm");
        if (form) form.addEventListener("submit", connect);
        var now = $("nsSyncNow");
        if (now) now.addEventListener("click", function () { sync(); });
        var off = $("nsDisconnect");
        if (off) off.addEventListener("click", disconnect);
        if ($("nsUrl") && store.url) $("nsUrl").value = store.url;
        renderStatus();
        if (isConnected()) {
            sync();
            startTimer();
        }
        // Keep the "x min ago" text fresh.
        setInterval(renderStatus, 60000);
    });

    // Coming back to the app: get the latest readings straight away.
    document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible" && isConnected() && Date.now() - (store.lastSync || 0) > 60000) sync();
    });

    window.NightscoutCGM = {
        readingsBetween: readingsBetween,
        daysWithReadings: daysWithReadings,
        sync: sync,
        isConnected: isConnected,
        latest: function () { return store.latest; },
        _normalizeUrl: normalizeUrl
    };
})();
