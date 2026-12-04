import eslintJs from "@eslint/js";
import globals from "globals";

export default [
  { ignores: ["node_modules/"] },
  eslintJs.configs.recommended,
  {
    files: ["js/**/*.js"],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: {
        ...globals.browser,
        // Lo define /socket.io/socket.io.js, que sirve el servidor.
        io: "readonly",
      },
    },
  },
  {
    files: [
      "servidor/**/*.js",
      "tests/**/*.mjs",
      "scripts/**/*.mjs",
      "eslint.config.mjs",
    ],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: globals.node,
    },
  },
  {
    rules: {
      "no-var": "error",
      "prefer-const": "error",
      eqeqeq: "error",
    },
  },
];
