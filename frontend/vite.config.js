import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const certDir = path.resolve(__dirname, "../backend/certs");
const certPath = path.join(certDir, "credflow-server.pem");
const keyPath = path.join(certDir, "credflow-server-key.pem");
const httpsConfig =
  fs.existsSync(certPath) && fs.existsSync(keyPath)
    ? {
        cert: fs.readFileSync(certPath),
        key: fs.readFileSync(keyPath),
      }
    : undefined;
const FRONTEND_PORT = 6500;
const BACKEND_PORT = 6501;
const apiTarget = httpsConfig
  ? `https://127.0.0.1:${BACKEND_PORT}`
  : `http://127.0.0.1:${BACKEND_PORT}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: true,
    ...(httpsConfig ? { https: httpsConfig } : {}),
    port: FRONTEND_PORT,
    allowedHosts: true,
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
        secure: false,
      },
    },
  },
  preview: {
    host: true,
    ...(httpsConfig ? { https: httpsConfig } : {}),
    port: FRONTEND_PORT,
    allowedHosts: true,
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
