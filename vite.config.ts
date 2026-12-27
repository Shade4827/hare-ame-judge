import { vize } from "@vizejs/vite-plugin/vite-plus";
import { defineConfig } from "vite-plus";

export default defineConfig({
  fmt: {
    ignorePatterns: ["src/data/app-data.json", "dist/**", ".cloudflare/**"],
  },
  lint: {
    rules: {
      "vite-plus/prefer-vite-plus-imports": "error",
      "vite-plus/vitest-matcher-types": "error",
    },
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    options: { typeAware: true, typeCheck: true },
  },
  plugins: [vize({ vue: {} })],
  test: {
    include: ["tests/**/*.test.ts"],
  },
});
