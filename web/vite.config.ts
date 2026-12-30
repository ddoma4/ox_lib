import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  // Set by files/build.js --obfuscate; must match ox_seed in the manifest.
  define: { __OX_SEED__: JSON.stringify(process.env.VITE_OX_SEED ?? "") },
  server: {
    port: 3000,
    strictPort: true,
    // The game loads the page from another origin during `bun run dev`.
    cors: true,
  },
  build: {
    outDir: "build",
    target: "chrome111",
    // Every Font Awesome icon is bundled, because scripts choose icons by name.
    chunkSizeWarningLimit: 5000,
  },
});
