# Snotch screenshots and demo

Portfolio captures linked from the root [README](../README.md):

- [`home.png`](home.png) - Home panel with media controls, clock, and next task
- [`tasks.png`](tasks.png) - Tasks panel with grouped tasks, priorities, repeat rules, and notes
- [`system.png`](system.png) - System panel with performance, network, storage, battery, and processes
- [`settings.png`](settings.png) - Settings with appearance, prayer, reminders, updates, and About links
- [`demo.gif`](demo.gif) - Closed line, Home, Tasks, System, and collapse

These images are rendered from the real renderer (`src/index.html`, `src/styles.css`, and `src/js/`) with sample media/system data supplied through a mocked Tauri bridge, composited on a desktop-style backdrop. They show the actual UI markup, styles, and data bindings, but they are not captures of the native Windows window frame. The Settings capture includes a staged update to show the **Restart now** state.

To recapture from the native app, run `npm run tauri:dev` (or the built release executable), set a clean desktop background, and capture the island region at 2x for crisp text. Keep filenames stable so the README links do not need to move.
