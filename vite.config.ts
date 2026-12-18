import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "/deutsch-admin-center/",
  plugins: [react()],
});
