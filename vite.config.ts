import { defineConfig } from "vite";

// https://vite.dev/config/
export default defineConfig(() => ({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: false,
    watch: {
      // 忽略 Rust 后端目录，避免不必要的重编译触发
      ignored: ["**/src-tauri/**"],
    },
  },
}));
