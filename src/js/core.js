const $ = (s) => document.querySelector(s),
  island = $("#island"),
  view = $("#view");
const L = (k, d) => {
  try {
    return JSON.parse(localStorage.getItem(k)) ?? d;
  } catch {
    return d;
  }
};
const S = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
/* ---------- i18n ---------- */
const I18N = {
  en: {
    tabHome: "Home",
    tabTasks: "Tasks",
    tabTimer: "Timer",
    tabPrayer: "Prayer",
    tabClipboard: "Clipboard",
    tabShortcuts: "Shortcuts",
    tabSystem: "System",
    tabSettings: "Settings",
    language: "Language",
    noMusic: "No music playing",
    previous: "Previous",
    playPause: "Play or pause",
    playbackPosition: "Playback position",
    next: "Next",
    taskPlaceholder: "Add a task, e.g. Design review 14:00-15:00",
    priority: "Priority",
    addTask: "Add task",
    happeningNow: "Happening now",
    overdue: "Overdue",
    upNext: "Up next",
    anytime: "Anytime",
    doneCount: "{done} of {total} done",
    doneN: "Done ({n})",
    clear: "Clear",
    nothingPlanned: "Nothing planned yet. Add a task and include a time to schedule it.",
    doneAria: "Done",
    deleteAria: "Delete",
    start: "Start",
    pause: "Pause",
    focusDone: "Focus done · take 5",
    breakOver: "Break over",
    nextPrayer: "Next prayer",
    prayerIn: "{name} in {min} min",
    timeForPrayer: "Time for {name}",
    prayerIn10: "{name} in 10 min",
    prayerNotifyBody: "It is time for {name} prayer.",
    hourShort: "h",
    minuteShort: "m",
    clipEmpty: "Copied text shows up here. Click an item to copy it again.",
    copied: "Copied",
    screenshot: "Screenshot",
    screenRecord: "Screen record",
    recRecording: "Recording",
    recStopped: "Stopped",
    recError: "Recorder error",
    recElapsed: "Elapsed {s}s",
    recFile: "File: {path}",
    updates: "Updates",
    versionLabel: "Version {v}",
    checkUpdates: "Check for updates",
    installUpdate: "Download update",
    restartNow: "Restart now",
    updChecking: "Checking for updates…",
    updLatest: "You're up to date.",
    updAvailable: "Update {v} available.",
    updDownloading: "Downloading… {p}%",
    updReady: "Update ready. Restart to install.",
    updError: "Update failed",
    quranRadio: "Quran Radio",
    quranRadioName: "Holy Quran Radio",
    radioStop: "Stop radio",
    radioLive: "Live",
    radioBuffering: "Buffering…",
    radioPlaying: "Playing",
    radioError: "Radio error",
    retry: "Retry",
    pixelShift: "Pixel shift (OLED protection)",
    idleHide: "Hide when idle",
    idleAfter: "Idle after",
    minutesN: "{n} min",
    author: "Saif Elkady",
    keepAwake: "Keep awake",
    lockPc: "Lock PC",
    calculator: "Calculator",
    taskManager: "Task Manager",
    processor: "Processor",
    memory: "Memory",
    battery: "Battery",
    charging: "Charging",
    notAvailable: "Not available",
    theme: "Theme",
    black: "Black",
    white: "White",
    glass: "Glass",
    idle: "Idle",
    auto: "Auto",
    notch: "Notch",
    line: "Line",
    city: "City",
    method: "Calculation method",
    remindBefore: "Remind me 10 minutes before prayer",
    chime: "Play chimes for prayer & timer",
    launchAtStartup: "Launch at startup",
    quitApp: "Quit Snotch",
    chooseCity: "Choose city",
    chooseMethod: "Choose calculation method",
    cityLabel: "City: {name}",
    methodLabel: "Calculation method: {name}",
    am: "AM",
    pm: "PM",
    nowTask: "Now: {task}",
    startsIn5: "{task} starts in 5 min",
    media: "Media",
  },
  ar: {
    tabHome: "الرئيسية",
    tabTasks: "المهام",
    tabTimer: "المؤقت",
    tabPrayer: "الصلاة",
    tabClipboard: "الحافظة",
    tabShortcuts: "الاختصارات",
    tabSystem: "النظام",
    tabSettings: "الإعدادات",
    language: "اللغة",
    noMusic: "لا توجد موسيقى قيد التشغيل",
    previous: "السابق",
    playPause: "تشغيل أو إيقاف مؤقت",
    playbackPosition: "موضع التشغيل",
    next: "التالي",
    taskPlaceholder: "أضف مهمة، مثال: مراجعة التصميم 14:00-15:00",
    priority: "الأولوية",
    addTask: "إضافة مهمة",
    happeningNow: "يحدث الآن",
    overdue: "متأخرة",
    upNext: "التالي",
    anytime: "في أي وقت",
    doneCount: "{done} من {total} مكتملة",
    doneN: "مكتملة ({n})",
    clear: "مسح",
    nothingPlanned: "لا توجد مهام بعد. أضف مهمة وحدد وقتًا لجدولتها.",
    doneAria: "تم",
    deleteAria: "حذف",
    start: "ابدأ",
    pause: "إيقاف مؤقت",
    focusDone: "انتهى التركيز · خذ 5 دقائق",
    breakOver: "انتهت الاستراحة",
    nextPrayer: "الصلاة القادمة",
    prayerIn: "{name} بعد {min} دقيقة",
    timeForPrayer: "حان وقت صلاة {name}",
    prayerIn10: "{name} بعد 10 دقائق",
    prayerNotifyBody: "حان الآن موعد صلاة {name}.",
    hourShort: "س",
    minuteShort: "د",
    clipEmpty: "النص المنسوخ سيظهر هنا. اضغط على أي عنصر لنسخه مجددًا.",
    copied: "تم النسخ",
    screenshot: "لقطة شاشة",
    screenRecord: "تسجيل الشاشة",
    recRecording: "التسجيل",
    recStopped: "تم التوقف",
    recError: "خطأ في التسجيل",
    recElapsed: "الوقت المنقضي {s}ث",
    recFile: "الملف: {path}",
    updates: "التحديثات",
    versionLabel: "الإصدار {v}",
    checkUpdates: "التحقق من التحديثات",
    installUpdate: "تنزيل التحديث",
    restartNow: "إعادة التشغيل الآن",
    updChecking: "جارٍ التحقق من التحديثات…",
    updLatest: "أنت تستخدم أحدث إصدار.",
    updAvailable: "يتوفر تحديث {v}.",
    updDownloading: "جارٍ التنزيل… {p}%",
    updReady: "التحديث جاهز. أعد التشغيل للتثبيت.",
    updError: "فشل التحديث",
    quranRadio: "إذاعة القرآن الكريم",
    quranRadioName: "إذاعة القرآن الكريم",
    radioStop: "إيقاف الإذاعة",
    radioLive: "بث مباشر",
    radioBuffering: "جارٍ التحميل…",
    radioPlaying: "قيد التشغيل",
    radioError: "خطأ في الإذاعة",
    retry: "إعادة المحاولة",
    pixelShift: "إزاحة البكسل (حماية OLED)",
    idleHide: "الإخفاء عند الخمول",
    idleAfter: "الخمول بعد",
    minutesN: "{n} د",
    author: "سيف القاضي",
    keepAwake: "إبقاء الجهاز مستيقظًا",
    lockPc: "قفل الجهاز",
    calculator: "الآلة الحاسبة",
    taskManager: "مدير المهام",
    processor: "المعالج",
    memory: "الذاكرة",
    battery: "البطارية",
    charging: "قيد الشحن",
    notAvailable: "غير متاح",
    theme: "المظهر",
    black: "أسود",
    white: "أبيض",
    glass: "زجاجي",
    idle: "وضع الخمول",
    auto: "تلقائي",
    notch: "النوتش",
    line: "خط",
    city: "المدينة",
    method: "طريقة الحساب",
    remindBefore: "ذكّرني قبل الصلاة بـ 10 دقائق",
    chime: "تشغيل نغمة للصلاة والمؤقت",
    launchAtStartup: "التشغيل عند بدء التشغيل",
    quitApp: "إغلاق Snotch",
    chooseCity: "اختر المدينة",
    chooseMethod: "اختر طريقة الحساب",
    cityLabel: "المدينة: {name}",
    methodLabel: "طريقة الحساب: {name}",
    am: "ص",
    pm: "م",
    nowTask: "الآن: {task}",
    startsIn5: "{task} تبدأ خلال 5 دقائق",
    media: "وسائط",
  },
};
const EXTRA = {
  en: {
    repeatNone: "No repeat",
    repeatDaily: "Daily",
    repeatWeekdays: "Weekdays",
    repeatWeekly: "Weekly",
    repeatLabel: "Repeat: {name}",
    editAria: "Edit",
    snoozeAria: "Snooze 5 min",
    snoozed: "{task} · snoozed 5 min",
    taskAtTime: "Time for: {task}",
    taskUnfinished: "Not done yet: {task}",
    tasksUnfinishedOne: "{task} is still not done",
    tasksUnfinished: "{n} tasks are still not done",
    editPlaceholder: "Task and time, e.g. 14:00",
    saveAria: "Save",
    cancelAria: "Cancel",
    clearAll: "Clear all",
    clipSearch: "Search clipboard…",
    clipPinned: "Pinned",
    clipRecent: "Recent",
    clipPin: "Pin",
    clipUnpin: "Unpin",
    clipPauseBtn: "Pause",
    clipResumeBtn: "Resume",
    clipCleared: "Clipboard history cleared",
    clipSkipped: "Sensitive content skipped",
    clipNoMatch: "No matching clips",
    clipPausedNote: "Capture paused",
    useLocation: "Use my location",
    detecting: "Detecting location…",
    locationFailed: "Couldn't detect location",
    locationSet: "Location set: {place}",
    autoDetected: "Auto-detected",
    prayedCount: "{done} of {total} prayed",
    sunrise: "Sunrise",
    prayerDue: "It's time to pray {name}",
    waterReminder: "Remind me to drink water",
    waterInterval: "Water interval",
    waterEvery: "Every {min} min",
    waterMsg: "It's time to drink water",
    waterChoose: "Choose water reminder interval",
    performance: "Performance",
    live: "live",
    storage: "Storage",
    network: "Network",
    download: "Download",
    upload: "Upload",
    topProcesses: "Top processes",
    process: "Process",
    cpuShort: "CPU",
    memShort: "RAM",
    timeLeft: "{time} left",
    noBattery: "No battery",
    loading: "Collecting data…",
    diskUsed: "{used} of {total} used",
    display: "Display",
    position: "Position",
    posLeft: "Left",
    posCenter: "Center",
    posRight: "Right",
    chooseDisplay: "Choose display",
    displayLabel: "Display: {name}",
    displayName: "Display {n}",
    primary: "Primary",
    displayItem: "{name} · {w}×{h}",
    displayItemPrimary: "{name} · {w}×{h} · {primary}",
    notes: "Notes",
    notePlaceholder: "Add a quick note…",
    addNote: "Add note",
    deleteNote: "Delete note",
    noNotes: "No notes yet",
    setAppearance: "Appearance",
    setReminders: "Reminders & system",
    pomodoro: "Pomodoro",
    stopwatch: "Stopwatch",
    phaseFocus: "Focus",
    phaseShort: "Short break",
    phaseLong: "Long break",
    themeAuto: "Auto",
    themeGlassAuto: "Glass Auto",
    duration: "Duration",
    minutesShort: "min",
    autoStart: "Auto-start",
    resetTimer: "Reset",
    skipPhase: "Skip",
    lessAria: "Less",
    moreAria: "More",
    pomoFocusDone: "Focus done · take a break",
    pomoLong: "Great work · long break",
    pomoBreakOver: "Break over · back to focus",
  },
  ar: {
    repeatNone: "بدون تكرار",
    repeatDaily: "يوميًا",
    repeatWeekdays: "أيام العمل",
    repeatWeekly: "أسبوعيًا",
    repeatLabel: "التكرار: {name}",
    editAria: "تعديل",
    snoozeAria: "تأجيل 5 دقائق",
    snoozed: "{task} · تم التأجيل 5 دقائق",
    taskAtTime: "حان وقت: {task}",
    taskUnfinished: "لم تُنجز بعد: {task}",
    tasksUnfinishedOne: "المهمة «{task}» لم تُنجز بعد",
    tasksUnfinished: "لديك {n} مهام لم تُنجز بعد",
    editPlaceholder: "المهمة والوقت، مثال: 14:00",
    saveAria: "حفظ",
    cancelAria: "إلغاء",
    clearAll: "مسح الكل",
    clipSearch: "ابحث في الحافظة…",
    clipPinned: "المثبتة",
    clipRecent: "الأحدث",
    clipPin: "تثبيت",
    clipUnpin: "إلغاء التثبيت",
    clipPauseBtn: "إيقاف",
    clipResumeBtn: "استئناف",
    clipCleared: "تم مسح سجل الحافظة",
    clipSkipped: "تم تجاهل محتوى حساس",
    clipNoMatch: "لا توجد نتائج مطابقة",
    clipPausedNote: "الالتقاط متوقف",
    useLocation: "استخدم موقعي",
    detecting: "جارٍ تحديد الموقع…",
    locationFailed: "تعذّر تحديد الموقع",
    locationSet: "تم تحديد الموقع: {place}",
    autoDetected: "تلقائي",
    prayedCount: "{done} من {total} تمت الصلاة",
    sunrise: "الشروق",
    prayerDue: "حان وقت صلاة {name}",
    waterReminder: "ذكّرني بشرب الماء",
    waterInterval: "فاصل تذكير الماء",
    waterEvery: "كل {min} دقيقة",
    waterMsg: "حان وقت شرب الماء",
    waterChoose: "اختر فاصل تذكير الماء",
    performance: "الأداء",
    live: "مباشر",
    storage: "التخزين",
    network: "الشبكة",
    download: "تنزيل",
    upload: "رفع",
    topProcesses: "أكثر العمليات استهلاكًا",
    process: "العملية",
    cpuShort: "المعالج",
    memShort: "الذاكرة",
    timeLeft: "متبقٍ {time}",
    noBattery: "لا توجد بطارية",
    loading: "جارٍ جمع البيانات…",
    diskUsed: "المستخدم {used} من {total}",
    display: "الشاشة",
    position: "الموضع",
    posLeft: "يسار",
    posCenter: "وسط",
    posRight: "يمين",
    chooseDisplay: "اختر الشاشة",
    displayLabel: "الشاشة: {name}",
    displayName: "الشاشة {n}",
    primary: "الرئيسية",
    displayItem: "{name} · {w}×{h}",
    displayItemPrimary: "{name} · {w}×{h} · {primary}",
    notes: "ملاحظات",
    notePlaceholder: "أضف ملاحظة سريعة…",
    addNote: "إضافة ملاحظة",
    deleteNote: "حذف الملاحظة",
    noNotes: "لا توجد ملاحظات بعد",
    setAppearance: "المظهر",
    setReminders: "التنبيهات والنظام",
    pomodoro: "بومودورو",
    stopwatch: "ساعة إيقاف",
    phaseFocus: "تركيز",
    phaseShort: "استراحة قصيرة",
    phaseLong: "استراحة طويلة",
    themeAuto: "تلقائي",
    themeGlassAuto: "زجاجي تلقائي",
    duration: "المدة",
    minutesShort: "د",
    autoStart: "بدء تلقائي",
    resetTimer: "إعادة",
    skipPhase: "تخطي",
    lessAria: "أقل",
    moreAria: "أكثر",
    pomoFocusDone: "انتهى التركيز · خذ استراحة",
    pomoLong: "عمل رائع · استراحة طويلة",
    pomoBreakOver: "انتهت الاستراحة · عُد للتركيز",
  },
};
for (const code of ["en", "ar"]) Object.assign(I18N[code], EXTRA[code]);
let lang = L("lang", "en");
if (lang !== "en" && lang !== "ar") lang = "en";
const t = (key, vars) => {
  let s = I18N[lang]?.[key] ?? I18N.en[key] ?? key;
  if (vars) for (const k in vars) s = s.replaceAll(`{${k}}`, vars[k]);
  return s;
};
function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
}
function setLang(next) {
  if (next !== "en" && next !== "ar") next = "en";
  lang = next;
  S("lang", lang);
  applyLang();
  bridge.setLang(lang);
  closePicker();
  flashUntil = 0;
  barKey = "";
  show(tab);
}
const pad = (n) => String(n).padStart(2, "0"),
  fmt = (s) => pad(Math.floor(s / 60)) + ":" + pad(Math.floor(s % 60));
const locale = () => (lang === "ar" ? "ar-EG-u-nu-latn" : "en-US");
const time12 = (h, m) => `${h % 12 || 12}:${pad(m)} ${h < 12 ? t("am") : t("pm")}`;
const hm = (d = new Date()) => pad(d.getHours()) + ":" + pad(d.getMinutes()),
  clock = (d = new Date()) => time12(d.getHours(), d.getMinutes()),
  displayTime = (s) => {
    const [h, m] = s.split(":").map(Number);
    return time12(h, m);
  },
  mm = (m) => time12(Math.floor(m / 60), Math.floor(m % 60));
const hijri = (d = new Date()) =>
  new Intl.DateTimeFormat(
    lang === "ar" ? "ar-SA-u-ca-islamic-umalqura-nu-latn" : "en-u-ca-islamic-umalqura",
    { day: "numeric", month: "long", year: "numeric" },
  ).format(d);
const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const barCacheKey = (flashOn, ic, tx, eq, content) =>
  JSON.stringify([flashOn ? "f" : "", ic, tx, !!eq, !!content]);
const AR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const isArabic = (s) => AR_RE.test(String(s || ""));
function setText(el, text) {
  if (!el) return;
  if (el.textContent !== text) el.textContent = text;
  if (!text) {
    el.removeAttribute("lang");
    el.removeAttribute("dir");
    return;
  }
  const l = isArabic(text) ? "ar" : "en";
  if (el.lang !== l) el.lang = l;
  if (el.dir !== "auto") el.dir = "auto";
}
const cv = document.createElement("canvas").getContext("2d");
const barFont = (arabic) =>
  "700 12.5px " +
  (arabic
    ? '"IBM Plex Sans Arabic", "Schibsted Grotesk", sans-serif'
    : '"Schibsted Grotesk", "IBM Plex Sans Arabic", sans-serif');

const dayKey = (d = new Date()) =>
  d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const PRAYER_IDS = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
const REPEATS = ["", "daily", "weekdays", "weekly"];
const WATER_STEPS = [30, 45, 60, 90];
const LOOKS = ["black", "white", "glass", "auto", "glass-auto"];
let tab = "home",
  tasks = L("tasks", []).map((x) => ({ p: 0, done: false, repeat: "", ...x })),
  clips = L("clips", []),
  clipPins = L("clipPins", []),
  clipQuery = "",
  clipPaused = !!L("clipPause", false),
  notes = L("notes", []),
  look = L("look", "auto"),
  idle = L("idle", "auto"),
  displayPref = String(L("display", "primary") || "primary"),
  showDone = !!L("showDone", false),
  draftR = 0,
  editingId = null,
  displays = [],
  availW = 1200;
if (!LOOKS.includes(look)) look = "auto";
let PR = {
  city: "Tanta",
  method: "egypt",
  pre: true,
  sound: true,
  ...L("pray", {}),
};
let prayDone = L("prayDone", { day: "", post: false, ids: [] });
if (!prayDone || typeof prayDone !== "object") prayDone = { day: "", post: false, ids: [] };
prayDone = {
  day: prayDone.day || "",
  post: !!prayDone.post,
  ids: Array.isArray(prayDone.ids) ? prayDone.ids.filter((x) => PRAYER_IDS.includes(x)) : [],
};
let water = L("water", { on: true, every: 60, last: 0 });
if (!water || typeof water !== "object") water = { on: true, every: 60, last: 0 };
water = {
  on: water.on !== false,
  every: WATER_STEPS.includes(+water.every) ? +water.every : 60,
  last: +water.last || Date.now(),
};
if (Date.now() - water.last > water.every * 120000) water.last = Date.now();
/* focus timer: pomodoro phases (focus / short / long) + stopwatch */
const PHASES = [
  { id: "focus", key: "phaseFocus", min: 5, max: 90 },
  { id: "short", key: "phaseShort", min: 5, max: 30 },
  { id: "long", key: "phaseLong", min: 5, max: 60 },
];
let pm = { focus: 25, short: 5, long: 15, auto: false };
{
  const saved = L("pomo", null);
  if (saved && typeof saved === "object") {
    for (const inf of PHASES) {
      const n = Math.round(+saved[inf.id]);
      if (Number.isFinite(n)) pm[inf.id] = Math.max(inf.min, Math.min(inf.max, n));
    }
    pm.auto = !!saved.auto;
  } else {
    const legacy = Math.round(+L("len", 25));
    if (Number.isFinite(legacy)) pm.focus = Math.max(5, Math.min(90, legacy));
  }
}
let f = { mode: "pomo", phase: "focus", t: pm.focus * 60, run: false, rounds: 0 };
let stats = { cpu: 0, ram: 0 },
  bat = null,
  awake = false,
  fg = "app",
  hist = { cpu: [], ram: [], rx: [], tx: [] },
  topKey = "";
let M = {
  title: "",
  artist: "",
  album: "",
  app: "",
  status: "Stopped",
  pos: 0,
  dur: 0,
  t0: 0,
  art: null,
  amb: null,
};
/* Quran radio: verified station list from the official mp3quran.net radio API.
   The stream origin is the only host allowed in the CSP media-src. */
const RADIO_STATIONS = [
  { id: "mix", name: "Main Quran Radio", url: "https://backup.qurango.net/radio/mix" },
];
const RADIO_MAX_RETRIES = 3;
let radioStation = L("radioStation", RADIO_STATIONS[0].id);
if (!RADIO_STATIONS.some((s) => s.id === radioStation)) radioStation = RADIO_STATIONS[0].id;
let radioPhase = "stopped",
  radioTries = 0,
  radioT = null,
  radioRetryPending = false;
/* Delay before the next automatic reconnect attempt; 0 = give up and show Retry. */
function radioRetryDelay(tries) {
  return tries < RADIO_MAX_RETRIES ? 1500 * (tries + 1) : 0;
}
/* True while the radio is playing or trying to connect. */
const radioActive = () => radioPhase === "playing" || radioPhase === "buffering";
/* Localized label for the current radio phase ("" when stopped). */
const radioStatusText = () =>
  radioPhase === "buffering"
    ? t("radioBuffering")
    : radioPhase === "playing"
      ? t("radioPlaying")
      : radioPhase === "error"
        ? t("radioError")
        : "";

/* OLED pixel shift + idle hiding (additive settings keys). */
const PIXEL_SHIFT_LIMIT = 3,
  IDLE_STEPS = [1, 2, 5, 10];
let pixelShift = L("pixelShift", false),
  shiftX = 0,
  shiftY = 0,
  shiftDX = 1,
  shiftDY = 1,
  shiftT = null;
let idleHide = L("idleHide", false),
  idleAfter = L("idleAfter", 2),
  idleT = null,
  idleHidden = false;
if (!IDLE_STEPS.includes(idleAfter)) idleAfter = 2;
/* Next bounded pixel-shift offset; bounces off the ±limit box. */
function nextShift(x, y, dx, dy, limit) {
  let nx = x + dx,
    ny = y + dy,
    ndx = dx,
    ndy = dy;
  if (nx > limit || nx < -limit) {
    ndx = -dx;
    nx = x + ndx;
  }
  if (ny > limit || ny < -limit) {
    ndy = -dy;
    ny = y + ndy;
  }
  return { x: nx, y: ny, dx: ndx, dy: ndy };
}
let hover = false,
  held = false,
  inside = false,
  flashUntil = 0,
  flashMsg = "",
  flashIcon = "fa-bell",
  flashT = null,
  waterUntil = 0,
  activeId = null,
  ht,
  snapT = null,
  barKey = "",
  barText = "",
  lastArt,
  artVer = 0,
  lay = "",
  sentW = 0,
  sentH = 0,
  openEnvW = 0,
  openEnvH = 0,
  envHold = false,
  envT = null,
  draftP = 0,
  lastNag = Date.now(),
  locBusy = false,
  lastFull = false,
  panelH = -1,
  mediaHold = null,
  seekHold = null,
  artSeq = 0,
  lastAppStr = null,
  vol = { value: 40, pending: 0, until: 0, hideT: null };
const notified = new Set();
function pruneNotified(day = dayKey()) {
  for (const k of notified) if (!k.includes(day)) notified.delete(k);
}
let openPicker = null;
let idSeq = 0;
const newId = () => {
  idSeq = Math.max(Date.now(), idSeq + 1);
  return idSeq;
};

const weeklyDay = (x) => {
  const n = Number.isInteger(x.wd) ? x.wd : new Date(x.id).getDay();
  return ((n % 7) + 7) % 7;
};
const occToday = (x, d = new Date()) => {
  if (x.repeat === "daily") return true;
  if (x.repeat === "weekdays") return d.getDay() >= 1 && d.getDay() <= 5;
  if (x.repeat === "weekly") return d.getDay() === weeklyDay(x);
  return true;
};
const occKey = (x, d = new Date()) => {
  if (x.repeat === "daily") return dayKey(d);
  if (x.repeat === "weekdays") return d.getDay() >= 1 && d.getDay() <= 5 ? dayKey(d) : null;
  if (x.repeat === "weekly") {
    const back = (d.getDay() - weeklyDay(x) + 7) % 7;
    return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - back));
  }
  return dayKey(d);
};
const repeatName = (r) =>
  t(
    r === "daily"
      ? "repeatDaily"
      : r === "weekdays"
        ? "repeatWeekdays"
        : r === "weekly"
          ? "repeatWeekly"
          : "repeatNone",
  );
const repeatIcon = (r) =>
  r === "daily"
    ? "fa-sun"
    : r === "weekdays"
      ? "fa-briefcase"
      : r === "weekly"
        ? "fa-calendar-week"
        : "fa-repeat";

/* ---------- prayer times (calculated offline, no internet needed) ---------- */
const CITIES = {
  Tanta: [30.79, 31.0],
  Cairo: [30.04, 31.24],
  Alexandria: [31.2, 29.92],
  Giza: [30.01, 31.21],
  Mansoura: [31.04, 31.38],
  Assiut: [27.18, 31.19],
  Luxor: [25.7, 32.64],
  Mecca: [21.42, 39.83],
  Medina: [24.47, 39.61],
  Riyadh: [24.71, 46.68],
  Dubai: [25.2, 55.27],
  Istanbul: [41.01, 28.98],
  London: [51.51, -0.13],
};
const METHODS = {
  egypt: ["Egyptian Authority", 19.5, 17.5],
  mwl: ["Muslim World League", 18, 17],
  makkah: ["Umm al-Qura", 18.5, "90"],
  isna: ["ISNA", 15, 15],
};
const methodDef = (id) => (Object.hasOwn(METHODS, id) ? METHODS[id] : METHODS.egypt);
if (!Object.hasOwn(METHODS, PR.method)) PR.method = "egypt";
const CITY_AR = {
  Tanta: "طنطا",
  Cairo: "القاهرة",
  Alexandria: "الإسكندرية",
  Giza: "الجيزة",
  Mansoura: "المنصورة",
  Assiut: "أسيوط",
  Luxor: "الأقصر",
  Mecca: "مكة",
  Medina: "المدينة",
  Riyadh: "الرياض",
  Dubai: "دبي",
  Istanbul: "إسطنبول",
  London: "لندن",
};
const METHOD_AR = {
  egypt: "الهيئة المصرية العامة للمساحة",
  mwl: "رابطة العالم الإسلامي",
  makkah: "أم القرى",
  isna: "الجمعية الإسلامية لأمريكا الشمالية",
};
const COUNTRY_AR = {
  Egypt: "مصر",
  "Saudi Arabia": "السعودية",
  "United Arab Emirates": "الإمارات",
  Turkey: "تركيا",
  Türkiye: "تركيا",
  "United Kingdom": "المملكة المتحدة",
  "United States": "الولايات المتحدة",
  Jordan: "الأردن",
  Kuwait: "الكويت",
  Qatar: "قطر",
  Bahrain: "البحرين",
  Oman: "عُمان",
  Lebanon: "لبنان",
  Syria: "سوريا",
  Iraq: "العراق",
  Palestine: "فلسطين",
  Morocco: "المغرب",
  Algeria: "الجزائر",
  Tunisia: "تونس",
  Libya: "ليبيا",
  Sudan: "السودان",
  Yemen: "اليمن",
  Germany: "ألمانيا",
  France: "فرنسا",
  Canada: "كندا",
  Australia: "أستراليا",
  Malaysia: "ماليزيا",
  Indonesia: "إندونيسيا",
  Pakistan: "باكستان",
  India: "الهند",
  Nigeria: "نيجيريا",
  Kenya: "كينيا",
  "South Africa": "جنوب أفريقيا",
};
const cityName = (id) => (lang === "ar" ? CITY_AR[id] || id : id);
function autoLabel() {
  const a = PR.auto;
  if (!a) return "";
  const key = Object.keys(CITIES).find(
    (k) => k.toLowerCase() === String(a.city || "").toLowerCase(),
  );
  const c = key ? cityName(key) : a.city || a.region || "";
  const country = lang === "ar" ? COUNTRY_AR[a.country] || a.country : a.country;
  return [c, country].filter(Boolean).join(", ") || t("autoDetected");
}
const placeName = () => (PR.auto ? autoLabel() : cityName(PR.city));
const prayCoords = () =>
  PR.auto && Number.isFinite(+PR.auto.lat)
    ? [+PR.auto.lat, +PR.auto.lng]
    : CITIES[PR.city] || CITIES.Tanta;
function syncPrayDone(d = new Date()) {
  let ch = false;
  const today = dayKey(d);
  if (prayDone.day !== today) {
    prayDone = { day: today, post: false, ids: [] };
    ch = true;
  }
  const isha = ptoday().find((x) => x.id === "isha");
  const nowM = d.getHours() * 60 + d.getMinutes();
  if (!prayDone.post && isha && nowM >= isha.m) {
    prayDone.post = true;
    prayDone.ids = [];
    ch = true;
  }
  if (ch) S("prayDone", prayDone);
  return ch;
}
const methodName = (id) => {
  const key = Object.hasOwn(METHODS, id) ? id : "egypt";
  return lang === "ar" ? METHOD_AR[key] || METHODS[key][0] : METHODS[key][0];
};
const NAMES = [
  ["fajr", "Fajr", "الفجر"],
  ["sunrise", "Sunrise", "الشروق"],
  ["dhuhr", "Dhuhr", "الظهر"],
  ["asr", "Asr", "العصر"],
  ["maghrib", "Maghrib", "المغرب"],
  ["isha", "Isha", "العشاء"],
];
function calcPrayer(date, [lat, lng], m) {
  const r = Math.PI / 180,
    sin = (d) => Math.sin(d * r),
    cos = (d) => Math.cos(d * r),
    tan = (d) => Math.tan(d * r);
  const asin = (x) => Math.asin(x) / r,
    acos = (x) => Math.acos(x) / r,
    atan2 = (y, x) => Math.atan2(y, x) / r,
    acot = (x) => Math.atan(1 / x) / r;
  const fa = (a) => a - 360 * Math.floor(a / 360),
    fh = (h) => h - 24 * Math.floor(h / 24);
  let Y = date.getFullYear(),
    Mo = date.getMonth() + 1;
  const D = date.getDate();
  if (Mo <= 2) {
    Y--;
    Mo += 12;
  }
  const A = Math.floor(Y / 100),
    jd =
      Math.floor(365.25 * (Y + 4716)) +
      Math.floor(30.6001 * (Mo + 1)) +
      D +
      (2 - A + Math.floor(A / 4)) -
      1524.5 -
      lng / 360;
  const sp = (t) => {
    const d = jd + t - 2451545,
      g = fa(357.529 + 0.98560028 * d),
      q = fa(280.459 + 0.98564736 * d),
      Lg = fa(q + 1.915 * sin(g) + 0.02 * sin(2 * g)),
      e = 23.439 - 3.6e-7 * d,
      RA = fh(atan2(cos(e) * sin(Lg), cos(Lg)) / 15);
    return { dc: asin(sin(e) * sin(Lg)), eq: q / 15 - RA };
  };
  const mid = (t) => fh(12 - sp(t).eq),
    at = (a, t) => {
      const dc = sp(t).dc;
      return acos((-sin(a) - sin(dc) * sin(lat)) / (cos(dc) * cos(lat))) / 15;
    };
  const asr = (t) => at(-acot(1 + tan(Math.abs(lat - sp(t).dc))), t),
    off = -date.getTimezoneOffset() / 60 - lng / 15;
  const T = {
    fajr: mid(5 / 24) - at(m[1], 5 / 24),
    sunrise: mid(6 / 24) - at(0.833, 6 / 24),
    dhuhr: mid(0.5),
    asr: mid(13 / 24) + asr(13 / 24),
    maghrib: mid(18 / 24) + at(0.833, 18 / 24),
  };
  T.isha = m[2] === "90" ? T.maghrib + 1.5 : mid(18 / 24) + at(m[2], 18 / 24);
  for (const k in T) T[k] = fh(T[k] + off);
  return T;
}
let ptc = { k: "", v: null };
function ptoday() {
  const d = new Date(),
    k = d.toDateString() + JSON.stringify(PR);
  if (ptc.k !== k) {
    const T = calcPrayer(d, prayCoords(), methodDef(PR.method));
    ptc = {
      k,
      v: NAMES.map(([id, n, ar]) => ({
        id,
        n,
        ar,
        m: Math.round(T[id] * 60) % 1440,
      })),
    };
  }
  return ptc.v;
}
function nextPrayer() {
  const d = new Date(),
    now = d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60,
    l = ptoday().filter((x) => x.id !== "sunrise"),
    x = l.find((p) => p.m > now);
  return x ? { ...x, left: x.m - now } : { ...l[0], left: l[0].m + 1440 - now };
}
/* the prayer whose time window we are currently in (e.g. Asr between Asr and Maghrib) */
function activePrayer(d = new Date()) {
  const list = ptoday(),
    nowM = d.getHours() * 60 + d.getMinutes(),
    by = (id) => list.find((x) => x.id === id),
    wins = [
      ["fajr", "dhuhr"],
      ["dhuhr", "asr"],
      ["asr", "maghrib"],
      ["maghrib", "isha"],
      ["isha", null],
    ];
  for (const [id, endId] of wins) {
    const a = by(id),
      b = endId ? by(endId) : null;
    if (a && nowM >= a.m && (!b || nowM < b.m)) return a;
  }
  return null;
}
function chime() {
  try {
    const a = new AudioContext();
    [523, 659, 784].forEach((fr, i) => {
      const o = a.createOscillator(),
        g = a.createGain(),
        t = a.currentTime + i * 0.25;
      o.frequency.value = fr;
      o.connect(g);
      g.connect(a.destination);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.15, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.start(t);
      o.stop(t + 0.55);
    });
    setTimeout(() => a.close(), 2000);
  } catch {}
}

/* ---------- helpers ---------- */
const TABS = [
  ["home", "fa-house", "tabHome"],
  ["tasks", "fa-list-check", "tabTasks"],
  ["focus", "fa-hourglass-half", "tabTimer"],
  ["pray", "fa-mosque", "tabPrayer"],
  ["clip", "fa-paste", "tabClipboard"],
  ["tools", "fa-toolbox", "tabShortcuts"],
  ["mon", "fa-microchip", "tabSystem"],
  ["set", "fa-gear", "tabSettings"],
];
const OW = {
  home: () => (M.title ? 580 : 480),
  tasks: () => 900,
  focus: () => 520,
  pray: () => 580,
  clip: () => 680,
  tools: () => 480,
  mon: () => 840,
  set: () => 1200,
};
const APPS = [
  [/spotify/i, "Spotify", "fa-brands fa-spotify"],
  [/youtubemusic|youtube music/i, "YouTube Music", "fa-brands fa-youtube"],
  [/youtube/i, "YouTube", "fa-brands fa-youtube"],
  [/chrome/i, "Chrome", "fa-brands fa-chrome"],
  [/brave/i, "Brave", "fa-brands fa-brave"],
  [/msedge|edge/i, "Edge", "fa-brands fa-edge"],
  [/firefox/i, "Firefox", "fa-brands fa-firefox-browser"],
  [/opera/i, "Opera", "fa-brands fa-opera"],
  [/vivaldi/i, "Vivaldi", "fa-solid fa-circle-play"],
  [/apple|itunes/i, "Apple Music", "fa-brands fa-apple"],
  [/soundcloud/i, "SoundCloud", "fa-brands fa-soundcloud"],
  [/deezer/i, "Deezer", "fa-solid fa-circle-play"],
  [/tidal/i, "TIDAL", "fa-solid fa-circle-play"],
  [/amazon|prime ?music/i, "Amazon Music", "fa-brands fa-amazon"],
  [/anghami/i, "Anghami", "fa-solid fa-circle-play"],
  [/foobar/i, "foobar2000", "fa-solid fa-circle-play"],
  [/aimp/i, "AIMP", "fa-solid fa-circle-play"],
  [/musicbee/i, "MusicBee", "fa-solid fa-circle-play"],
  [/mpv/i, "mpv", "fa-solid fa-circle-play"],
  [/potplayer/i, "PotPlayer", "fa-solid fa-circle-play"],
  [/zune|mediaplayer|music\.ui/i, "Media Player", "fa-solid fa-circle-play"],
  [/vlc/i, "VLC", "fa-solid fa-circle-play"],
];
function appInfo(id = "") {
  const a = APPS.find((x) => x[0].test(id));
  if (a) return { name: a[1], icon: a[2] };
  const n =
    id
      .replace(/\.exe$/i, "")
      .split(/[!.]/)
      .pop() || t("media");
  return {
    name: n.charAt(0).toUpperCase() + n.slice(1),
    icon: "fa-solid fa-circle-play",
  };
}
const isNow = (x, n = hm()) => x.s && x.e && x.s <= n && n < x.e;
const phaseDur = (p) => pm[p] * 60;
const total = () => (f.mode === "sw" ? 60 : phaseDur(f.phase));
const resetTimer = () => {
  f.run = false;
  f.t = f.mode === "sw" ? 0 : phaseDur(f.phase);
};
const setMode = (m) => {
  f.mode = m;
  resetTimer();
};
const setPhase = (p) => {
  f.mode = "pomo";
  f.phase = p;
  resetTimer();
};
const savePomo = () => {
  S("pomo", { focus: pm.focus, short: pm.short, long: pm.long, auto: !!pm.auto });
  S("len", pm.focus);
};
const adjustDur = (d) => {
  const inf = PHASES.find((x) => x.id === f.phase) || PHASES[0];
  pm[f.phase] = clamp(pm[f.phase] + d, inf.min, inf.max);
  savePomo();
  if (f.mode === "pomo") {
    f.run = false;
    f.t = phaseDur(f.phase);
  }
};
const skipPhase = () => {
  if (f.mode !== "pomo") return;
  if (f.phase === "focus") f.phase = (f.rounds + 1) % 4 === 0 ? "long" : "short";
  else f.phase = "focus";
  f.t = phaseDur(f.phase);
};
const advancePhase = () => {
  let msgKey;
  if (f.phase === "focus") {
    f.rounds++;
    const long = f.rounds % 4 === 0;
    f.phase = long ? "long" : "short";
    msgKey = long ? "pomoLong" : "pomoFocusDone";
  } else {
    f.phase = "focus";
    msgKey = "pomoBreakOver";
  }
  f.t = phaseDur(f.phase);
  f.run = !!pm.auto;
  flash(t(msgKey), "fa-bell", 6000);
  if (PR.sound) chime();
};
const meter = (ic, n, id) =>
  `<div class="meter"><p><span><i class="fa-solid ${ic}"></i> ${n}</span><b id="l${id}"></b></p><div class="track"><i id="b${id}"></i></div></div>`;
const curPos = () =>
  M.status === "Playing"
    ? Math.max(0, Math.min(M.dur || 1e9, M.pos + (Date.now() - M.t0) / 1000))
    : M.pos;
/* Keeps the shown position monotonic for small backwards jitter from the OS
   session while still accepting real seeks (big jumps) and paused updates. */
const smoothPos = (shown, next, playing) => {
  const n = +next;
  if (!Number.isFinite(n) || n < 0) return shown;
  if (!playing) return n;
  if (n < shown && shown - n < 1.5) return shown;
  return n;
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shortT = (s) => {
  const [h, m] = s.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)}`;
};
const timeRange = (s, e) => {
  if (!s) return "";
  const h1 = +s.split(":")[0],
    h2 = +e.split(":")[0],
    ap1 = h1 < 12 ? t("am") : t("pm"),
    ap2 = h2 < 12 ? t("am") : t("pm");
  return ap1 === ap2
    ? `${shortT(s)}–${shortT(e)} ${ap2}`
    : `${shortT(s)} ${ap1}–${shortT(e)} ${ap2}`;
};
const fmtBytes = (n) => {
  n = +n || 0;
  if (n < 1024) return Math.round(n) + " B/s";
  if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + " KB/s";
  return (n / 1048576).toFixed(1) + " MB/s";
};
const fmtSize = (n) => {
  n = +n || 0;
  const g = n / 1073741824;
  return g >= 100 ? Math.round(g) + " GB" : g.toFixed(1) + " GB";
};
const fmtMins = (m) => {
  m = Math.max(0, Math.round(m));
  const h = Math.floor(m / 60),
    r = m % 60;
  return h ? `${h} ${t("hourShort")} ${pad(r)} ${t("minuteShort")}` : `${r} ${t("minuteShort")}`;
};
function spark(vals, max = 0, dim = false) {
  const arr = vals && vals.length ? vals : [0, 0],
    top = max || Math.max(...arr, 1);
  const pts = arr
    .map((v, i) => {
      const x = arr.length > 1 ? (i / (arr.length - 1)) * 100 : 0;
      const y = 28 - clamp((v / top) * 26, 0, 26);
      return x.toFixed(1) + "," + y.toFixed(1);
    })
    .join(" ");
  return `<polyline${dim ? ' class="dim"' : ""} points="${pts}"></polyline>`;
}
const PI = ["fa-regular fa-flag", "fa-solid fa-flag", "fa-solid fa-bolt"];
function parse(txt) {
  let s = "",
    e = "",
    t = txt;
  const r = t.match(/(\d{1,2}):(\d{2})\s*(?:-|–|to)\s*(\d{1,2}):(\d{2})/i);
  if (r) {
    s = pad(+r[1]) + ":" + r[2];
    e = pad(+r[3]) + ":" + r[4];
    t = t.replace(r[0], "");
  } else {
    const q = t.match(/\b(\d{1,2}):(\d{2})\b/);
    if (q) {
      s = pad(+q[1]) + ":" + q[2];
      const m = +q[1] * 60 + +q[2] + 60;
      e = pad(Math.floor(m / 60) % 24) + ":" + pad(m % 60);
      t = t.replace(q[0], "");
    }
  }
  return {
    t:
      t
        .replace(/\s+/g, " ")
        .replace(/\b(at|from)\s*$/i, "")
        .trim() || txt.trim(),
    s,
    e,
  };
}
/* pull 3 dominant colors out of the cover and turn them into a soft gradient backdrop */
function artGradient(img) {
  try {
    const n = 16,
      c = document.createElement("canvas");
    c.width = c.height = n;
    const x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(img, 0, 0, n, n);
    const px = x.getImageData(0, 0, n, n).data,
      buckets = new Map();
    for (let k = 0; k < px.length; k += 4) {
      if (px[k + 3] < 128) continue;
      const r = px[k],
        g = px[k + 1],
        b = px[k + 2],
        mx = Math.max(r, g, b),
        mn = Math.min(r, g, b),
        sat = mx ? (mx - mn) / mx : 0;
      let w = 0.3 + sat * 2.4 + (mx / 255) * 0.35;
      if (mx < 26 || mn > 236) w *= 0.2;
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      let e = buckets.get(key);
      if (!e) buckets.set(key, (e = { r: 0, g: 0, b: 0, w: 0 }));
      e.r += r * w;
      e.g += g * w;
      e.b += b * w;
      e.w += w;
    }
    const all = [...buckets.values()]
      .sort((a, b) => b.w - a.w)
      .map((e) => ({ r: e.r / e.w, g: e.g / e.w, b: e.b / e.w }));
    const out = [];
    for (const col of all) {
      if (out.every((o) => Math.hypot(o.r - col.r, o.g - col.g, o.b - col.b) > 52)) out.push(col);
      if (out.length === 3) break;
    }
    if (!out.length) return "";
    while (out.length < 3) out.push(out[out.length - 1]);
    const rgb = (col, boost) => {
      const lum = 0.299 * col.r + 0.587 * col.g + 0.114 * col.b;
      return [col.r, col.g, col.b]
        .map((v) => clamp(Math.round(lum + (v - lum) * (1 + boost) + 12), 0, 255))
        .join(",");
    };
    const c1 = rgb(out[0], 0.5),
      c2 = rgb(out[1], 0.55),
      c3 = rgb(out[2], 0.55);
    return (
      `radial-gradient(115% 150% at 12% 0%, rgba(${c1},0.96) 0%, rgba(${c1},0) 62%),` +
      `radial-gradient(115% 140% at 88% 6%, rgba(${c2},0.92) 0%, rgba(${c2},0) 58%),` +
      `linear-gradient(118deg, rgba(${c3},0.92) 0%, rgba(${c1},0.84) 48%, rgba(${c2},0.9) 100%)`
    );
  } catch {
    return "";
  }
}
function shrink(src, cb) {
  const i = new Image();
  i.onload = () => {
    const s = 112 / Math.max(i.width, i.height, 1),
      c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(i.width * s));
    c.height = Math.max(1, Math.round(i.height * s));
    c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
    cb(c.toDataURL("image/jpeg", 0.85), artGradient(i));
  };
  i.onerror = () => cb(null, "");
  i.src = src;
}
