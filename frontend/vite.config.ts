import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, resolve(__dirname, "."), "");
  const hassTarget = (env.VITE_HASS_URL ?? "").trim().replace(/\/+$/, "");
  // Vite inlines every `import.meta.env.VITE_*` reference during a build, even inside `if (import.meta.env.DEV)`
  // guards, so a `VITE_HASS_ACCESS_TOKEN` in `.env.local` would be baked into the committed `www/` bundle.
  // Force the dev-only HA override keys to empty strings for builds; `vite` (serve) still gets them natively.
  // Guarded by CI steps "Fail if a JWT/HA token is in the working tree" and "Fail if the build embedded a token".
  const buildDefines =
    command === "build"
      ? {
          "import.meta.env.VITE_HASS_URL": JSON.stringify(""),
          "import.meta.env.VITE_HASS_ACCESS_TOKEN": JSON.stringify(""),
        }
      : {};

  return {
    define: buildDefines,
    plugins: [react()],
    server: {
      /** Show Network URL in terminal; wall displays often hit the machine by LAN IP. */
      host: true,
      port: 5173,
      /**
       * Dev-only: `/api/*` must hit Home Assistant, not Vite. Without this, relative HA URLs like
       * `/api/camera_proxy_stream/...` and `/api/skydark_calendar/photo/...` resolve to
       * `http://localhost:5173/api/...` → 404. Requires `VITE_HASS_URL` in `.env.local`.
       */
      proxy: hassTarget
        ? {
            "/api": {
              target: hassTarget,
              changeOrigin: true,
              secure: false,
              ws: true,
            },
          }
        : undefined,
    },
    resolve: {
      alias: {
        "@": resolve(__dirname, "./src"),
      },
    },
    base: "/skydark/",
    build: {
      outDir: resolve(__dirname, "../custom_components/skydark_calendar/www"),
      emptyOutDir: true,
      rollupOptions: {
        input: {
          main: resolve(__dirname, "index.html"),
        },
        output: {
          // Content-hash every emitted asset, including the entry. A stable
          // `assets/main.js` is served without Cache-Control, so browsers keep
          // running the stale cached copy after an update even on refresh or
          // restart. index.html is served no-store by the Python backend, so it
          // always points at the current hashed entry.
          entryFileNames: "assets/[name]-[hash].js",
          chunkFileNames: "assets/[name]-[hash].js",
          assetFileNames: "assets/[name]-[hash][extname]",
        },
      },
    },
  };
});
