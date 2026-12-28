import { defineConfig } from "vite";

const pagesBase = process.env.GITHUB_PAGES === "true" ? "/pulsador/" : "/";

export default defineConfig({
  base: pagesBase,
  publicDir: "public",
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 4173,
    proxy: {
      "/api": {
        target: "http://127.0.0.1:8787",
        changeOrigin: true,
      },
    },
  },
});
