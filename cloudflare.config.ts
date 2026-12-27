import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "hare-ame-judge",
    compatibilityDate: "2026-12-25",
    assets: {
      notFoundHandling: "single-page-application",
    },
  },
});
