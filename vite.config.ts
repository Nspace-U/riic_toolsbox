import { fileURLToPath, URL } from "node:url";

import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import vueDevTools from "vite-plugin-vue-devtools";
import { reviewTodoPlugin } from "./scripts/review-todo/reviewTodoPlugin.ts";

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), vueDevTools(), reviewTodoPlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@arknights/riic-efficiency": fileURLToPath(
        new URL("./packages/riic-efficiency/src/index.ts", import.meta.url),
      ),
    },
  },
});
