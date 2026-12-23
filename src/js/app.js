async function locateUser(manual) {
  if (locBusy) return false;
  locBusy = true;
  const lb = $("#ploc");
  if (lb) lb.classList.add("busy");
  if (manual) flash(t("detecting"), "fa-location-crosshairs", 3000);
  let res = null;
  try {
    res = await bridge.detectLocation();
  } catch {}
  locBusy = false;
  if (lb) lb.classList.remove("busy");
  if (res && res.ok) {
    PR.auto = {
      lat: +res.lat,
      lng: +res.lng,
      city: res.city || "",
      region: res.region || "",
      country: res.country || "",
      day: dayKey(),
      ts: Date.now(),
    };
    S("pray", PR);
    ptc = { k: "", v: null };
    syncPrayDone();
    const label = autoLabel();
    if (tab === "set") {
      setPickerLabel("city", label, t("cityLabel", { name: label }));
      const b = $("#ploc");
      if (b) {
        b.classList.add("sel");
        const ic = b.querySelector("i");
        if (ic) ic.className = "fa-solid fa-location-dot";
      }
    }
    if (manual) flash(t("locationSet", { place: label }), "fa-location-dot", 4500);
    if (tab === "pray") show("pray");
    else upd();
    return true;
  }
  if (manual) flash(t("locationFailed"), "fa-location-crosshairs", 4000);
  return false;
}
function applyLook() {
  island.classList.remove(...LOOKS);
  island.classList.add(look);
}
function show(id) {
  closePicker();
  tab = id;
  bridge.statsSub(id === "mon");
  $("#tabs").innerHTML = TABS.map(([k, ic, key]) => {
    const n = t(key);
    return `<button data-t="${k}" class="${k === id ? "on" : ""}" title="${n}" aria-label="${n}"><i class="fa-solid ${ic}"></i></button>`;
  }).join("");
  view.onclick = view.onchange = view.onsubmit = null;
  if (id !== "tasks") editingId = null;
  view.dataset.hm = M.title ? "m" : "i";
  view.innerHTML = V[id]();
  lastAppStr = null;
  if (id === "mon") topKey = "";
  B[id] && B[id]();
  view.classList.remove("in");
  void view.offsetWidth;
  view.classList.add("in");
  panelH = -1;
  upd();
}
$("#tabs").onclick = (e) => {
  const b = e.target.closest("[data-t]");
  if (b) show(b.dataset.t);
};

function applyWater() {
  island.classList.toggle("water", Date.now() < waterUntil);
}
function flash(msg, icon = "fa-bell", ms = 4000) {
  markActivity();
  flashMsg = msg;
  flashIcon = icon;
  flashUntil = Date.now() + ms;
  bar();
  layout();
  clearTimeout(flashT);
  flashT = setTimeout(() => {
    applyWater();
    bar();
    layout();
  }, ms + 80);
}
function flashWater() {
  const ms = 10000;
  waterUntil = Date.now() + ms;
  applyWater();
  flash(t("waterMsg"), "fa-droplet", ms);
  setTimeout(() => {
    applyWater();
    bar();
    layout();
  }, ms + 120);
}
function open() {
  const a = document.activeElement?.tagName;
  island.classList.toggle(
    "open",
    !held && (hover || a === "INPUT" || a === "SELECT" || a === "TEXTAREA"),
  );
  layout();
}

/* wide flexible notch: collapsed is a short wide pill, open panes widen instead of scrolling.
         The panel is laid out at its final width right away (and centered) so the open animation
         never reflows content or re-measures mid-transition. */
function layout(remeasure = false) {
  const isOpen = island.classList.contains("open"),
    wasLine = island.classList.contains("line"),
    now = Date.now(),
    flashing = now < flashUntil,
    wet = now < waterUntil;
  const line =
    !isOpen && !flashing && !wet && (idle === "line" || (idle === "auto" && fg === "app"));
  let w, h;
  if (isOpen) {
    w = OW[tab] ? OW[tab]() : 520;
    w = Math.max(220, Math.min(w, availW));
    const panel = $("#panel");
    if (panel) {
      const pw = w + "px";
      if (panel.style.width !== pw) {
        panel.style.width = pw;
        remeasure = true;
      }
    }
    if (remeasure || panelH < 0) panelH = panel ? panel.offsetHeight : 0;
    h = 28 + Math.max(0, panelH);
  } else if (line) {
    w = 96;
    h = 4;
  } else {
    cv.font = barFont(isArabic(barText));
    w = Math.max(210, Math.min(520, Math.ceil(cv.measureText(barText).width) + 100));
    w = Math.max(220, Math.min(w, availW));
    h = 28;
  }
  /* snap line <-> notch so returning to the desktop feels immediate */
  const snap = !isOpen && wasLine !== line;
  if (snap) {
    island.classList.add("snap");
    clearTimeout(snapT);
  }
  island.classList.toggle("line", line);
  const br = "30px";
  const k = w + "x" + h + "x" + br;
  if (k !== lay) {
    lay = k;
    island.style.width = w + "px";
    island.style.height = h + "px";
    island.style.borderRadius = br;
  }
  if (snap) snapT = setTimeout(() => island.classList.remove("snap"), 140);
  /* Keep the native window on a fixed envelope so switching sections never
           resizes/re-centers it mid-animation. Opening grows it before the hover
           delay ends, and closing holds it open until the collapse animation is done
           so the shrinking island is never clipped by the native window. */
  let sendW, sendH;
  if (isOpen) {
    openEnvW = Math.max(openEnvW, 900, w);
    openEnvH = Math.max(openEnvH, 430, h);
    envHold = true;
    clearTimeout(envT);
    envT = null;
    sendW = Math.min(availW, Math.max(900, openEnvW));
    sendH = openEnvH;
    if (sendW !== sentW || sendH !== sentH) {
      sentW = sendW;
      sentH = sendH;
      bridge.setSize(sendW, sendH);
    }
  } else if (!envHold) {
    /* Keep the width fixed even when collapsed: resizing the native window
             horizontally re-centers it and makes the island jump sideways. */
    sendW = Math.min(availW, Math.max(900, openEnvW));
    sendH = 28;
    if (sendW !== sentW || sendH !== sentH) {
      sentW = sendW;
      sentH = sendH;
      bridge.setSize(sendW, sendH);
    }
  } else if (!envT) {
    envT = setTimeout(() => {
      envT = null;
      envHold = false;
      openEnvH = 0;
      const sw = Math.min(availW, Math.max(900, openEnvW)),
        sh = 28;
      if (sw !== sentW || sh !== sentH) {
        sentW = sw;
        sentH = sh;
        bridge.setSize(sw, sh);
      }
    }, 340);
  }
}

/* Size the native window for the current tab before the open animation starts. */
function preOpenEnvelope() {
  const w = Math.max(220, Math.min(OW[tab] ? OW[tab]() : 520, availW));
  const panel = $("#panel");
  let ph = 0;
  if (panel) {
    const pw = w + "px";
    if (panel.style.width !== pw) {
      panel.style.width = pw;
      panelH = -1;
    }
    ph = panel.offsetHeight || 0;
  }
  openEnvW = Math.max(openEnvW, 900, w);
  openEnvH = Math.max(openEnvH, 430, 28 + Math.max(0, ph));
  envHold = true;
  clearTimeout(envT);
  envT = null;
  const sendW = Math.min(availW, Math.max(900, openEnvW)),
    sendH = openEnvH;
  if (sendW !== sentW || sendH !== sentH) {
    sentW = sendW;
    sentH = sendH;
    bridge.setSize(sendW, sendH);
  }
}

/* Quran radio playback (independent of the external media session M) */
function radioEl() {
  return $("#radio");
}
function radioStatus() {
  const st = $("#rdstatus"),
    btn = $("#rdb"),
    retry = $("#rdr"),
    card = $("#radiocard");
  const text = radioStatusText();
  if (st) st.textContent = text;
  const homes = $("#homerstatus");
  if (homes) homes.textContent = text;
  if (card) {
    card.classList.toggle("playing", radioPhase === "playing");
    card.classList.toggle("buffering", radioPhase === "buffering");
    card.classList.toggle("error", radioPhase === "error");
  }
  const pp = radioActive() ? "fa-pause" : "fa-play";
  if (btn) {
    const i = btn.querySelector("i");
    if (i) i.className = "fa-solid " + pp;
  }
  const rpp = $("#rpp");
  if (rpp) rpp.className = "fa-solid " + pp;
  if (retry) retry.hidden = radioPhase !== "error";
  // The Home media card switches between the radio card and the OS media card.
  if (tab === "home") {
    const want = radioActive() ? "r" : "m";
    if (($("#home-radio") ? "r" : "m") !== want) show("home");
  }
  bar();
}
function radioStart() {
  const a = radioEl();
  if (!a) return;
  clearTimeout(radioT);
  radioT = null;
  radioRetryPending = false;
  radioTries = 0;
  radioPhase = "buffering";
  radioStatus();
  const station = RADIO_STATIONS.find((s) => s.id === radioStation) || RADIO_STATIONS[0];
  S("radioStation", station.id);
  a.src = station.url;
  a.load();
  a.play().catch(() => radioFail());
}
function radioFail() {
  // A failing play() promise and the element's error/stalled events can fire
  // together for the same outage; only schedule one retry per attempt.
  if (radioRetryPending) return;
  if (radioPhase !== "buffering" && radioPhase !== "playing") return;
  const a = radioEl();
  if (a) a.pause();
  const delay = radioRetryDelay(radioTries);
  radioTries++;
  if (!delay) {
    radioPhase = "error";
    radioStatus();
    return;
  }
  radioPhase = "buffering";
  radioStatus();
  radioRetryPending = true;
  radioT = setTimeout(() => {
    radioT = null;
    radioRetryPending = false;
    if (!a || radioPhase !== "buffering") return;
    a.load();
    a.play().catch(() => radioFail());
  }, delay);
}
function radioStop() {
  clearTimeout(radioT);
  radioT = null;
  radioRetryPending = false;
  const a = radioEl();
  if (a) {
    a.pause();
    a.removeAttribute("src");
    a.load();
  }
  radioPhase = "stopped";
  radioTries = 0;
  radioStatus();
}

/* ---------- OLED pixel shift + idle hiding ---------- */
function applyShift() {
  island.style.setProperty("--psx", shiftX + "px");
  island.style.setProperty("--psy", shiftY + "px");
}
function scheduleShift() {
  clearTimeout(shiftT);
  if (!pixelShift) {
    shiftX = 0;
    shiftY = 0;
    applyShift();
    return;
  }
  shiftT = setTimeout(
    () => {
      const n = nextShift(shiftX, shiftY, shiftDX, shiftDY, PIXEL_SHIFT_LIMIT);
      shiftX = n.x;
      shiftY = n.y;
      shiftDX = n.dx;
      shiftDY = n.dy;
      applyShift();
      scheduleShift();
    },
    30000 + Math.random() * 30000,
  );
}
function setIdleHidden(hidden) {
  idleHidden = hidden;
  island.classList.toggle("idle-hidden", hidden);
}
function markActivity() {
  if (idleHidden) setIdleHidden(false);
  clearTimeout(idleT);
  if (!idleHide) return;
  idleT = setTimeout(() => setIdleHidden(true), idleAfter * 60000);
}
["mousemove", "pointerdown", "keydown", "wheel"].forEach((ev) =>
  document.addEventListener(ev, markActivity, { passive: true }),
);

function bar() {
  let ic = "",
    tx = clock(),
    eq = false,
    content = false;
  const np = nextPrayer();
  const flashOn = Date.now() < flashUntil;
  if (flashOn) {
    ic = `<i class="fa-solid ${flashIcon}"></i>`;
    tx = flashMsg;
  } else if (f.run) {
    ic = '<i class="fa-solid fa-stopwatch"></i>';
    tx = fmt(f.t);
  } else if (M.status === "Playing" && M.title) {
    ic = M.art ? `<img src="${M.art}">` : '<i class="fa-solid fa-music"></i>';
    tx = M.title;
    eq = true;
    content = true;
  } else if (radioPhase === "playing") {
    ic = '<i class="fa-solid fa-tower-broadcast"></i>';
    tx = t("quranRadio");
    eq = true;
    content = true;
  } else if (np.left <= 15) {
    ic = '<i class="fa-solid fa-mosque"></i>';
    tx = t("prayerIn", {
      name: lang === "ar" ? np.ar : np.n,
      min: Math.ceil(np.left),
    });
  } else {
    const a = tasks.find((x) => !x.done && isNow(x));
    if (a) {
      ic = '<i class="fa-solid fa-circle-dot"></i>';
      tx = a.t;
      content = true;
    }
  }
  barText = tx;
  const key = barCacheKey(flashOn, ic, tx, eq, content);
  if (key === barKey) return;
  barKey = key;
  $("#bl").innerHTML = ic;
  const bt = $("#bt");
  if (content) setText(bt, tx);
  else {
    bt.textContent = tx;
    bt.removeAttribute("lang");
    bt.removeAttribute("dir");
  }
  $("#br").innerHTML = eq ? '<span class="eq"><i></i><i></i><i></i></span>' : "";
}

function applyArt() {
  if (M.art === lastArt) return;
  lastArt = M.art;
  const amb = $("#amb");
  if (amb) amb.style.backgroundImage = M.amb || "none";
  island.classList.toggle("has-art", !!M.amb);
}

function updateVolHud() {
  const pop = $("#volpop");
  if (!pop) return;
  const v = clamp(Math.round(vol.value + vol.pending), 0, 100);
  pop.classList.toggle("show", Date.now() < vol.until);
  const bar = $("#volbar");
  if (bar) bar.style.width = v + "%";
  const pct = $("#volpct");
  if (pct) pct.textContent = v + "%";
  const ic = $("#volic");
  if (ic)
    ic.className =
      "fa-solid " + (v === 0 ? "fa-volume-xmark" : v < 45 ? "fa-volume-low" : "fa-volume-high");
}
function nudgeVolume(dir) {
  if (!dir) return;
  vol.pending = clamp(vol.pending + dir * 2, -100, 100);
  vol.until = Date.now() + 2200;
  updateVolHud();
  bridge.volume(dir);
  clearTimeout(vol.hideT);
  vol.hideT = setTimeout(updateVolHud, 2300);
}
view.addEventListener(
  "wheel",
  (e) => {
    if (tab !== "home" || !M.title) return;
    const dir = e.deltaY < 0 ? 1 : -1;
    e.preventDefault();
    nudgeVolume(dir);
  },
  { passive: false },
);

function mediaUI() {
  if (tab === "home" && view.dataset.hm !== (M.title ? "m" : "i")) {
    show("home");
    return;
  }
  if (!$("#ttl")) return;
  const a = appInfo(M.app),
    pos = curPos();
  setText($("#ttl"), M.title);
  setText($("#artist"), M.artist || M.album || "");
  const appStr = M.app ? `<i class="${a.icon}"></i> ${esc(a.name)}` : "";
  if (appStr !== lastAppStr) {
    const appEl = $("#app");
    if (appEl) appEl.innerHTML = appStr;
    lastAppStr = appStr;
  }
  const ppi = $("#pp"),
    ppCls = "fa-solid " + (M.status === "Playing" ? "fa-pause" : "fa-play");
  if (ppi && ppi.className !== ppCls) ppi.className = ppCls;
  const img = $("#cimg");
  if (img && img.dataset.v !== String(artVer)) {
    img.dataset.v = String(artVer);
    if (M.art) img.src = M.art;
    else img.removeAttribute("src");
    img.classList.toggle("on", !!M.art);
  }
  const p0 = $("#p0"),
    p1 = $("#p1"),
    pf = $("#pf");
  if (p0) {
    const s = fmt(Math.floor(pos));
    if (p0.textContent !== s) p0.textContent = s;
  }
  if (p1) {
    const s = M.dur ? fmt(M.dur) : "--:--";
    if (p1.textContent !== s) p1.textContent = s;
  }
  if (pf) {
    const s = (M.dur ? Math.min(100, (pos / M.dur) * 100) : 0) + "%";
    if (pf.style.width !== s) pf.style.width = s;
  }
  updateVolHud();
}
function mediaFrame() {
  const active =
    tab === "home" && M.title && M.status === "Playing" && island.classList.contains("open");
  if (active) {
    const pos = curPos(),
      pf = $("#pf"),
      p0 = $("#p0");
    if (pf) pf.style.width = (M.dur ? Math.min(100, (pos / M.dur) * 100) : 0) + "%";
    if (p0) {
      const s = fmt(Math.floor(pos));
      if (p0.textContent !== s) p0.textContent = s;
    }
  }
  /* poll at frame rate only while the progress bar is visible; idle cheaply otherwise */
  if (active) requestAnimationFrame(mediaFrame);
  else setTimeout(mediaFrame, 1000);
}

/* Click or drag the progress bar to seek the current media session. */
function bindSeek(el) {
  if (!el) return;
  let dragging = false;
  const seekTo = (e) => {
    if (!M.dur) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const pos = clamp((e.clientX - r.left) / r.width, 0, 1) * M.dur;
    M.pos = pos;
    M.t0 = Date.now();
    seekHold = { pos, until: Date.now() + 1200 };
    upd();
    bridge.seek(pos);
  };
  el.addEventListener("pointerdown", (e) => {
    if (!M.dur) return;
    dragging = true;
    el.setPointerCapture?.(e.pointerId);
    seekTo(e);
    e.preventDefault();
  });
  el.addEventListener("pointermove", (e) => {
    if (dragging) seekTo(e);
  });
  const end = () => {
    dragging = false;
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
}

function upd() {
  const d = new Date(),
    set = (id, v) => {
      const el = $(id);
      if (el) el.textContent = v;
    };
  bar();
  mediaUI();
  set("#clk", clock(d));
  set(
    "#dt",
    d.toLocaleDateString(locale(), {
      weekday: "long",
      day: "numeric",
      month: "long",
    }),
  );
  const nx = $("#nx");
  if (nx) {
    const n = hm(d),
      tk = tasks.filter((x) => !x.done && x.s && x.e > n).sort((a, b) => a.s.localeCompare(b.s))[0];
    nx.hidden = !tk;
    if (tk)
      nx.innerHTML = `<i class="fa-solid fa-calendar-day"></i><span lang="${isArabic(tk.t) ? "ar" : "en"}" dir="auto">${esc(tk.t)}</span><span dir="ltr">· ${displayTime(tk.s)}</span>`;
  }
  if ($("#dial")) {
    const sw = f.mode === "sw",
      p = sw ? ((f.t % 60) / 60) * 100 : (1 - f.t / total()) * 100;
    $("#dial").style.setProperty("--p", p.toFixed(1));
    $("#liq").classList.toggle("z", p < 1);
    const ft = $("#ft"),
      ftxt = fmt(Math.max(0, f.t));
    if (ft && ft.textContent !== ftxt) ft.textContent = ftxt;
    const fs = $("#fs"),
      fmode = f.run ? "pause" : "start";
    if (fs && fs.dataset.v !== fmode) {
      fs.dataset.v = fmode;
      fs.innerHTML = f.run
        ? `<i class="fa-solid fa-pause"></i> ${t("pause")}`
        : `<i class="fa-solid fa-play"></i> ${t("start")}`;
    }
    const fp = $("#fpomo");
    if (fp) fp.hidden = sw;
    const sk = $("#fskip");
    if (sk) sk.hidden = sw;
    const dots = $("#dots");
    if (dots) {
      dots.hidden = sw;
      const full = f.phase === "long" ? 4 : f.rounds % 4,
        dkey = String(full);
      if (dots.dataset.v !== dkey) {
        dots.dataset.v = dkey;
        dots.innerHTML = [0, 1, 2, 3]
          .map((i) => `<i class="${i < full ? "on" : ""}"></i>`)
          .join("");
      }
    }
    const fd = $("#fdur");
    if (fd) {
      const dtxt = `${pm[f.phase]} ${t("minutesShort")}`;
      if (fd.textContent !== dtxt) fd.textContent = dtxt;
    }
    const fa = $("#fauto");
    if (fa && fa.checked !== !!pm.auto) fa.checked = !!pm.auto;
    document
      .querySelectorAll("[data-tmode]")
      .forEach((b) => b.classList.toggle("sel", b.dataset.tmode === f.mode));
    document
      .querySelectorAll("[data-phase]")
      .forEach((b) => b.classList.toggle("sel", !sw && b.dataset.phase === f.phase));
  }
  if ($("#pnx")) {
    const n = nextPrayer(),
      s = Math.round(n.left * 60);
    set("#pnx-en", n.n);
    set("#pnx-ar", n.ar);
    set(
      "#pcd",
      s >= 3600
        ? `${Math.floor(s / 3600)} ${t("hourShort")} ${pad(Math.floor((s % 3600) / 60))} ${t("minuteShort")}`
        : fmt(s),
    );
    const nowM = d.getHours() * 60 + d.getMinutes();
    document.querySelectorAll("[data-p]").forEach((li) => {
      const x = ptoday().find((p) => p.id === li.dataset.p);
      if (!x) return;
      const dn = prayDone.ids.includes(x.id);
      li.classList.toggle("done", dn);
      li.classList.toggle("now", x.id === n.id);
      li.classList.toggle("past", x.m <= nowM && x.id !== n.id && !dn);
    });
  }
  document
    .querySelectorAll("[data-lang]")
    .forEach((b) => b.classList.toggle("sel", b.dataset.lang === lang));
  document
    .querySelectorAll("[data-look]")
    .forEach((b) => b.classList.toggle("sel", b.dataset.look === look));
  document
    .querySelectorAll("[data-idle]")
    .forEach((b) => b.classList.toggle("sel", b.dataset.idle === idle));
  monUI();
  applyWater();
  updateVolHud();
  layout();
}

function tick() {
  const d = new Date(),
    nowM = d.getHours() * 60 + d.getMinutes(),
    ds = dayKey(d),
    now = Date.now();
  pruneNotified(ds);
  if (f.run) {
    if (f.mode === "sw") f.t += 1;
    else {
      f.t -= 1;
      if (f.t <= 0) {
        f.t = 0;
        advancePhase();
      }
    }
  }
  let tasksChanged = false;
  tasks.forEach((x) => {
    if (x.done && x.repeat) {
      const ok = occKey(x, d);
      if (ok && x.doneOcc && x.doneOcc !== ok) {
        x.done = false;
        delete x.doneOcc;
        delete x.snoozeAt;
        tasksChanged = true;
        clearNotified(x.id);
      }
    }
    if (!x.done && x.snoozeAt && now >= x.snoozeAt) {
      delete x.snoozeAt;
      tasksChanged = true;
      flash(t("taskAtTime", { task: x.t }), "fa-clock", 8000);
    }
  });
  if (tasksChanged) {
    S("tasks", tasks);
    if (tab === "tasks" && editingId == null) drawTasks();
  }
  tasks.forEach((x) => {
    if (x.done || !x.s || !occToday(x, d)) return;
    const [h, mi] = x.s.split(":").map(Number),
      startMin = h * 60 + mi;
    const eh = x.e ? +x.e.split(":")[0] : 0,
      em = x.e ? +x.e.split(":")[1] : 0,
      endMin = eh * 60 + em;
    if (nowM === startMin - 5 && !notified.has(`t${x.id}|${ds}|5`)) {
      notified.add(`t${x.id}|${ds}|5`);
      flash(t("startsIn5", { task: x.t }), "fa-bell", 5000);
    }
    if (nowM === startMin && !notified.has(`t${x.id}|${ds}|at`)) {
      notified.add(`t${x.id}|${ds}|at`);
      flash(t("taskAtTime", { task: x.t }), "fa-bell", 7000);
    }
    if (x.e && nowM === endMin && !notified.has(`t${x.id}|${ds}|end`)) {
      notified.add(`t${x.id}|${ds}|end`);
      flash(t("taskUnfinished", { task: x.t }), "fa-circle-exclamation", 7000);
    }
  });
  const openNow = tasks.filter((x) => !x.done && occToday(x, d));
  if (
    openNow.length &&
    now - lastNag >= 20 * 60000 &&
    now >= flashUntil &&
    now >= waterUntil &&
    editingId == null
  ) {
    lastNag = now;
    flash(
      openNow.length === 1
        ? t("tasksUnfinishedOne", { task: openNow[0].t })
        : t("tasksUnfinished", { n: openNow.length }),
      "fa-list-check",
      6000,
    );
  }

  syncPrayDone(d);
  ptoday()
    .filter((x) => PRAYER_IDS.includes(x.id))
    .forEach((x) => {
      const nm = lang === "ar" ? x.ar : x.n,
        done = prayDone.ids.includes(x.id),
        elapsed = nowM - x.m,
        key = ds + x.id;
      if (nowM === x.m) {
        if (!notified.has(key + "now")) {
          notified.add(key + "now");
          notified.add(key + "late");
          if (!done) {
            flash(t("timeForPrayer", { name: nm }), "fa-mosque", 12000);
            if (PR.sound) chime();
          }
        }
      } else if (elapsed > 0 && elapsed < 10 && !done && !notified.has(key + "late")) {
        notified.add(key + "late");
        flash(t("timeForPrayer", { name: nm }), "fa-mosque", 7000);
        if (PR.sound) chime();
      }
      if (PR.pre && x.m - nowM === 10 && !notified.has(key + "p")) {
        notified.add(key + "p");
        flash(t("prayerIn10", { name: nm }), "fa-mosque", 6000);
      }
    });
  /* remind to pray the prayer whose time we are in right now (Asr between Asr and Maghrib, etc.) */
  const cur = activePrayer(d);
  if (cur && !prayDone.ids.includes(cur.id)) {
    const elapsed = nowM - cur.m;
    if (elapsed >= 10 && (elapsed - 10) % 20 === 0) {
      const nk = ds + cur.id + "u" + Math.floor((elapsed - 10) / 20);
      if (!notified.has(nk)) {
        notified.add(nk);
        flash(t("prayerDue", { name: lang === "ar" ? cur.ar : cur.n }), "fa-mosque", 6000);
      }
    }
  }

  if (water.on && now - water.last >= water.every * 60000 && now >= flashUntil) {
    water.last = now;
    S("water", water);
    flashWater();
  }
  const a = tasks.find((x) => !x.done && isNow(x)),
    id = a ? a.id : null;
  if (id !== activeId) {
    activeId = id;
    if (a && now >= flashUntil) flash(t("nowTask", { task: a.t }), "fa-circle-dot", 5000);
    if (tab === "tasks" && editingId == null) drawTasks();
  }
  upd();
}

/* hover zone: a thin line is hard to hit, so the hot area is padded around whatever shape is showing.
   While open, the padding matches the native window envelope so grazing the edge does not close it. */
function zone(e) {
  const r = island.getBoundingClientRect(),
    ln = island.classList.contains("line"),
    op = island.classList.contains("open"),
    px = ln ? 34 : op ? 40 : 6,
    py = ln ? 12 : op ? 30 : 6;
  return (
    e.clientX >= r.left - px &&
    e.clientX <= r.right + px &&
    e.clientY >= r.top - py &&
    e.clientY <= r.bottom + py
  );
}
function leaveHover() {
  inside = false;
  bridge.ignore(true);
  clearTimeout(ht);
  ht = setTimeout(() => {
    closePicker();
    hover = false;
    open();
    bridge.watchCursor(false);
  }, 80);
}
function trackHover(x, y) {
  markActivity();
  const z = zone({ clientX: x, clientY: y });
  if (z && !inside) {
    inside = true;
    preOpenEnvelope();
    bridge.ignore(false);
    bridge.watchCursor(true);
    held = false;
    clearTimeout(ht);
    ht = setTimeout(() => {
      hover = true;
      open();
    }, 90);
  } else if (!z && inside) {
    leaveHover();
  }
}
document.addEventListener("mousemove", (e) => {
  trackHover(e.clientX, e.clientY);
  const el = e.target.closest?.(".fx");
  if (el) {
    const q = el.getBoundingClientRect();
    el.style.setProperty("--mx", e.clientX - q.left + "px");
    el.style.setProperty("--my", e.clientY - q.top + "px");
  }
});
bridge.onCursorPosition(({ x, y }) => trackHover(x, y));
document.addEventListener("mouseleave", () => {
  if (inside) leaveHover();
});
document.addEventListener("keydown", (e) => {
  if (e.target.closest && e.target.closest(".tedit")) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      editingId = null;
      drawTasks();
    }
    return;
  }
  if (e.key === "Escape") {
    if (openPicker) {
      e.preventDefault();
      closePicker(true);
      return;
    }
    held = true;
    document.activeElement?.blur();
    open();
  } else if (openPicker && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
    const options = Array.from($("#setting-menu").querySelectorAll(".setting-option")),
      current = options.indexOf(document.activeElement),
      direction = e.key === "ArrowDown" ? 1 : -1,
      next =
        current < 0
          ? direction > 0
            ? 0
            : options.length - 1
          : (current + direction + options.length) % options.length;
    options[next]?.focus();
    e.preventDefault();
  }
});
document.addEventListener("pointerdown", (e) => {
  if (openPicker && !e.target.closest("#setting-menu, [data-picker]")) closePicker();
});
document.addEventListener("focusout", () => setTimeout(open, 50));

function pushHist(s) {
  const push = (a, v) => {
    a.push(+v || 0);
    if (a.length > 24) a.shift();
  };
  push(hist.cpu, s.cpu);
  push(hist.ram, s.ram);
  push(hist.rx, s.rx);
  push(hist.tx, s.tx);
}
bridge.onStats((s) => {
  stats = s;
  pushHist(s);
  upd();
});
bridge.onClip((text) => {
  if (clipPins.includes(text)) return;
  clips = [text, ...clips.filter((c) => c !== text)].slice(0, 15);
  S("clips", clips);
  if (tab === "clip") {
    drawClips();
    layout();
  }
});
bridge.onClipSkip(() => flash(t("clipSkipped"), "fa-shield-halved", 3500));
bridge.onVolume((v) => {
  if (!Number.isFinite(+v)) return;
  vol.value = clamp(+v, 0, 100);
  vol.pending = 0;
  vol.until = Date.now() + 1500;
  updateVolHud();
  clearTimeout(vol.hideT);
  vol.hideT = setTimeout(updateVolHud, 1600);
});
bridge.onMedia((d) => {
  if (typeof d.full === "boolean") {
    if (d.full && !lastFull) {
      inside = false;
      hover = false;
      clearTimeout(ht);
      closePicker();
      open();
    }
    if (!d.full && lastFull) {
      inside = false;
      hover = false;
      bridge.ignore(true);
    }
    lastFull = d.full;
  }
  if (d.fg && d.fg !== "self") fg = d.fg;
  if (d.fgOnly) {
    bar();
    layout();
    return;
  }
  const now = Date.now();
  if (d.none) {
    mediaHold = null;
    M = {
      ...M,
      title: "",
      artist: "",
      album: "",
      app: "",
      status: "Stopped",
      pos: 0,
      dur: 0,
      art: null,
      amb: null,
    };
  } else {
    const sameTrack = d.title === M.title && (d.artist || "") === (M.artist || "");
    let status = d.status;
    if (mediaHold) {
      if (now < mediaHold.until && sameTrack) {
        if (d.status === mediaHold.status) mediaHold = null;
        else status = mediaHold.status;
      } else mediaHold = null;
    }
    const sync = status === d.status;
    let pos = d.pos;
    if (sync && sameTrack && !d.new && status === "Playing" && M.status === "Playing") {
      if (seekHold && now < seekHold.until) pos = seekHold.pos;
      else {
        seekHold = null;
        pos = smoothPos(M.pos + (now - M.t0) / 1000, d.pos, true);
      }
    } else {
      seekHold = null;
    }
    M = {
      ...M,
      title: d.title,
      artist: d.artist,
      album: d.album,
      app: d.app,
      status,
      ...(sync ? { pos, dur: d.dur, t0: now } : {}),
    };
    if (d.new) {
      M.art = null;
      M.amb = null;
      artVer++;
      artSeq++;
    }
    if (d.thumb) {
      const seq = artSeq;
      shrink(`data:${d.mime || "image/jpeg"};base64,${d.thumb}`, (a, b) => {
        if (seq !== artSeq) return;
        M.art = a;
        M.amb = b;
        artVer++;
        applyArt();
        upd();
      });
    }
  }
  applyArt();
  upd();
});
/* recorder lifecycle: recording / stopped / error events */
let recPhase = null,
  recElapsed = 0,
  recFile = null,
  recError = null,
  recTimer = null;
function setRecStatus() {
  const el = $("#rectatus");
  if (!el) return;
  if (recPhase === "recording") {
    el.textContent =
      t("recRecording") + " · " + t("recElapsed", { s: Math.floor(recElapsed / 1000) });
  } else if (recPhase === "stopped") {
    el.textContent = t("recStopped") + (recFile ? " · " + recFile : "");
  } else if (recPhase === "error") {
    el.textContent = t("recError") + " · " + (recError || "");
  } else {
    el.textContent = "";
  }
}
function startRecTimer() {
  clearInterval(recTimer);
  recTimer = setInterval(() => {
    recElapsed += 1000;
    setRecStatus();
  }, 1000);
}
bridge.onEvent("recording", () => {
  recPhase = "recording";
  recElapsed = 0;
  recFile = null;
  recError = null;
  startRecTimer();
  setRecStatus();
});
bridge.onEvent("stopped", (e) => {
  clearInterval(recTimer);
  recPhase = "stopped";
  recFile = e && e.file ? e.file : null;
  setRecStatus();
});
bridge.onEvent("error", (e) => {
  clearInterval(recTimer);
  recPhase = "error";
  recError = e && e.message ? e.message : "";
  setRecStatus();
});
/* updater: check → download/install → ready/error */
let updPhase = "idle",
  updVersion = null,
  updPct = 0,
  updError = null;
function drawUpdate() {
  const st = $("#updstatus"),
    go = $("#updgo");
  if (st) {
    st.textContent =
      updPhase === "checking"
        ? t("updChecking")
        : updPhase === "latest"
          ? t("updLatest")
          : updPhase === "available"
            ? t("updAvailable", { v: updVersion || "" })
            : updPhase === "downloading"
              ? t("updDownloading", { p: updPct })
              : updPhase === "ready"
                ? t("updReady")
                : updPhase === "error"
                  ? t("updError") + (updError ? " · " + updError : "")
                  : "";
  }
  if (go) {
    const ready = updPhase === "ready";
    const show = updPhase === "available" || ready;
    go.hidden = !show;
    if (show) {
      go.innerHTML = `<i class="fa-solid ${ready ? "fa-rotate-right" : "fa-download"}"></i> ${t(ready ? "restartNow" : "installUpdate")}`;
      go.disabled = false;
    }
  }
}
function checkUpdates() {
  updPhase = "checking";
  updError = null;
  drawUpdate();
  bridge
    .updateCheck()
    .then((r) => {
      updVersion = r && r.available ? r.available : null;
      updPhase = updVersion ? "available" : "latest";
      drawUpdate();
    })
    .catch((e) => {
      updPhase = "error";
      updError = String(e);
      drawUpdate();
    });
}
function installUpdate() {
  updPhase = "downloading";
  updPct = 0;
  drawUpdate();
  bridge.updateInstall().catch((e) => {
    updPhase = "error";
    updError = String(e);
    drawUpdate();
  });
}
function restartUpdate() {
  const go = $("#updgo");
  if (go) go.disabled = true;
  Promise.resolve(bridge.restartApp()).catch((e) => {
    updPhase = "error";
    updError = String(e);
    drawUpdate();
  });
}
bridge.onUpdateProgress((p) => {
  updPhase = "downloading";
  updPct = p && p.pct != null ? p.pct : 0;
  drawUpdate();
});
bridge.onUpdateReady(() => {
  updPhase = "ready";
  drawUpdate();
});
/* Quran radio: the <audio> element lives in index.html so it survives tab switches */
{
  const a = $("#radio");
  if (a) {
    a.addEventListener("playing", () => {
      clearTimeout(radioT);
      radioT = null;
      radioRetryPending = false;
      radioPhase = "playing";
      radioTries = 0;
      radioStatus();
    });
    a.addEventListener("waiting", () => {
      if (radioPhase === "playing" || radioPhase === "buffering") {
        radioPhase = "buffering";
        radioStatus();
      }
    });
    a.addEventListener("stalled", radioFail);
    a.addEventListener("error", radioFail);
  }
  window.addEventListener("pagehide", radioStop);
  window.addEventListener("beforeunload", radioStop);
}
navigator.getBattery?.().then((b) => {
  bat = b;
});
bridge.tool("awake-get").then((v) => {
  awake = v;
});

applyLook();
applyLang();
applyShift();
scheduleShift();
markActivity();
bridge.setLang(lang);
bridge.clipPaused(clipPaused);
bridge.onDisplaysChanged((list) => {
  if (!Array.isArray(list) || !list.length) return;
  displays = list;
  setAvailW();
  lay = "";
  layout();
  if (tab === "set") {
    const trigger = view.querySelector('[data-picker="display"]');
    if (trigger) {
      trigger.querySelector(".setting-value").textContent = displayLabelText();
      trigger.setAttribute("aria-label", t("displayLabel", { name: displayLabelText() }));
    }
  }
});
bridge
  .getDisplays()
  .then((list) => {
    if (Array.isArray(list) && list.length) displays = list;
    setAvailW();
    lay = "";
    layout();
    return bridge.setDisplay(displayPref);
  })
  .then((list) => {
    if (!Array.isArray(list) || !list.length) return;
    displays = list;
    setAvailW();
    lay = "";
    layout();
  })
  .catch(() => {});
show("home");
if (typeof ResizeObserver !== "undefined") {
  const ro = new ResizeObserver(() => {
    panelH = -1;
    layout();
  });
  ro.observe($("#panel"));
  const v = $("#view");
  if (v) ro.observe(v);
}
if (document.fonts?.ready)
  document.fonts.ready.then(() => {
    barKey = "";
    bar();
    panelH = -1;
    layout();
  });
setInterval(tick, 2000);
requestAnimationFrame(mediaFrame);
