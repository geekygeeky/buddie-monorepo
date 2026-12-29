import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

const proxy = {
  "/api": {
    target: "http://127.0.0.1:8787",
    changeOrigin: true,
  },
};

export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(new Date().toISOString()),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      registerType: "autoUpdate",
      injectRegister: false,
      manifest: {
        name: "Buddie",
        short_name: "Buddie",
        id: "/app",
        description:
          "Your personal operating system. Capture anything, never lose track.",
        start_url: "/app?source=pwa",
        scope: "/",
        display: "standalone",
        background_color: "#E4562B",
        theme_color: "#080B10",
        launch_handler: { client_mode: "navigate-existing" },
        handle_links: "preferred",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/icons/icon-maskable-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
        shortcuts: [
          { name: "Capture to Inbox", url: "/app/inbox?capture=1" },
          { name: "My Day", url: "/app" },
        ],
        share_target: {
          action: "/app/inbox",
          method: "GET",
          enctype: "application/x-www-form-urlencoded",
          params: {
            title: "title",
            text: "text",
            url: "url",
          },
        },
      },
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  server: {
    host: true,
    proxy,
    allowedHosts: ["7aa8-41-215-247-83.ngrok-free.app"],
  },
  preview: { host: true, proxy },
});

