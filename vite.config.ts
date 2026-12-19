import react from "@vitejs/plugin-react";
import path from "node:path";
import { defineConfig } from "vite";
import electron from "vite-plugin-electron/simple";

export default defineConfig({
  base: "./",
  build: { outDir: "dist/frontend", assetsDir: "assets" },
  plugins: [
    {
      name: "phoenix:csp",
      apply: "build",
      transformIndexHtml: () => [
        {
          tag: "meta",
          attrs: {
            "http-equiv": "Content-Security-Policy",
            content:
              "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-src 'none'",
          },
          injectTo: "head-prepend",
        },
      ],
    },
    react(),
    electron({
      main: {
        entry: "backend/main.ts",
        vite: { build: { outDir: "dist/backend" } },
      },
      preload: {
        input: path.join(import.meta.dirname, "backend/preload.ts"),
        vite: {
          build: {
            outDir: "dist/backend",
            rolldownOptions: { output: { entryFileNames: "[name].cjs" } },
          },
        },
      },
    }),
  ],
});
