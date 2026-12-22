/* Typed native bridge.
 *
 * The Tauri build talks to the Rust backend through @tauri-apps/api's global
 * `invoke()` and `listen()` bindings (withGlobalTauri). The Electron build
 * still runs through the legacy preload bridge while the migration is in
 * progress; that path is the only place `window.api` is read.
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
  const electron = !isTauri && typeof window !== "undefined" ? window.api : null;
  const invoke = isTauri ? tauri.core.invoke.bind(tauri.core) : null;

  /** Fire-and-forget Tauri command: failures must never break renderer flows. */
  const fire = (command, args) => {
    invoke(command, args).catch(() => {});
  };

  /**
   * @param {string} name Tauri event name
   * @param {(payload: any) => void} cb
   */
  const on = (name, cb) => {
    tauri.event.listen(name, (event) => cb(event.payload)).catch(() => {});
  };

  /** @param {string} method @param {(...args: any[]) => void} cb */
  const onElectron = (method, cb) => {
    if (electron && typeof electron[method] === "function") electron[method](cb);
  };

  const api = {
    isTauri,

    /** @param {boolean} value */
    ignore(value) {
      if (isTauri) fire("ignore_mouse", { ignore: !!value });
      else electron?.ignore(!!value);
    },

    /** @param {boolean} watching */
    watchCursor(watching) {
      if (isTauri) fire("watch_cursor", { on: !!watching });
      else electron?.watchCursor(!!watching);
    },

    /** @param {"play"|"next"|"prev"} key */
    media(key) {
      if (isTauri) fire("media_key", { key });
      else electron?.media(key);
    },

    /** @param {string} text */
    copy(text) {
      if (isTauri) fire("copy_text", { text: String(text ?? "") });
      else electron?.copy(String(text ?? ""));
    },

    quit() {
      if (isTauri) fire("quit_app");
      else electron?.quit();
    },

    /**
     * @param {string} title
     * @param {string} body
     */
    notify(title, body) {
      if (isTauri) fire("notify", { title, body });
      else electron?.notify(title, body);
    },

    /**
     * @param {string} name
     * @returns {Promise<boolean>}
     */
    tool(name) {
      if (isTauri) return invoke("tool", { name });
      return Promise.resolve(electron ? electron.tool(name) : false);
    },

    /** @returns {Promise<boolean>} */
    recStart() {
      if (isTauri) return invoke("rec_start");
      return Promise.resolve(false);
    },

    /** @returns {Promise<boolean>} */
    recStop() {
      if (isTauri) return invoke("rec_stop");
      return Promise.resolve(false);
    },

    /** @param {boolean} subscribed */
    statsSub(subscribed) {
      if (isTauri) fire("stats_sub", { on: !!subscribed });
      else electron?.statsSub(!!subscribed);
    },

    /** @returns {Promise<boolean>} */
    getStartup() {
      if (isTauri) return invoke("startup_get");
      return Promise.resolve(electron ? electron.getStartup() : false);
    },

    /** @param {boolean} enabled */
    setStartup(enabled) {
      if (isTauri) fire("startup_set", { enabled: !!enabled });
      else electron?.setStartup(!!enabled);
    },

    /** @param {"en"|"ar"} lang */
    setLang(lang) {
      if (isTauri) fire("set_lang", { lang });
      else electron?.setLang(lang);
    },

    /** @param {unknown} position preserved for the legacy Electron settings message */
    setPosition(position) {
      if (isTauri) fire("position_set");
      else electron?.setPosition(position);
    },

    /** @returns {Promise<DisplayInfo[]>} */
    getDisplays() {
      if (isTauri) return invoke("displays_get");
      return Promise.resolve(electron ? electron.getDisplays() : []);
    },

    /**
     * @param {string} id
     * @returns {Promise<DisplayInfo[]>}
     */
    setDisplay(id) {
      if (isTauri) return invoke("set_display", { id: String(id || "primary") });
      if (electron && electron.setDisplay) {
        return Promise.resolve(electron.setDisplay(String(id || "primary"))).then((list) =>
          Array.isArray(list) ? list : [],
        );
      }
      return Promise.resolve([]);
    },

    /**
     * @param {number} w
     * @param {number} h
     */
    setSize(w, h) {
      if (isTauri) fire("island_size", { w, h });
      else electron?.setSize(w, h);
    },

    /** @param {boolean} paused */
    clipPaused(paused) {
      if (isTauri) fire("clip_pause", { paused: !!paused });
      else electron?.clipPaused(!!paused);
    },

    /** @param {number} dir */
    volume(dir) {
      if (isTauri) fire("volume", { dir });
      else electron?.volume(dir);
    },

    /** @returns {Promise<number|null>} */
    getVolume() {
      if (isTauri) return invoke("volume_get");
      return Promise.resolve(electron ? electron.getVolume() : null);
    },

    /** @returns {Promise<{ok: boolean, lat?: number, lng?: number, city?: string, region?: string, country?: string, timezone?: string}>} */
    detectLocation() {
      if (isTauri) return invoke("detect_location");
      return Promise.resolve(
        electron ? electron.detectLocation() : { ok: false, error: "unsupported" },
      );
    },

    /** @param {string} name */
    onEvent(name, cb) {
      if (isTauri) on(name, cb);
    },

    /** @param {(s: StatsPayload) => void} cb */
    onStats(cb) {
      if (isTauri) on("stats", cb);
      else onElectron("onStats", cb);
    },

    /** @param {(text: string) => void} cb */
    onClip(cb) {
      if (isTauri) on("clip", cb);
      else onElectron("onClip", cb);
    },

    /** @param {() => void} cb */
    onClipSkip(cb) {
      if (isTauri) on("clip-skip", cb);
      else onElectron("onClipSkip", cb);
    },

    /** @param {(state: Record<string, any>) => void} cb */
    onMedia(cb) {
      if (isTauri) on("media-state", cb);
      else onElectron("onMedia", cb);
    },

    /** @param {(volume: number) => void} cb */
    onVolume(cb) {
      if (isTauri) on("volume", cb);
      else onElectron("onVolume", cb);
    },

    /** @param {(point: {x: number, y: number}) => void} cb */
    onCursorPosition(cb) {
      if (isTauri) on("cursor-position", cb);
      else onElectron("onCursorPosition", cb);
    },

    /** @param {(displays: DisplayInfo[]) => void} cb */
    onDisplaysChanged(cb) {
      if (isTauri) on("displays-changed", cb);
      else onElectron("onDisplaysChanged", cb);
    },

    /** @param {() => void} cb */
    onUserActivity(cb) {
      if (isTauri) on("user-activity", cb);
      else if (electron && electron.onUserActivity) electron.onUserActivity(cb);
    },
  };

  return api;
})();
