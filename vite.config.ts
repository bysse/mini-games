import { readdirSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const root = fileURLToPath(new URL(".", import.meta.url));

// Every games/<id>/index.html becomes its own page in the build.
const gamePages = Object.fromEntries(
  readdirSync(resolve(root, "games"), { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(resolve(root, "games", d.name, "index.html")))
    .map((d) => [d.name, resolve(root, "games", d.name, "index.html")]),
);

export default defineConfig({
  // Relative base so the build works from any static host or subfolder.
  base: "./",
  resolve: {
    alias: { "@shared": resolve(root, "src/shared") },
  },
  build: {
    target: "es2022",
    rollupOptions: {
      input: { index: resolve(root, "index.html"), ...gamePages },
    },
  },
});
