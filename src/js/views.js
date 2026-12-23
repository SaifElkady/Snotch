/* ---------- views ---------- */
function batteryInfo() {
  const b = stats.battery;
  if (b && Number.isFinite(+b.level)) {
    const lvl = clamp(Math.round(+b.level), 0, 100);
    const sub = b.charging
      ? t("charging")
      : b.minutes
        ? t("timeLeft", { time: fmtMins(b.minutes) })
        : "";
    return { lvl, sub };
  }
  if (bat && Number.isFinite(bat.level) && stats.battery === undefined) {
    const lvl = clamp(Math.round(bat.level * 100), 0, 100);
    return { lvl, sub: bat.charging ? t("charging") : "" };
  }
  return null;
}
function netMax() {
  return Math.max(1024, ...hist.rx, ...hist.tx);
}
function monView() {
  return `<div class="sysgrid">
    <div class="sysmain">
      <section class="syscard">
        <div class="syshead"><span><i class="fa-solid fa-wave-square"></i> ${t("performance")}</span><span class="live"><i class="fa-solid fa-circle"></i> ${t("live")}</span></div>
        <div class="perfgrid">
          <div class="perf"><div class="perfline"><span><i class="fa-solid fa-microchip"></i> ${t("processor")}</span><b id="mc"></b></div><svg class="spk" id="scpu" viewBox="0 0 100 30" preserveAspectRatio="none">${spark(hist.cpu, 100)}</svg><div class="track slim"><i id="bc"></i></div></div>
          <div class="perf"><div class="perfline"><span><i class="fa-solid fa-memory"></i> ${t("memory")}</span><b id="mmv"></b></div><svg class="spk" id="smem" viewBox="0 0 100 30" preserveAspectRatio="none">${spark(hist.ram, 100)}</svg><div class="track slim"><i id="bm"></i></div></div>
        </div>
      </section>
      <section class="syscard">
        <div class="syshead"><span><i class="fa-solid fa-wifi"></i> ${t("network")}</span></div>
        <div class="netstats"><div class="netstat"><span><i class="fa-solid fa-arrow-down"></i> ${t("download")}</span><b id="nrx"></b></div><div class="netstat"><span><i class="fa-solid fa-arrow-up"></i> ${t("upload")}</span><b id="ntx"></b></div></div>
        <svg class="spk netspk" id="snet" viewBox="0 0 100 30" preserveAspectRatio="none"></svg>
      </section>
      <div class="sysdual">
        <section class="syscard stat"><div class="stathead"><span><i class="fa-solid fa-hard-drive"></i> ${t("storage")}</span><b id="ldisk"></b></div><div class="sub" id="ddisk"></div><div class="track slim"><i id="bdisk"></i></div></section>
        <section class="syscard stat"><div class="stathead"><span><i class="fa-solid fa-battery-half"></i> ${t("battery")}</span><b id="lbat"></b></div><div class="sub" id="dbat"></div><div class="track slim"><i id="bbat"></i></div></section>
      </div>
    </div>
    <section class="syscard proccard">
      <div class="syshead"><span><i class="fa-solid fa-list-ol"></i> ${t("topProcesses")}</span></div>
      <div class="toprow head"><span></span><span>${t("process")}</span><b>${t("cpuShort")}</b><span>${t("memShort")}</span></div>
      <div class="toplist" id="toplist"></div>
    </section>
    </div>`;
}
/* Home media card while the in-app Quran radio is playing/buffering. */
function radioHomeHTML() {
  return `<div class="np radio-np" id="home-radio">
    <div class="cover radio-cover"><img class="on" src="assets/quran-radio.svg" alt=""><span class="livebadge"><i class="fa-solid fa-tower-broadcast"></i> ${t("radioLive")}</span></div>
    <div class="meta"><div class="app"><i class="fa-solid fa-mosque"></i> ${t("quranRadio")}</div><div class="ttl">${t("quranRadioName")}</div><div class="sub" id="homerstatus">${radioStatusText()}</div>
    <div class="prog radio-live"><span class="radioeq big" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><div class="track"><i></i></div></div>
    <div class="ctl"><button class="fx big" data-r="toggle" aria-label="${t("playPause")}"><i id="rpp" class="fa-solid ${radioActive() ? "fa-pause" : "fa-play"}"></i></button>
    <button class="fx" data-r="stop" aria-label="${t("radioStop")}"><i class="fa-solid fa-stop"></i></button></div></div></div>
    <div class="strip"><b id="clk"></b><span class="sub" id="dt"></span><div class="chip" id="nx" hidden></div></div>`;
}
const V = {
  home: () =>
    radioActive()
      ? radioHomeHTML()
      : M.title
        ? `<div class="np"><div class="volpop" id="volpop" aria-hidden="true"><i id="volic" class="fa-solid fa-volume-high"></i><div class="track"><i id="volbar"></i></div><span id="volpct">0%</span></div><div class="cover"><i class="fa-solid fa-music"></i><img id="cimg"></div>
    <div class="meta"><div class="app" id="app"></div><div class="ttl" id="ttl"></div><div class="sub" id="artist"></div>
    <div class="prog"><span id="p0" dir="ltr">0:00</span><div class="track" id="ptrack" role="slider" aria-label="${t("playbackPosition")}"><i id="pf"></i></div><span id="p1" dir="ltr">--:--</span></div>
    <div class="ctl"><button class="fx" data-m="prev" aria-label="${t("previous")}"><i class="fa-solid fa-backward-step"></i></button>
    <button class="fx big" data-m="play" aria-label="${t("playPause")}"><i id="pp" class="fa-solid fa-play"></i></button>
    <button class="fx" data-m="next" aria-label="${t("next")}"><i class="fa-solid fa-forward-step"></i></button></div></div></div>
    <div class="strip"><b id="clk"></b><span class="sub" id="dt"></span><div class="chip" id="nx" hidden></div></div>`
        : `<div class="strip" style="margin-top:0"><b id="clk" style="font-size:34px"></b><span class="sub" id="dt"></span><div class="chip" id="nx" hidden></div></div><p class="empty" style="margin:18px 0 4px">${t("noMusic")}</p>`,
  tasks:
    () => `<form class="add" id="tf"><input type="text" id="tt" placeholder="${t("taskPlaceholder")}" autocomplete="off">
    <button type="button" class="btn fx" id="tp" aria-label="${t("priority")}"><i class="${PI[0]}"></i></button><button type="button" class="btn fx rep" id="tr" aria-label="${esc(t("repeatLabel", { name: repeatName(draftR) }))}"><i class="fa-solid fa-repeat"></i><span id="trl">${repeatName(draftR)}</span></button><button class="btn fx" aria-label="${t("addTask")}"><i class="fa-solid fa-plus"></i></button></form>
    <div class="summ"><span id="ts"></span><div class="track"><i id="tb"></i></div></div>
    <div class="taskgrid"><div class="taskpanel" id="tl"></div><aside class="taskside"><div class="card notes"><div class="notes-head"><i class="fa-regular fa-note-sticky"></i> ${t("notes")}<span class="notes-count" id="nc"></span></div><form class="noteadd" id="nf"><input type="text" id="ni" placeholder="${t("notePlaceholder")}" autocomplete="off"><button class="btn fx" aria-label="${t("addNote")}"><i class="fa-solid fa-plus"></i></button></form><ul id="nl"></ul></div><div class="card donecard" id="donecard" hidden></div></aside></div>`,
  focus:
    () => `<div class="focus"><div class="dial" id="dial"><div class="liq" id="liq"><i></i></div><div class="tm" id="ft"></div></div><div class="col">
    <div class="seg"><button class="btn fx" data-tmode="pomo"><i class="fa-solid fa-pepper-hot"></i> ${t("pomodoro")}</button><button class="btn fx" data-tmode="sw"><i class="fa-solid fa-stopwatch"></i> ${t("stopwatch")}</button></div>
    <div class="col" id="fpomo">
      <div class="seg"><button class="btn fx" data-phase="focus">${t("phaseFocus")}</button><button class="btn fx" data-phase="short">${t("phaseShort")}</button><button class="btn fx" data-phase="long">${t("phaseLong")}</button></div>
      <div class="frow"><span class="lbl">${t("duration")}</span><button class="btn fx sq" data-dur="-5" aria-label="${esc(t("lessAria"))}">−</button><b class="val" id="fdur"></b><button class="btn fx sq" data-dur="5" aria-label="${esc(t("moreAria"))}">+</button><label class="auto"><input type="checkbox" id="fauto"> ${t("autoStart")}</label></div>
    </div>
    <div class="rowb"><button class="btn fx sel" id="fs"></button><button class="btn fx" id="fr" aria-label="${esc(t("resetTimer"))}" title="${esc(t("resetTimer"))}"><i class="fa-solid fa-rotate-left"></i></button><button class="btn fx" id="fskip" aria-label="${esc(t("skipPhase"))}" title="${esc(t("skipPhase"))}"><i class="fa-solid fa-forward-step"></i></button></div>
    <div class="dots" id="dots"></div></div></div>`,
  pray: () => {
    syncPrayDone();
    const list = ptoday(),
      sr = list.find((x) => x.id === "sunrise");
    return `<div class="ph"><div><div class="sub">${t("nextPrayer")}</div><div class="pn" id="pnx">${lang === "ar" ? '<span id="pnx-ar" lang="ar" dir="rtl"></span><span class="pndot">·</span><span id="pnx-en" class="alt" lang="en"></span>' : '<span id="pnx-en" lang="en"></span><span class="pndot">·</span><span id="pnx-ar" class="alt" lang="ar" dir="rtl"></span>'}</div></div><div class="pc" id="pcd" dir="ltr"></div></div>
    <ul class="praylist">${list
      .filter((x) => PRAYER_IDS.includes(x.id))
      .map(
        (x) =>
          `<li class="fx ${prayDone.ids.includes(x.id) ? "done" : ""}" data-p="${x.id}"><button class="ck" aria-label="${t("doneAria")}"><i class="fa-solid fa-check"></i></button><span class="tt"><b>${lang === "ar" ? x.ar : x.n}</b><em lang="${lang === "ar" ? "en" : "ar"}" dir="${lang === "ar" ? "ltr" : "rtl"}">${lang === "ar" ? x.n : x.ar}</em></span><small dir="ltr">${mm(x.m)}</small></li>`,
      )
      .join("")}</ul>
    <div class="sub pray-foot">${sr ? `${t("sunrise")} ${mm(sr.m)} · ` : ""}${esc(hijri())} · <span lang="${isArabic(placeName()) ? "ar" : "en"}" dir="auto">${esc(placeName())}</span></div>
    <div class="radiocard" id="radiocard">
      <div class="radioart"><img src="assets/quran-radio.svg" alt=""><span class="radiolive"><i class="fa-solid fa-tower-broadcast"></i> ${t("radioLive")}</span><span class="radioeq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></div>
      <div class="radiobody"><div class="radiotitle">${t("quranRadioName")}</div><div class="sub" id="rdstatus">${radioStatusText()}</div></div>
      <div class="radioactions"><button class="btn fx" id="rdb" aria-label="${t("playPause")}"><i class="fa-solid fa-play"></i></button><button class="btn fx" id="rdr" hidden><i class="fa-solid fa-rotate-right"></i> ${t("retry")}</button></div>
    </div>`;
  },
  clip: () =>
    `<div class="cliphead"><div class="clipsearch"><i class="fa-solid fa-magnifying-glass"></i><input type="text" id="cq" placeholder="${t("clipSearch")}" value="${esc(clipQuery)}" autocomplete="off" spellcheck="false"></div><button class="btn fx ${clipPaused ? "on" : ""}" id="cpz" title="${clipPaused ? t("clipResumeBtn") : t("clipPauseBtn")}"><i class="fa-solid ${clipPaused ? "fa-play" : "fa-pause"}"></i> ${clipPaused ? t("clipResumeBtn") : t("clipPauseBtn")}</button><button class="btn fx" id="cclr"><i class="fa-solid fa-trash-can"></i> ${t("clearAll")}</button></div><div id="cliplist"></div>`,
  tools: () =>
    `<div class="tiles">${[
      ["shot", "fa-camera", t("screenshot")],
      ["rec", "fa-circle-dot", t("screenRecord")],
      ["awake", "fa-mug-saucer", t("keepAwake")],
      ["lock", "fa-lock", t("lockPc")],
      ["calc", "fa-calculator", t("calculator")],
      ["task", "fa-gauge-high", t("taskManager")],
    ]
      .map(
        ([k, ic, n]) =>
          `<button class="tile fx ${k === "awake" && awake ? "sel" : ""}" data-tool="${k}"><i class="fa-solid ${ic}"></i>${n}</button>`,
      )
      .join("")}<div id="rectatus"></div>`,
  mon: () => monView(),
  set: () => `<div class="setcards">
    <section class="scard">
      <div class="shead"><i class="fa-solid fa-palette"></i> ${t("setAppearance")}</div>
      <div class="setfield"><span>${t("language")}</span><div class="seg"><button class="btn fx" data-lang="en" lang="en">English</button><button class="btn fx" data-lang="ar" lang="ar">العربية</button></div></div>
      <div class="setfield"><span>${t("theme")}</span><div class="themestack"><div class="seg"><button class="btn fx" data-look="black"><i class="fa-solid fa-moon"></i> ${t("black")}</button><button class="btn fx" data-look="white"><i class="fa-solid fa-sun"></i> ${t("white")}</button><button class="btn fx" data-look="glass"><i class="fa-solid fa-droplet"></i> ${t("glass")}</button></div><div class="seg"><button class="btn fx" data-look="auto"><i class="fa-solid fa-wand-magic-sparkles"></i> ${t("themeAuto")}</button><button class="btn fx" data-look="glass-auto"><i class="fa-solid fa-wand-magic-sparkles"></i> ${t("themeGlassAuto")}</button></div></div></div>
      <div class="setfield"><span>${t("idle")}</span><div class="seg"><button class="btn fx" data-idle="auto">${t("auto")}</button><button class="btn fx" data-idle="notch">${t("notch")}</button><button class="btn fx" data-idle="line">${t("line")}</button></div></div>
      <div class="setfield"><span>${t("display")}</span><button type="button" class="setting-picker" data-picker="display" aria-label="${esc(t("displayLabel", { name: displayLabelText() }))}" aria-haspopup="listbox" aria-expanded="false"><span class="setting-value">${esc(displayLabelText())}</span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button></div>
      <label class="swrow"><input type="checkbox" id="pshift" ${pixelShift ? "checked" : ""}><span>${t("pixelShift")}</span></label>
      <label class="swrow"><input type="checkbox" id="pidle" ${idleHide ? "checked" : ""}><span>${t("idleHide")}</span></label>
      <div class="setfield"><span>${t("idleAfter")}</span><button class="btn fx" data-idle-after>${t("minutesN", { n: idleAfter })}</button></div>
    </section>
    <section class="scard">
      <div class="shead"><i class="fa-solid fa-mosque"></i> ${t("tabPrayer")}</div>
      <div class="setfield"><span>${t("city")}</span><div class="setrow"><button type="button" class="setting-picker" data-picker="city" aria-label="${esc(t("cityLabel", { name: placeName() }))}" aria-haspopup="listbox" aria-expanded="false"><span class="setting-value">${esc(placeName())}</span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button><button class="btn fx locbtn ${PR.auto ? "sel" : ""}" id="ploc" title="${t("useLocation")}" aria-label="${t("useLocation")}"><i class="fa-solid ${PR.auto ? "fa-location-dot" : "fa-location-crosshairs"}"></i></button></div></div>
      <div class="setfield"><span>${t("method")}</span><button type="button" class="setting-picker" data-picker="method" aria-label="${esc(t("methodLabel", { name: methodName(PR.method) }))}" aria-haspopup="listbox" aria-expanded="false"><span class="setting-value">${esc(methodName(PR.method))}</span><i class="fa-solid fa-chevron-down" aria-hidden="true"></i></button></div>
      <label class="swrow"><input type="checkbox" id="pp" ${PR.pre ? "checked" : ""}><span>${t("remindBefore")}</span></label>
      <label class="swrow"><input type="checkbox" id="ps" ${PR.sound ? "checked" : ""}><span>${t("chime")}</span></label>
    </section>
    <section class="scard">
      <div class="shead"><i class="fa-solid fa-bell"></i> ${t("setReminders")}</div>
      <label class="swrow"><input type="checkbox" id="wchk" ${water.on ? "checked" : ""}><span>${t("waterReminder")}</span></label>
      <div class="setfield"><span>${t("waterInterval")}</span><button type="button" class="btn fx" data-water-every ${water.on ? "" : "disabled"}>${t("waterEvery", { min: water.every })}</button></div>
      <label class="swrow"><input type="checkbox" id="su"><span>${t("launchAtStartup")}</span></label>
      <button class="btn fx quitbtn" id="q"><i class="fa-solid fa-power-off"></i> ${t("quitApp")}</button>
    </section>
    <section class="scard">
      <div class="shead"><i class="fa-solid fa-cloud-arrow-down"></i> ${t("updates")}</div>
      <div class="setfield"><span id="updver">${t("versionLabel", { v: "…" })}</span><div class="setrow"><button class="btn fx" id="updchk"><i class="fa-solid fa-rotate"></i> ${t("checkUpdates")}</button><button class="btn fx" id="updgo" hidden><i class="fa-solid fa-download"></i> ${t("installUpdate")}</button></div></div>
      <div class="sub" id="updstatus"></div>
      <div class="setrow aboutlinks"><button class="btn fx" data-url="https://saifelkady.pages.dev">${t("author")}</button><button class="btn fx" data-url="https://github.com/SaifElkady/Snotch"><i class="fa-brands fa-github"></i> GitHub</button></div>
    </section></div>`,
};

function closePicker(restoreFocus = false) {
  if (!openPicker) return;
  const kind = openPicker,
    menu = $("#setting-menu"),
    trigger = view.querySelector(`[data-picker="${kind}"]`);
  menu.classList.remove("open");
  menu.setAttribute("aria-hidden", "true");
  if (trigger) {
    trigger.setAttribute("aria-expanded", "false");
    if (restoreFocus) trigger.focus();
  }
  openPicker = null;
}

function pickerData(kind) {
  if (kind === "city")
    return {
      items: Object.keys(CITIES).map((value) => [value, cityName(value)]),
      selected: PR.auto ? null : PR.city,
      label: t("chooseCity"),
      maxCols: 5,
      minW: 114,
    };
  if (kind === "method")
    return {
      items: Object.keys(METHODS).map((value) => [value, methodName(value)]),
      selected: Object.hasOwn(METHODS, PR.method) ? PR.method : "egypt",
      label: t("chooseMethod"),
      maxCols: 2,
      minW: 170,
    };
  if (kind === "display") {
    const items = [["primary", t("primary")]];
    for (const d of displays) {
      const name = d.label || d.name || t("displayName", { n: (d.index || 0) + 1 });
      const label = d.primary
        ? t("displayItemPrimary", { name, w: d.width, h: d.height, primary: t("primary") })
        : t("displayItem", { name, w: d.width, h: d.height });
      if (d.id !== "primary") items.push([String(d.id), label]);
    }
    return {
      items,
      selected: displayPref,
      label: t("chooseDisplay"),
      maxCols: 1,
      minW: 190,
    };
  }
  return { items: [], selected: null, label: "", maxCols: 1, minW: 160 };
}

function togglePicker(kind, trigger) {
  if (openPicker === kind) {
    closePicker(true);
    return;
  }
  closePicker();
  const menu = $("#setting-menu"),
    data = pickerData(kind),
    { items, selected } = data;
  if (!items.length) return;
  menu.dataset.kind = kind;
  menu.setAttribute("aria-label", data.label);
  menu.innerHTML = items
    .map(
      ([value, label]) =>
        `<button type="button" class="setting-option" role="option" data-value="${esc(value)}" data-label="${esc(label)}" aria-selected="${value === selected}"><span>${esc(label)}</span><i class="fa-solid fa-check" aria-hidden="true"></i></button>`,
    )
    .join("");

  const bounds = island.getBoundingClientRect(),
    anchor = trigger.getBoundingClientRect(),
    avail = Math.max(140, bounds.width - 24),
    cols = Math.max(
      1,
      Math.min(data.maxCols, items.length, Math.floor((avail - 12 + 3) / (data.minW + 3))),
    ),
    rows = Math.ceil(items.length / cols),
    width = Math.min(avail, cols * data.minW + (cols - 1) * 3 + 12),
    height = rows * 34 + (rows - 1) * 3 + 12,
    below = bounds.bottom - anchor.bottom - 6,
    above = anchor.top - bounds.top - 6,
    openAbove = below < height && above > below,
    left = clamp(anchor.left - bounds.left, 12, Math.max(12, bounds.width - width - 12)),
    top = openAbove
      ? Math.max(4, anchor.top - bounds.top - height - 6)
      : Math.min(
          Math.max(4, anchor.bottom - bounds.top + 6),
          Math.max(4, bounds.height - height - 4),
        );
  menu.style.setProperty("--cols", cols);
  menu.style.width = width + "px";
  menu.style.left = left + "px";
  menu.style.top = top + "px";
  menu.style.maxHeight = "none";
  menu.style.overflow = "visible";
  menu.setAttribute("aria-hidden", "false");
  trigger.setAttribute("aria-expanded", "true");
  openPicker = kind;
  requestAnimationFrame(() => menu.classList.add("open"));
}

const B = {
  home() {
    view.onclick = (e) => {
      const r = e.target.closest("[data-r]");
      if (r) {
        if (r.dataset.r === "stop" || radioActive()) radioStop();
        else radioStart();
        return;
      }
      const b = e.target.closest("[data-m]");
      if (!b) return;
      const m = b.dataset.m;
      bridge.media(m);
      if (m === "play") {
        M.pos = curPos();
        M.t0 = Date.now();
        M.status = M.status === "Playing" ? "Paused" : "Playing";
        mediaHold = { status: M.status, until: Date.now() + 1600 };
        upd();
      }
    };
    bindSeek($("#ptrack"));
  },
  tasks() {
    drawTasks();
    drawNotes();
    $("#tp").onclick = () => {
      draftP = (draftP + 1) % 3;
      $("#tp i").className = PI[draftP];
    };
    const syncRep = () => {
      const r = REPEATS[draftR],
        btn = $("#tr");
      if (!btn) return;
      $("#trl").textContent = repeatName(r);
      btn.setAttribute("aria-label", t("repeatLabel", { name: repeatName(r) }));
    };
    syncRep();
    $("#tr").onclick = () => {
      draftR = (draftR + 1) % REPEATS.length;
      syncRep();
    };
    $("#tf").onsubmit = (e) => {
      e.preventDefault();
      const v = $("#tt").value.trim();
      if (!v) return;
      const r = REPEATS[draftR];
      const item = { id: newId(), ...parse(v), p: draftP, done: false, repeat: r };
      if (r === "weekly") item.wd = new Date().getDay();
      tasks.push(item);
      S("tasks", tasks);
      $("#tt").value = "";
      draftP = 0;
      draftR = 0;
      $("#tp i").className = PI[0];
      syncRep();
      lastNag = Date.now();
      drawTasks();
    };
    $("#nf").onsubmit = (e) => {
      e.preventDefault();
      const v = $("#ni").value.trim();
      if (!v) return;
      notes.unshift({ id: newId(), text: v });
      S("notes", notes);
      $("#ni").value = "";
      drawNotes();
      layout();
    };
    view.onclick = (e) => {
      if (e.target.closest("[data-clear]")) {
        tasks = tasks.filter((x) => !x.done);
        S("tasks", tasks);
        drawTasks();
        return;
      }
      if (e.target.closest("[data-toggle]")) {
        showDone = !showDone;
        S("showDone", showDone);
        drawTasks();
        return;
      }
      if (e.target.closest("[data-cancel]")) {
        editingId = null;
        drawTasks();
        return;
      }
      const ndel = e.target.closest("[data-ndel]");
      if (ndel) {
        const li = ndel.closest("[data-nid]");
        notes = notes.filter((n) => n.id != li.dataset.nid);
        S("notes", notes);
        drawNotes();
        layout();
        return;
      }
      const li = e.target.closest("li[data-id]");
      if (!li) return;
      const x = tasks.find((it) => it.id == li.dataset.id);
      if (!x) return;
      if (e.target.closest(".ck")) toggleTaskDone(x);
      else if (e.target.closest(".dl")) {
        tasks = tasks.filter((it) => it !== x);
        S("tasks", tasks);
        lastNag = Date.now();
        drawTasks();
      } else if (e.target.closest(".pf")) {
        x.p = (x.p + 1) % 3;
        S("tasks", tasks);
        drawTasks();
      } else if (e.target.closest(".rp")) {
        const i = REPEATS.indexOf(x.repeat || "");
        x.repeat = REPEATS[(i + 1) % REPEATS.length];
        if (x.repeat === "weekly" && !Number.isInteger(x.wd)) x.wd = new Date().getDay();
        S("tasks", tasks);
        drawTasks();
      } else if (e.target.closest(".sn")) {
        x.snoozeAt = Date.now() + 5 * 60000;
        S("tasks", tasks);
        flash(t("snoozed", { task: x.t }), "fa-clock", 3500);
        drawTasks();
      } else if (e.target.closest(".ed")) {
        editingId = x.id;
        drawTasks();
        const inp = view.querySelector(".tedit input");
        if (inp) {
          inp.focus();
          inp.setSelectionRange(inp.value.length, inp.value.length);
        }
      }
    };
    view.onsubmit = (e) => {
      const f = e.target.closest("form.tedit");
      if (!f) return;
      e.preventDefault();
      const x = tasks.find((it) => it.id == f.dataset.edit);
      const v = f.querySelector("input").value.trim();
      if (x && v) Object.assign(x, parse(v));
      editingId = null;
      S("tasks", tasks);
      drawTasks();
    };
  },
  focus() {
    view.onclick = (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      if (b.id === "fs") f.run = !f.run;
      else if (b.id === "fr") resetTimer();
      else if (b.id === "fskip") skipPhase();
      else if (b.dataset.tmode) setMode(b.dataset.tmode);
      else if (b.dataset.phase) setPhase(b.dataset.phase);
      else if (b.dataset.dur) adjustDur(+b.dataset.dur);
      upd();
    };
    view.onchange = (e) => {
      if (e.target.id === "fauto") {
        pm.auto = e.target.checked;
        savePomo();
        upd();
      }
    };
  },
  pray() {
    const btn = $("#rdb"),
      retry = $("#rdr");
    if (btn)
      btn.onclick = () =>
        radioPhase === "playing" || radioPhase === "buffering" ? radioStop() : radioStart();
    if (retry)
      retry.onclick = () => {
        radioTries = 0;
        radioStart();
      };
    radioStatus();
    view.onclick = (e) => {
      const li = e.target.closest("li[data-p]");
      if (!li) return;
      const id = li.dataset.p;
      if (!PRAYER_IDS.includes(id)) return;
      syncPrayDone();
      if (prayDone.ids.includes(id)) prayDone.ids = prayDone.ids.filter((x) => x !== id);
      else prayDone.ids.push(id);
      S("prayDone", prayDone);
      li.classList.toggle("done", prayDone.ids.includes(id));
      upd();
    };
  },
  clip() {
    drawClips();
    const cq = $("#cq");
    cq.oninput = () => {
      clipQuery = cq.value;
      drawClips();
      layout();
    };
    $("#cpz").onclick = () => {
      clipPaused = !clipPaused;
      S("clipPause", clipPaused);
      bridge.clipPaused(clipPaused);
      show("clip");
    };
    $("#cclr").onclick = () => {
      clips = [];
      clipPins = [];
      S("clips", clips);
      S("clipPins", clipPins);
      drawClips();
      flash(t("clipCleared"), "fa-trash-can", 2500);
      layout();
    };
    view.onclick = (e) => {
      const li = e.target.closest("li[data-k]");
      if (!li) return;
      const k = li.dataset.k,
        i = +li.dataset.i;
      if (e.target.closest(".st")) {
        if (k === "pin") {
          const [c] = clipPins.splice(i, 1);
          if (c !== undefined) {
            clips = [c, ...clips.filter((x) => x !== c)].slice(0, 15);
            S("clipPins", clipPins);
            S("clips", clips);
          }
        } else if (clips[i] !== undefined) {
          const c = clips.splice(i, 1)[0];
          clipPins = [c, ...clipPins.filter((x) => x !== c)].slice(0, 50);
          S("clips", clips);
          S("clipPins", clipPins);
        }
        drawClips();
        layout();
        return;
      }
      const arr = k === "pin" ? clipPins : clips;
      if (arr[i] == null) return;
      bridge.copy(arr[i]);
      flash(t("copied"), "fa-check", 1800);
    };
  },
  tools() {
    view.onclick = (e) => {
      const b = e.target.closest("[data-tool]");
      if (!b) return;
      const k = b.dataset.tool;
      if (k === "shot") {
        held = true;
        open();
        setTimeout(() => bridge.tool(k), 450);
        return;
      }
      if (k === "rec") {
        held = true;
        open();
        setTimeout(() => {
          if (recPhase === "recording") bridge.recStop();
          else bridge.recStart();
        }, 450);
        return;
      } // collapse first so the island isn't in the shot
      bridge.tool(k).then((v) => {
        if (k === "awake") {
          awake = v;
          b.classList.toggle("sel", v);
        }
      });
    };
  },
  set() {
    bridge.getStartup().then((v) => {
      const c = $("#su");
      if (c) c.checked = v;
    });
    bridge.appVersion().then((v) => {
      const el = $("#updver");
      if (el && v) el.textContent = t("versionLabel", { v });
    });
    drawUpdate();
    const menu = $("#setting-menu");
    menu.onclick = (e) => {
      const option = e.target.closest(".setting-option");
      if (!option) return;
      const kind = menu.dataset.kind,
        value = option.dataset.value;
      if (kind === "city") {
        PR.city = value;
        PR.auto = null;
        S("pray", PR);
        setPickerLabel("city", cityName(value), t("cityLabel", { name: cityName(value) }));
        const lb = $("#ploc");
        if (lb) {
          lb.classList.remove("sel");
          const ic = lb.querySelector("i");
          if (ic) ic.className = "fa-solid fa-location-crosshairs";
        }
        ptc = { k: "", v: null };
        syncPrayDone();
        closePicker(true);
        upd();
        return;
      }
      if (kind === "method") {
        if (!Object.hasOwn(METHODS, value)) return;
        PR.method = value;
        S("pray", PR);
        setPickerLabel("method", methodName(value), t("methodLabel", { name: methodName(value) }));
        closePicker(true);
        upd();
        return;
      }
      if (kind === "display") {
        displayPref = value;
        S("display", displayPref);
        closePicker(true);
        bridge
          .setDisplay(displayPref)
          .then((list) => {
            if (Array.isArray(list) && list.length) displays = list;
            normalizeDisplayPref();
            setAvailW();
            setPickerLabel(
              "display",
              displayLabelText(),
              t("displayLabel", { name: displayLabelText() }),
            );
            lay = "";
            layout();
          })
          .catch(() => {});
        return;
      }
    };
    view.onclick = (e) => {
      const picker = e.target.closest("[data-picker]");
      if (picker) {
        togglePicker(picker.dataset.picker, picker);
        return;
      }
      const b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.lang) {
        setLang(b.dataset.lang);
        return;
      }
      if (b.dataset.look) {
        look = b.dataset.look;
        S("look", look);
        applyLook();
      }
      if (b.dataset.idle) {
        idle = b.dataset.idle;
        S("idle", idle);
      }
      if (b.hasAttribute("data-water-every")) {
        const i = WATER_STEPS.indexOf(+water.every);
        water.every = WATER_STEPS[(i + 1) % WATER_STEPS.length];
        water.last = Date.now();
        S("water", water);
        b.textContent = t("waterEvery", { min: water.every });
      }
      if (b.id === "ploc") {
        locateUser(true);
        return;
      }
      if (b.hasAttribute("data-idle-after")) {
        idleAfter = IDLE_STEPS[(IDLE_STEPS.indexOf(idleAfter) + 1) % IDLE_STEPS.length];
        S("idleAfter", idleAfter);
        b.textContent = t("minutesN", { n: idleAfter });
        markActivity();
      }
      if (b.dataset.url) {
        bridge.openUrl(b.dataset.url);
        return;
      }
      if (b.id === "q") {
        bridge.quit();
        return;
      }
      if (b.id === "updchk") {
        checkUpdates();
        return;
      }
      if (b.id === "updgo") {
        if (updPhase === "ready") restartUpdate();
        else installUpdate();
        return;
      }
      upd();
    };
    view.onchange = (e) => {
      const el = e.target;
      if (el.id === "su") bridge.setStartup(el.checked);
      if (el.id === "pshift") {
        pixelShift = el.checked;
        S("pixelShift", pixelShift);
        scheduleShift();
      }
      if (el.id === "pidle") {
        idleHide = el.checked;
        S("idleHide", idleHide);
        markActivity();
      }
      if (el.id === "pp") PR.pre = el.checked;
      if (el.id === "ps") PR.sound = el.checked;
      if (el.id === "wchk") {
        water.on = el.checked;
        water.last = Date.now();
        if (!water.on) waterUntil = 0;
        S("water", water);
        const we = view.querySelector("[data-water-every]");
        if (we) we.disabled = !water.on;
        applyWater();
        upd();
      }
      if (el.id === "pp" || el.id === "ps") S("pray", PR);
    };
  },
};

function clearNotified(id) {
  const prefix = "t" + id + "|";
  for (const k of Array.from(notified)) if (k.startsWith(prefix)) notified.delete(k);
}
function toggleTaskDone(x) {
  const d = new Date();
  if (!x.done) {
    x.done = true;
    if (x.repeat) x.doneOcc = occKey(x, d) || dayKey(d);
    delete x.snoozeAt;
    lastNag = Date.now();
    clearNotified(x.id);
  } else {
    x.done = false;
    delete x.doneOcc;
    delete x.snoozeAt;
  }
  S("tasks", tasks);
  drawTasks();
}
function drawTasks() {
  if (!$("#tl")) return;
  const n = hm(),
    by = (a, b) => (a.s || "99").localeCompare(b.s || "99") || b.p - a.p;
  const open = tasks.filter((x) => !x.done),
    done = tasks.filter((x) => x.done);
  const now = open.filter((x) => isNow(x, n)),
    late = open.filter((x) => x.e && x.e <= n),
    next = open.filter((x) => x.s && x.s > n).sort(by),
    any = open.filter((x) => !x.s).sort(by);
  const row = (x, cls = "") => {
    if (editingId != null && x.id == editingId) {
      const val = x.t + (x.s ? " " + x.s + "-" + x.e : "");
      return `<li class="editing ${cls}" data-id="${x.id}"><form class="tedit" data-edit="${x.id}"><input type="text" value="${esc(val)}" placeholder="${esc(t("editPlaceholder"))}" autocomplete="off" aria-label="${esc(t("editPlaceholder"))}"><button type="submit" aria-label="${t("saveAria")}"><i class="fa-solid fa-check"></i></button><button type="button" data-cancel aria-label="${t("cancelAria")}"><i class="fa-solid fa-xmark"></i></button></form></li>`;
    }
    const due = x.e && x.e <= n;
    const repTip = esc(t("repeatLabel", { name: repeatName(x.repeat) }));
    return `<li class="fx p${x.p} ${cls} ${x.done ? "done" : ""}" data-id="${x.id}"><button class="ck" aria-label="${t("doneAria")}"><i class="fa-solid fa-check"></i></button><span class="ttime" dir="ltr">${x.s ? timeRange(x.s, x.e) : "—"}</span><span class="tt" lang="${isArabic(x.t) ? "ar" : "en"}" dir="auto" title="${esc(x.t)}">${esc(x.t)}${x.repeat ? `<i class="trep fa-solid ${repeatIcon(x.repeat)}" title="${repTip}"></i>` : ""}</span><span class="acts">${x.repeat ? `<button class="rp on" title="${repTip}" aria-label="${repTip}"><i class="fa-solid ${repeatIcon(x.repeat)}"></i></button>` : `<button class="rp" title="${repTip}" aria-label="${repTip}"><i class="fa-solid fa-repeat"></i></button>`}${!x.done && (due || x.snoozeAt) ? `<button class="sn" title="${t("snoozeAria")}" aria-label="${t("snoozeAria")}"><i class="fa-solid fa-clock-rotate-left"></i></button>` : ""}${!x.done ? `<button class="ed" title="${t("editAria")}" aria-label="${t("editAria")}"><i class="fa-solid fa-pen"></i></button>` : ""}<button class="pf ${x.p ? "on" : ""}" title="${t("priority")}" aria-label="${t("priority")}"><i class="${PI[x.p]}"></i></button><button class="dl" title="${t("deleteAria")}" aria-label="${t("deleteAria")}"><i class="fa-solid fa-xmark"></i></button></span></li>`;
  };
  const group = (name, icon, list, cls = "") =>
    list.length
      ? `<section class="tgroup"><div class="tgh"><i class="fa-solid ${icon}"></i><span>${name}</span><span class="tcount">${list.length}</span></div><ul>${list.map((x) => row(x, cls)).join("")}</ul></section>`
      : "";
  $("#tl").innerHTML =
    group(t("happeningNow"), "fa-bolt", now, "now") +
      group(t("overdue"), "fa-triangle-exclamation", late, "late") +
      group(t("upNext"), "fa-clock", next) +
      group(t("anytime"), "fa-layer-group", any) ||
    `<p class="empty sm">${t("nothingPlanned")}</p>`;
  const doneRow = (x) =>
    `<li class="fx done donerow" data-id="${x.id}"><button class="ck" aria-label="${t("doneAria")}"><i class="fa-solid fa-check"></i></button><span class="tt" lang="${isArabic(x.t) ? "ar" : "en"}" dir="auto" title="${esc(x.t)}">${esc(x.t)}</span><button class="dl" title="${t("deleteAria")}" aria-label="${t("deleteAria")}"><i class="fa-solid fa-xmark"></i></button></li>`;
  const dc = $("#donecard");
  if (dc) {
    dc.hidden = !done.length;
    dc.innerHTML = done.length
      ? `<div class="donehead" data-toggle><i class="fa-solid fa-chevron-${showDone ? "down" : "right"}"></i><span>${t("doneN", { n: done.length })}</span><button class="btn" data-clear>${t("clear")}</button></div>${showDone ? `<ul>${done.map(doneRow).join("")}</ul>` : ""}`
      : "";
  }
  $("#ts").textContent = t("doneCount", {
    done: done.length,
    total: tasks.length,
  });
  $("#tb").style.width = (tasks.length ? (done.length / tasks.length) * 100 : 0) + "%";
  layout();
}
function drawNotes() {
  const nl = $("#nl");
  if (!nl) return;
  const nc = $("#nc");
  if (nc) nc.textContent = notes.length ? String(notes.length) : "";
  nl.innerHTML = notes.length
    ? notes
        .map(
          (n) =>
            `<li data-nid="${n.id}"><span class="tt" lang="${isArabic(n.text) ? "ar" : "en"}" dir="auto">${esc(n.text)}</span><button class="dl" data-ndel aria-label="${t("deleteNote")}" title="${t("deleteNote")}"><i class="fa-solid fa-xmark"></i></button></li>`,
        )
        .join("")
    : `<li class="empty sm" style="background:none;justify-content:center">${t("noNotes")}</li>`;
}
function drawClips() {
  const box = $("#cliplist");
  if (!box) return;
  const q = clipQuery.trim().toLowerCase();
  const fp = clipPins.filter((c) => !q || c.toLowerCase().includes(q));
  const fr = clips.filter((c) => !q || c.toLowerCase().includes(q));
  if (!clips.length && !clipPins.length) {
    box.innerHTML = `<p class="empty">${clipPaused ? esc(t("clipPausedNote")) + " · " : ""}${t("clipEmpty")}</p>`;
    return;
  }
  if (!fp.length && !fr.length) {
    box.innerHTML = `<p class="empty">${t("clipNoMatch")}</p>`;
    return;
  }
  const item = (c, i, k) => {
    const pinned = k === "pin";
    const tip = pinned ? t("clipUnpin") : t("clipPin");
    return `<li class="fx ${pinned ? "pinned" : ""}" data-k="${k}" data-i="${i}"><button class="st" title="${tip}" aria-label="${tip}"><i class="fa-${pinned ? "solid" : "regular"} fa-star"></i></button><span class="tt" lang="${isArabic(c) ? "ar" : "en"}" dir="auto">${esc(c.slice(0, 180))}</span><i class="fa-regular fa-copy" style="font-size:11px;color:var(--dim)"></i></li>`;
  };
  box.innerHTML =
    (fp.length
      ? `<div class="sec">${t("clipPinned")}</div><ul class="clipgrid">${fp.map((c) => item(c, clipPins.indexOf(c), "pin")).join("")}</ul>`
      : "") +
    (fr.length
      ? `<div class="sec">${t("clipRecent")}</div><ul class="clipgrid">${fr.map((c) => item(c, clips.indexOf(c), "recent")).join("")}</ul>`
      : "");
}
function setPickerLabel(kind, label, aria) {
  const trigger = view.querySelector(`[data-picker="${kind}"]`);
  if (!trigger) return;
  trigger.querySelector(".setting-value").textContent = label;
  if (aria) trigger.setAttribute("aria-label", aria);
}
function displayById(id) {
  return displays.find((x) => String(x.id) === String(id));
}
function shownDisplay() {
  if (displayPref && displayPref !== "primary") {
    const picked = displayById(displayPref);
    if (picked) return picked;
  }
  return displays.find((x) => x.primary) || displays[0];
}
function displayLabelText() {
  const d = shownDisplay();
  if (!d) return t("primary");
  if (d.primary && (!displayPref || displayPref === "primary")) return t("primary");
  const name = d.label || d.name || t("displayName", { n: (d.index || 0) + 1 });
  return t("displayItem", { name, w: d.width, h: d.height });
}
function normalizeDisplayPref() {
  if (displayPref === "primary") return;
  if (!displayById(displayPref)) {
    displayPref = "primary";
    S("display", displayPref);
  }
}
function setAvailW() {
  normalizeDisplayPref();
  const d = shownDisplay();
  availW = d ? Math.max(220, d.width - 24) : 1200;
}
function monUI() {
  if (tab !== "mon" || !$("#mc")) return;
  const set = (id, v) => {
    const el = $(id);
    if (el) el.textContent = v;
  };
  const c = clamp(Math.round(stats.cpu || 0), 0, 100),
    r = clamp(Math.round(stats.ram || 0), 0, 100);
  set("#mc", c + "%");
  const bc = $("#bc");
  if (bc) bc.style.width = c + "%";
  const sc = $("#scpu");
  if (sc) sc.innerHTML = spark(hist.cpu, 100);
  set("#mmv", r + "%");
  const bm = $("#bm");
  if (bm) bm.style.width = r + "%";
  const sm = $("#smem");
  if (sm) sm.innerHTML = spark(hist.ram, 100);
  set("#nrx", fmtBytes(stats.rx));
  set("#ntx", fmtBytes(stats.tx));
  const sn = $("#snet");
  if (sn) {
    const mx = netMax();
    sn.innerHTML = spark(hist.rx, mx, false) + spark(hist.tx, mx, true);
  }
  const dk = stats.disk;
  set("#ldisk", dk ? dk.pct + "%" : "—");
  const bd = $("#bdisk");
  if (bd) bd.style.width = (dk ? dk.pct : 0) + "%";
  set(
    "#ddisk",
    dk ? t("diskUsed", { used: fmtSize(dk.used), total: fmtSize(dk.total) }) : t("loading"),
  );
  const bi = batteryInfo();
  set("#lbat", bi ? bi.lvl + "%" : t("noBattery"));
  const bb = $("#bbat");
  if (bb) bb.style.width = (bi ? bi.lvl : 0) + "%";
  set("#dbat", bi ? bi.sub || "" : t("notAvailable"));
  const tl = $("#toplist");
  if (tl) {
    const procs = Array.isArray(stats.procs) ? stats.procs : [];
    const key = JSON.stringify(procs);
    if (key !== topKey) {
      topKey = key;
      tl.innerHTML = procs.length
        ? procs
            .map(
              (p, i) =>
                `<div class="toprow"><span class="rank">${i + 1}</span><span title="${esc(p.name)}">${esc(p.name)}</span><b>${(+p.cpu || 0).toFixed(1)}%</b><span dir="ltr">${p.mem ? Math.round(p.mem) + " MB" : "—"}</span></div>`,
            )
            .join("")
        : `<div class="sub" style="font-size:11px">${t("loading")}</div>`;
    }
  }
}
