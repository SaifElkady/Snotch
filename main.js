const {
  app,
  BrowserWindow,
  ipcMain,
  screen,
  Tray,
  Menu,
  clipboard,
  nativeImage,
  shell,
  Notification,
  powerSaveBlocker,
} = require("electron");
const os = require("os");
const fs = require("fs");
const path = require("path");
const https = require("https");
const { execFile, spawn } = require("child_process");

// Memory savers: no GPU process, smaller JS heap.
app.disableHardwareAcceleration();
app.commandLine.appendSwitch("js-flags", "--max-old-space-size=96 --optimize-for-size");
app.commandLine.appendSwitch("disable-features", "Translate,MediaRouter,OptimizationHints");
app.setAppUserModelId("com.saif.snotch");

if (!app.requestSingleInstanceLock()) app.quit();

const PAD = 40;
const TRAY_TEXT = {
  en: { startup: "Launch at startup", quit: "Quit" },
  ar: { startup: "التشغيل عند بدء التشغيل", quit: "إغلاق Snotch" },
};
const DEFAULT_STATE = { lang: "en" };
const ICON = path.join(__dirname, "src", "assets", "icon.ico");

let win,
  tray,
  mediaProc,
  statsProc,
  keysProc,
  keysReady = false,
  blocker = null,
  quitting = false;
let cursorTimer = null,
  statsTimer = null,
  clipTimer = null;
let state = { ...DEFAULT_STATE };
let statePath = null;
let islandW = 620,
  islandH = 380;
let watchOn = false,
  fsHidden = false;
let lastCpu = os.cpus();
let lastClip = "",
  clipPaused = false,
  fgExe = "",
  lastSkipAt = 0;
let statsOn = false,
  workerStats = {};
let volumePending = 0,
  volumeTimer = null,
  volumeReadTimer = null;

function saveState() {
  if (!statePath) return;
  try {
    fs.writeFileSync(statePath, JSON.stringify(state), "utf8");
  } catch {}
}

function loadState() {
  statePath = path.join(app.getPath("userData"), "state.json");
  try {
    state = { ...DEFAULT_STATE, ...JSON.parse(fs.readFileSync(statePath, "utf8")) };
  } catch {
    state = { ...DEFAULT_STATE };
  }
}

function cpuUsage() {
  const c = os.cpus();
  let idle = 0,
    total = 0;
  c.forEach((x, i) => {
    for (const k in x.times) total += x.times[k] - lastCpu[i].times[k];
    idle += x.times.idle - lastCpu[i].times.idle;
  });
  lastCpu = c;
  return total ? Math.round(100 * (1 - idle / total)) : 0;
}

function diskUsage() {
  try {
    const drive = (process.env.SystemDrive || "C:").replace(/\\$/, "");
    const s = fs.statfsSync(drive + "\\");
    const total = s.blocks * s.bsize,
      free = s.bfree * s.bsize;
    return {
      drive: drive.toUpperCase(),
      total,
      used: total - free,
      pct: total ? Math.round((100 * (total - free)) / total) : 0,
    };
  } catch {
    return null;
  }
}

let selectedDisplayId = "primary";

function displayList() {
  const primary = screen.getPrimaryDisplay();
  return screen.getAllDisplays().map((d, i) => ({
    id: String(d.id),
    name: d.label || "",
    width: d.bounds.width,
    height: d.bounds.height,
    scaleFactor: d.scaleFactor,
    primary: d.id === primary.id,
    index: i,
    label: d.label || `Display ${i + 1}`,
  }));
}

function currentDisplay() {
  if (selectedDisplayId === "primary") return screen.getPrimaryDisplay();
  return (
    screen.getAllDisplays().find((d) => String(d.id) === selectedDisplayId) ||
    screen.getPrimaryDisplay()
  );
}

function handleDisplaysChanged() {
  // Keep the selected display resolved after unplug/reconfigure, then reposition.
  applyBounds();
  send("displays-changed", displayList());
}

function applyBounds() {
  if (!win || win.isDestroyed()) return;
  const d = currentDisplay();
  const w = Math.max(180, Math.min(islandW, d.bounds.width - 24));
  // Windows enforces a 300x91 minimum window size; center using the effective size so the island lands exactly.
  const winW = Math.max(w + PAD * 2, 300),
    winH = Math.max(islandH + 70, 91);
  const x = d.bounds.x + Math.round((d.bounds.width - winW) / 2);
  const b = { x: Math.round(x), y: Math.round(d.bounds.y), width: winW, height: winH };
  const old = win.getBounds();
  if (old.x !== b.x || old.y !== b.y || old.width !== b.width || old.height !== b.height)
    win.setBounds(b, false);
}

// one long-lived PowerShell helper reads key codes on stdin, so media keys react instantly
function startKeys() {
  if (quitting || keysProc) return;
  let script;
  try {
    script = fs.readFileSync(path.join(__dirname, "keys.ps1"), "utf8");
  } catch {
    return;
  }
  const enc = Buffer.from(script, "utf16le").toString("base64");
  keysProc = spawn(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", enc],
    { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
  );
  keysReady = false;
  keysProc.stdout.setEncoding("utf8");
  keysProc.stdout.on("data", (d) => {
    if (String(d).includes("ready")) keysReady = true;
  });
  keysProc.on("error", () => {
    keysProc = null;
    keysReady = false;
  });
  keysProc.on("exit", () => {
    keysProc = null;
    keysReady = false;
    if (!quitting) setTimeout(startKeys, 2000);
  });
}

function pressKeys(vks) {
  const list = vks.filter((v) => v > 0 && v < 256);
  if (!list.length) return;
  if (keysProc && keysReady) {
    try {
      keysProc.stdin.write(list.join(",") + "\n");
      return;
    } catch {}
  }
  const down = list.map((v) => `$t::keybd_event(${v},0,0,0)`);
  const up = [...list].reverse().map((v) => `$t::keybd_event(${v},0,2,0)`);
  const script =
    `$s='[DllImport("user32.dll")] public static extern void keybd_event(byte b,byte s,int f,int e);';` +
    `$t=Add-Type -MemberDefinition $s -Name K -Namespace W -PassThru;` +
    [...down, ...up].join(";");
  const enc = Buffer.from(script, "utf16le").toString("base64");
  execFile(
    "powershell.exe",
    ["-NoProfile", "-WindowStyle", "Hidden", "-EncodedCommand", enc],
    () => {},
  );
}

function pressKeyRepeat(vk, count) {
  const n = Math.max(1, Math.min(25, count | 0));
  pressKeys(Array(n).fill(vk));
}

function rebuildTray() {
  if (!tray) return;
  const txt = TRAY_TEXT[state.lang] || TRAY_TEXT.en;
  tray.setContextMenu(
    Menu.buildFromTemplate([
      {
        label: txt.startup,
        type: "checkbox",
        checked: app.getLoginItemSettings().openAtLogin,
        click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }),
      },
      { type: "separator" },
      { label: txt.quit, click: () => app.quit() },
    ]),
  );
}

function send(channel, ...args) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, ...args);
}

function startCursorTimer() {
  clearInterval(cursorTimer);
  cursorTimer = setInterval(() => {
    if (!win || win.isDestroyed() || fsHidden) {
      clearInterval(cursorTimer);
      cursorTimer = null;
      return;
    }
    const p = screen.getCursorScreenPoint(),
      b = win.getBounds();
    win.webContents.send("cursor-position", { x: p.x - b.x, y: p.y - b.y });
  }, 50);
}

function setFullscreenHidden(on) {
  if (!win || win.isDestroyed() || on === fsHidden) return;
  fsHidden = on;
  if (on) {
    win.hide();
    clearInterval(cursorTimer);
    cursorTimer = null;
  } else {
    applyBounds();
    win.showInactive();
    win.setIgnoreMouseEvents(true, { forward: true });
    if (watchOn) startCursorTimer();
  }
}

function startMedia() {
  if (quitting) return;
  const script =
    `$ownPid=${process.pid};\n` + fs.readFileSync(path.join(__dirname, "media.ps1"), "utf8");
  const enc = Buffer.from(script, "utf16le").toString("base64");
  mediaProc = spawn(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", enc],
    { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
  );
  mediaProc.stdout.setEncoding("utf8");
  let buf = "";
  mediaProc.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf
        .slice(0, i)
        .replace(/^\uFEFF/, "")
        .trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        const msg = JSON.parse(line);
        if (msg.exe)
          fgExe = String(msg.exe)
            .replace(/\.exe$/i, "")
            .toLowerCase();
        if (typeof msg.full === "boolean") setFullscreenHidden(msg.full);
        send("media-state", msg);
      } catch {}
    }
  });
  mediaProc.on("exit", () => {
    mediaProc = null;
    if (!quitting) setTimeout(startMedia, 3000);
  });
}

function startStatsWorker() {
  if (statsProc || quitting) return;
  const script = fs.readFileSync(path.join(__dirname, "stats.ps1"), "utf8");
  const enc = Buffer.from(script, "utf16le").toString("base64");
  statsProc = spawn(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", enc],
    { windowsHide: true, stdio: ["ignore", "pipe", "ignore"] },
  );
  statsProc.stdout.setEncoding("utf8");
  let buf = "";
  statsProc.stdout.on("data", (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf
        .slice(0, i)
        .replace(/^\uFEFF/, "")
        .trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      try {
        workerStats = JSON.parse(line);
      } catch {}
    }
  });
  statsProc.on("exit", () => {
    statsProc = null;
    if (statsOn && !quitting)
      setTimeout(() => {
        if (statsOn) startStatsWorker();
      }, 2500);
  });
}

function sendStats() {
  if (!statsOn) return;
  const total = os.totalmem(),
    free = os.freemem();
  send("stats", {
    cpu: cpuUsage(),
    ram: Math.round(100 * (1 - free / total)),
    ramUsed: total - free,
    ramTotal: total,
    disk: diskUsage(),
    ...workerStats,
  });
}

function startStats() {
  if (statsOn) return;
  statsOn = true;
  lastCpu = os.cpus();
  startStatsWorker();
  sendStats();
  statsTimer = setInterval(sendStats, 1000);
}

function stopStats() {
  statsOn = false;
  clearInterval(statsTimer);
  statsTimer = null;
  if (statsProc) {
    statsProc.kill();
    statsProc = null;
  }
  workerStats = {};
}

function readVolume() {
  return new Promise((resolve) => {
    let script;
    try {
      script = fs.readFileSync(path.join(__dirname, "audio.ps1"), "utf8");
    } catch {
      return resolve(null);
    }
    const enc = Buffer.from(script, "utf16le").toString("base64");
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", enc],
      { windowsHide: true, timeout: 5000 },
      (err, stdout) => {
        if (err) return resolve(null);
        const n = parseInt(String(stdout || "").trim(), 10);
        resolve(Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null);
      },
    );
  });
}

function queueVolume(dir) {
  volumePending += dir > 0 ? 1 : -1;
  clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => {
    const n = Math.abs(volumePending);
    if (n) pressKeyRepeat(volumePending > 0 ? 0xaf : 0xae, n);
    volumePending = 0;
    clearTimeout(volumeReadTimer);
    volumeReadTimer = setTimeout(async () => {
      const v = await readVolume();
      if (v !== null) send("volume", v);
    }, 260);
  }, 70);
}

function getJson(url, timeout = 6000) {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers: { "User-Agent": "Snotch/2.0 (Windows)", Accept: "application/json" },
        timeout,
      },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          return resolve(getJson(res.headers.location, timeout));
        }
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (d) => {
          body += d;
          if (body.length > 200000) req.destroy();
        });
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch (e) {
            reject(e);
          }
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}

async function detectLocation() {
  try {
    const a = await getJson("https://ipwho.is/");
    if (a && a.success !== false && Number.isFinite(+a.latitude) && Number.isFinite(+a.longitude)) {
      return {
        ok: true,
        lat: +a.latitude,
        lng: +a.longitude,
        city: a.city || "",
        region: a.region || "",
        country: a.country || "",
        timezone: a.timezone?.id || "",
      };
    }
  } catch {}
  try {
    const b = await getJson("https://ipapi.co/json/");
    if (b && Number.isFinite(+b.latitude) && Number.isFinite(+b.longitude)) {
      return {
        ok: true,
        lat: +b.latitude,
        lng: +b.longitude,
        city: b.city || "",
        region: b.region || "",
        country: b.country_name || "",
        timezone: b.timezone || "",
      };
    }
  } catch {}
  return { ok: false };
}

function clipFormat(name) {
  try {
    return clipboard.has(name);
  } catch {
    return false;
  }
}

function clipFormatNumber(name) {
  try {
    const b = clipboard.readBuffer(name);
    return b && b.length >= 4 ? b.readUInt32LE(0) : null;
  } catch {
    return null;
  }
}

function luhn(s) {
  let sum = 0,
    dbl = false;
  for (let i = s.length - 1; i >= 0; i--) {
    let n = s.charCodeAt(i) - 48;
    if (dbl) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

function isSensitiveClip(text) {
  const t = String(text || "").trim();
  if (!t) return true;
  if (
    clipFormat("ExcludeClipboardContentFromMonitorProcessing") ||
    clipFormat("Clipboard Viewer Ignore")
  )
    return true;
  if (
    clipFormat("CanIncludeInClipboardHistory") &&
    clipFormatNumber("CanIncludeInClipboardHistory") === 0
  )
    return true;
  if (
    /^(keepass|keepassxc|1password|bitwarden|lastpass|dashlane|roboform|enpass|sticky ?password|keeper|proton ?pass|nordpass|passbolt|buttercup|safeincloud|authenticator)/i.test(
      fgExe,
    )
  )
    return true;
  if (/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/.test(t)) return true;
  const digits = t.replace(/[ -]/g, "");
  if (/^\d{13,19}$/.test(digits) && luhn(digits)) return true;
  if (
    t.length >= 16 &&
    t.length <= 200 &&
    !/\s/.test(t) &&
    !/^https?:\/\//i.test(t) &&
    !/^[\w.+-]+@[\w.-]+$/.test(t)
  ) {
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(t)).length;
    if (classes >= 3 && /[A-Za-z]/.test(t) && /\d/.test(t)) return true;
  }
  return false;
}

function readClipSafe() {
  try {
    return clipboard.readText() || "";
  } catch {
    return "";
  }
}

function pollClipboard() {
  const text = readClipSafe();
  if (clipPaused) {
    lastClip = text;
    return;
  }
  if (!text || text === lastClip) return;
  lastClip = text;
  if (isSensitiveClip(text)) {
    const now = Date.now();
    if (now - lastSkipAt > 8000) {
      lastSkipAt = now;
      send("clip-skip");
    }
    return;
  }
  send("clip", text);
}

app.whenReady().then(() => {
  loadState();
  const d = currentDisplay();
  const winW = Math.max(islandW + PAD * 2, 300),
    winH = Math.max(islandH + 70, 91);
  const startX = d.bounds.x + Math.round((d.bounds.width - winW) / 2);

  win = new BrowserWindow({
    width: winW,
    height: winH,
    x: Math.round(startX),
    y: d.bounds.y,
    show: false,
    transparent: true,
    frame: false,
    resizable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    icon: ICON,
    webPreferences: { preload: path.join(__dirname, "preload.js"), spellcheck: false },
  });
  win.setAlwaysOnTop(true, "screen-saver");
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, "src", "index.html"));
  win.once("ready-to-show", () => {
    if (!fsHidden) win.showInactive();
  });
  win.on("closed", () => {
    win = null;
  });

  startMedia();
  startKeys();

  lastClip = readClipSafe();
  clipTimer = setInterval(pollClipboard, 700);

  try {
    tray = fs.existsSync(ICON) ? new Tray(ICON) : new Tray(nativeImage.createEmpty());
  } catch {
    const buf = Buffer.alloc(16 * 16 * 4, 255);
    tray = new Tray(nativeImage.createFromBitmap(buf, { width: 16, height: 16 }));
  }
  tray.setToolTip("Snotch");
  rebuildTray();

  screen.on("display-added", handleDisplaysChanged);
  screen.on("display-removed", handleDisplaysChanged);
  screen.on("display-metrics-changed", handleDisplaysChanged);
});

app.on("before-quit", () => {
  quitting = true;
  clearInterval(cursorTimer);
  clearInterval(clipTimer);
  stopStats();
  if (mediaProc) mediaProc.kill();
  if (statsProc) statsProc.kill();
  if (keysProc) keysProc.kill();
});

ipcMain.on("ignore", (e, v) => {
  if (win) win.setIgnoreMouseEvents(v, { forward: true });
});
ipcMain.on("hover-watch", (e, on) => {
  watchOn = !!on;
  if (watchOn && !fsHidden) startCursorTimer();
  else {
    clearInterval(cursorTimer);
    cursorTimer = null;
  }
});
ipcMain.on("media", (e, k) => {
  const vk = { play: 0xb3, next: 0xb0, prev: 0xb1 }[k];
  if (vk) pressKeys([vk]);
});
ipcMain.on("copy", (e, t) => {
  lastClip = String(t || "");
  clipboard.writeText(lastClip);
});
ipcMain.on("quit", () => app.quit());
ipcMain.on("notify", (e, title, body) => new Notification({ title, body, silent: true }).show());
ipcMain.on("stats-sub", (e, on) => {
  if (on) startStats();
  else stopStats();
});
ipcMain.on("lang-set", (e, lang) => {
  if (lang !== "en" && lang !== "ar") lang = "en";
  state.lang = lang;
  saveState();
  rebuildTray();
});
ipcMain.on("position-set", () => applyBounds());
ipcMain.on("island-size", (e, s) => {
  if (!s) return;
  const d = currentDisplay();
  islandW = Math.max(180, Math.min(Math.round(+s.w || 620), d.bounds.width - 24));
  islandH = Math.max(20, Math.min(Math.round(+s.h || 380), Math.max(120, d.bounds.height - 20)));
  applyBounds();
});
ipcMain.on("clip-pause", (e, paused) => {
  clipPaused = !!paused;
  lastClip = readClipSafe();
});
ipcMain.on("volume", (e, dir) => {
  if (dir) queueVolume(dir);
});
ipcMain.handle("volume-get", () => readVolume());
ipcMain.handle("detect-location", () => detectLocation());
ipcMain.handle("displays-get", () => displayList());
ipcMain.handle("displays-set", (e, id) => {
  selectedDisplayId = String(id || "primary");
  if (
    selectedDisplayId !== "primary" &&
    !screen.getAllDisplays().some((d) => String(d.id) === selectedDisplayId)
  ) {
    selectedDisplayId = "primary";
  }
  applyBounds();
  const list = displayList();
  send("displays-changed", list);
  return list;
});
ipcMain.handle("tool", (e, name) => {
  switch (name) {
    case "shot":
      shell.openExternal("ms-screenclip:");
      break;
    case "rec":
      pressKeys([0x5b, 0x10, 0x52]);
      break;
    case "awake":
      if (blocker === null) blocker = powerSaveBlocker.start("prevent-display-sleep");
      else {
        powerSaveBlocker.stop(blocker);
        blocker = null;
      }
      break;
    case "lock":
      execFile("rundll32.exe", ["user32.dll,LockWorkStation"]);
      break;
    case "calc":
      execFile("calc.exe");
      break;
    case "task":
      execFile("taskmgr.exe");
      break;
  }
  return blocker !== null;
});
ipcMain.handle("startup-get", () => app.getLoginItemSettings().openAtLogin);
ipcMain.on("startup-set", (e, v) => app.setLoginItemSettings({ openAtLogin: v }));
