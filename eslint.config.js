import js from "@eslint/js";
import jsxA11y from "eslint-plugin-jsx-a11y";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "build/",
      ".react-router/",
      "node_modules/",
      "coverage/",
      "playwright-report/",
      "test-results/",
      "supabase/.temp/",
      ".superpowers/",
      ".claude/",
      "docs/",
      "src/types/database.ts",
    ],
  },
  js.configs.recommended,
  tseslint.configs.strict,
  {
    files: ["scripts/**/*.mjs", "e2e/**/*.mjs"],
    languageOptions: {
      globals: { console: "readonly", process: "readonly", URL: "readonly" },
    },
  },
  jsxA11y.flatConfigs.recommended,
  reactHooks.configs.flat.recommended,
  {
    // Tailwind's reset removes list bullets, and Safari with VoiceOver then
    // stops announcing a list. The explicit role is deliberate there.
    rules: {
      "jsx-a11y/no-redundant-roles": ["error", { ul: ["list"], ol: ["list"] }],
    },
  },
);
