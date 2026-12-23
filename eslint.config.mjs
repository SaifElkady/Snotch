import js from "@eslint/js";

export default [
  {
    ignores: [
      "node_modules/**",
      "dist/**",
      "out/**",
      "src/fonts/**",
      "src/assets/**",
      "src/vendor/**",
      "docs/**",
      "src-tauri/**",
      "test/**",
      "target/**",
      ".superpowers/**",
    ],
  },
  js.configs.recommended,
  {
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "module",
      globals: {
        Buffer: "readonly",
        console: "readonly",
        process: "readonly",
        URL: "readonly",
      },
    },
  },
  {
    files: ["src/js/**/*.js"],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: "script",
      globals: {
        window: "readonly",
        document: "readonly",
        navigator: "readonly",
        console: "readonly",
        localStorage: "readonly",
        setTimeout: "readonly",
        clearTimeout: "readonly",
        setInterval: "readonly",
        clearInterval: "readonly",
        requestAnimationFrame: "readonly",
        cancelAnimationFrame: "readonly",
        performance: "readonly",
        getComputedStyle: "readonly",
        ResizeObserver: "readonly",
        AudioContext: "readonly",
        Image: "readonly",
        Date: "readonly",
        Intl: "readonly",
      },
    },
    rules: {
      "no-empty": ["error", { allowEmptyCatch: true }],
      "no-unused-vars": ["error", { vars: "local", args: "none", caughtErrors: "none" }],
      // Renderer scripts share top-level declarations across files loaded in order.
      "no-undef": "off",
    },
  },
];
