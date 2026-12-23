/* Typed native bridge.
 *
 * The renderer talks to the Rust backend through @tauri-apps/api's global
 * `invoke()` and `listen()` bindings (withGlobalTauri).
 *
 * @typedef {Object} DisplayInfo
 * @property {string} id
 * @property {string} name
 * @property {number} index
 * @property {number} width Logical pixels
 * @property {number} height Logical pixels
 * @property {number} scaleFactor
 * @property {boolean} primary
 *
 * @typedef {Object} StatsPayload
 * @property {number} cpu
 * @property {number} ram
 * @property {number} ramUsed
 * @property {number} ramTotal
 * @property {{drive: string, total: number, used: number, pct: number}|null} disk
 * @property {number} rx
 * @property {number} tx
 * @property {{level: number, charging: boolean, minutes: number|null}|null} battery
 * @property {Array<{name: string, cpu: number, mem: number}>} procs
 */
const bridge = (() => {
  const tauri = typeof window !== "undefined" ? window.__TAURI__ : null;
  const isTauri = !!(tauri && tauri.core && typeof tauri.core.invoke === "function");
  const invoke = isTauri ? tauri.core.invoke.bind(tauri.core) : null;

  /** Fire-and-forget Tauri command: failures must never break renderer flows. */
  const fire = (command, args) => {
    if (invoke) invoke(command, args).catch(() => {});
  };

  /** Invoke a command that returns a value; resolves to `fallback` without Tauri. */
  const call = (command, args, fallback) =>
    invoke ? invoke(command, args) : Promise.resolve(fallback);

  /**
   * @param {string} name Tauri event name
   * @param {(payload: any) => void} cb
   */
  const on = (name, cb) => {
    if (tauri && tauri.event)
      tauri.event.listen(name, (event) => cb(event.payload)).catch(() => {});
  };

  const api = {
    isTauri,

    /** @param {boolean} value */
    ignore(value) {
      fire("ignore_mouse", { ignore: !!value });
    },

    /** @param {boolean} watching */
    watchCursor(watching) {
      fire("watch_cursor", { on: !!watching });
    },

    /** @param {"play"|"next"|"prev"} key */
    media(key) {
      fire("media_key", { key });
    },

    /** Seeks the current media session. @param {number} pos seconds */
    seek(pos) {
      fire("media_seek", { pos: +pos || 0 });
    },

    /** @param {string} text */
    copy(text) {
      fire("copy_text", { text: String(text ?? "") });
    },

    quit() {
      fire("quit_app");
    },

    /**
     * @param {string} title
     * @param {string} body
     */
    notify(title, body) {
      fire("notify", { title, body });
    },

    /**
     * @param {string} name
     * @returns {Promise<boolean>}
     */
    tool(name) {
      return call("tool", { name }, false);
    },

    /** @returns {Promise<boolean>} */
    recStart() {
      return call("rec_start", undefined, false);
    },

    /** @returns {Promise<boolean>} */
    recStop() {
      return call("rec_stop", undefined, false);
    },

    /** @returns {Promise<string>} */
    appVersion() {
      return call("app_version", undefined, "");
    },

    /** @returns {Promise<{current: string, available: string|null}>} */
    updateCheck() {
      return call("update_check", undefined, { current: "", available: null });
    },

    /** Downloads and verifies an update; resolves before installation. @returns {Promise<void>} */
    updateInstall() {
      return call("update_install", undefined, undefined);
    },

    /** Installs the staged update and restarts the app. @returns {Promise<void>} */
    restartApp() {
      return call("restart_app", undefined, undefined);
    },

    /** @param {string} url */
    openUrl(url) {
      fire("open_url", { url: String(url ?? "") });
    },

    /** @param {(p: {downloaded: number, total: number|null, pct: number|null}) => void} cb */
    onUpdateProgress(cb) {
      on("update-progress", cb);
    },

    /** @param {() => void} cb */
    onUpdateReady(cb) {
      on("update-ready", cb);
    },

    /** @param {boolean} subscribed */
    statsSub(subscribed) {
      fire("stats_sub", { on: !!subscribed });
    },

    /** @returns {Promise<boolean>} */
    getStartup() {
      return call("startup_get", undefined, false);
    },

    /** @param {boolean} enabled */
    setStartup(enabled) {
      fire("startup_set", { enabled: !!enabled });
    },

    /** @param {"en"|"ar"} lang */
    setLang(lang) {
      fire("set_lang", { lang });
    },

    setPosition() {
      fire("position_set");
    },

    /** @returns {Promise<DisplayInfo[]>} */
    getDisplays() {
      return call("displays_get", undefined, []);
    },

    /**
     * @param {string} id
     * @returns {Promise<DisplayInfo[]>}
     */
    setDisplay(id) {
      return call("set_display", { id: String(id || "primary") }, []);
    },

    /**
     * @param {number} w
     * @param {number} h
     */
    setSize(w, h) {
      fire("island_size", { w, h });
    },

    /** @param {boolean} paused */
    clipPaused(paused) {
      fire("clip_pause", { paused: !!paused });
    },

    /** @param {number} dir */
    volume(dir) {
      fire("volume", { dir });
    },

    /** @returns {Promise<number|null>} */
    getVolume() {
      return call("volume_get", undefined, null);
    },

    /** @returns {Promise<{ok: boolean, lat?: number, lng?: number, city?: string, region?: string, country?: string, timezone?: string}>} */
    detectLocation() {
      return call("detect_location", undefined, { ok: false, error: "unsupported" });
    },

    /**
     * @param {string} name
     * @param {(payload: any) => void} cb
     */
    onEvent(name, cb) {
      on(name, cb);
    },

    /** @param {(s: StatsPayload) => void} cb */
    onStats(cb) {
      on("stats", cb);
    },

    /** @param {(text: string) => void} cb */
    onClip(cb) {
      on("clip", cb);
    },

    /** @param {() => void} cb */
    onClipSkip(cb) {
      on("clip-skip", cb);
    },

    /** @param {(state: Record<string, any>) => void} cb */
    onMedia(cb) {
      on("media-state", cb);
    },

    /** @param {(volume: number) => void} cb */
    onVolume(cb) {
      on("volume", cb);
    },

    /** @param {(point: {x: number, y: number}) => void} cb */
    onCursorPosition(cb) {
      on("cursor-position", cb);
    },

    /** @param {(displays: DisplayInfo[]) => void} cb */
    onDisplaysChanged(cb) {
      on("displays-changed", cb);
    },

    /** @param {() => void} cb */
    onUserActivity(cb) {
      on("user-activity", cb);
    },
  };

  return api;
})();
