import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const target = env.VITE_PROXY_TARGET?.trim() || "http://127.0.0.1:8000";

  return {
    plugins: [react()],
    server: {
      /** 同时监听 IPv4，避免仅用 127.0.0.1 打开时出现「拒绝连接」 */
      host: true,
      port: 5173,
      proxy: {
        "/api": {
          target,
          changeOrigin: true,
          configure(proxy) {
            proxy.on("error", (err) => {
              console.error("[vite proxy /api]", err.message, "→ 目标:", target);
            });
          },
        },
      },
    },
  };
});
