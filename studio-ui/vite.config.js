import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Built into src/studio/ui and served by the Site Builder at /studio/.
export default defineConfig({
  base: "/studio/",
  plugins: [react()],
  build: { outDir: "../src/studio/ui", emptyOutDir: true },
});
