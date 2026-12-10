import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const certDir = path.resolve(__dirname, "../backend/certs");
const httpsConfig = {
  cert: fs.readFileSync(path.join(certDir, "credflow-server.pem")),
  key: fs.readFileSync(path.join(certDir, "credflow-server-key.pem")),
};

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  server: {
    host: true,
    https: httpsConfig,
    port: 3500,
    allowedHosts: true,
    proxy: {
      "/api": {
        target: "https://127.0.0.1:3501",
        changeOrigin: true,
        secure: false,
      },
    },
  },
  preview: {
    host: true,
    https: httpsConfig,
    port: 3500,
    allowedHosts: true,
    proxy: {
      "/api": {
        target: "https://127.0.0.1:3501",
        changeOrigin: true,
        secure: false,
      },
    },
  },
});
