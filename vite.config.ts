import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const rootDir = fileURLToPath(new URL("./", import.meta.url));
const examplesDir = path.resolve(rootDir, "examples");

// The library loads an ES module whose own relative URL loads the Wasm binary.
// Copy both together: treating only the JS loader as a hashed Vite asset breaks
// its sibling lookup. The first library candidate is relative to assets/*.js.
function browserWasmAssets(): Plugin {
  let outDir = "";
  return {
    name: "tables-browser-wasm-assets",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const target = path.join(outDir, "assets/wasm");
      mkdirSync(target, { recursive: true });
      for (const name of ["tables_wasm.js", "tables_wasm_bg.wasm"]) {
        const source = path.join(rootDir, "src/wasm/generated", name);
        if (!existsSync(source)) {
          throw new Error("Build the browser query kernel with bun run build:wasm before building examples.");
        }
        copyFileSync(source, path.join(target, name));
      }
    },
  };
}

const siteUrl = "https://moritzbrantner.github.io/tables/";
const icon =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='6' fill='%2317233a'/%3E%3Cg fill='none' stroke='%23f8fafc' stroke-width='2'%3E%3Cpath d='M7 9h18M7 15h18M7 21h18M12 7v18M20 7v18'/%3E%3C/g%3E%3C/svg%3E";

// Every page gets the icon and link-preview tags from its own title and description.
function pageMetadata(): Plugin {
  return {
    name: "tables-page-metadata",
    transformIndexHtml(html, { path: pagePath }) {
      const title = /<title>([^<]*)<\/title>/.exec(html)?.[1];
      const description = /name="description"\s+content="([^"]*)"/.exec(html)?.[1];
      if (!title || !description) {
        throw new Error(`${pagePath} needs a title and a description.`);
      }

      const file = path.basename(pagePath);
      const url = file === "index.html" ? siteUrl : `${siteUrl}${file}`;
      const image = `${siteUrl}social-preview.png`;
      const properties = {
        "og:type": "website",
        "og:site_name": "@moritzbrantner/tables",
        "og:title": title,
        "og:description": description,
        "og:url": url,
        "og:image": image,
        "og:image:width": "1200",
        "og:image:height": "630",
        "og:image:alt": "A table of sales accounts with sorting, filters and selected rows",
      };

      return [
        { tag: "link", attrs: { rel: "icon", href: icon }, injectTo: "head" },
        { tag: "link", attrs: { rel: "canonical", href: url }, injectTo: "head" },
        ...Object.entries(properties).map(([property, content]) => ({
          tag: "meta",
          attrs: { property, content },
          injectTo: "head" as const,
        })),
        { tag: "meta", attrs: { name: "twitter:card", content: "summary_large_image" }, injectTo: "head" },
      ];
    },
  };
}

export default defineConfig({
  base: process.env.BASE_PATH ?? "/",
  build: {
    rolldownOptions: {
      input: {
        benchmarks: path.resolve(examplesDir, "benchmarks.html"),
        dense: path.resolve(examplesDir, "dense.html"),
        index: path.resolve(examplesDir, "index.html"),
        localization: path.resolve(examplesDir, "localization.html"),
        server: path.resolve(examplesDir, "server.html"),
        states: path.resolve(examplesDir, "states.html"),
        variations: path.resolve(examplesDir, "variations.html"),
        wide: path.resolve(examplesDir, "wide.html"),
        windowed: path.resolve(examplesDir, "windowed.html"),
      },
    },
  },
  plugins: [react(), tailwindcss(), browserWasmAssets(), pageMetadata()],
  root: examplesDir,
  resolve: {
    alias: [
      {
        find: /^@moritzbrantner\/tables$/,
        replacement: path.resolve(rootDir, "src/index.ts"),
      },
      {
        find: /^@moritzbrantner\/tables\/react$/,
        replacement: path.resolve(rootDir, "src/react.tsx"),
      },
      {
        find: /^@moritzbrantner\/tables\/data$/,
        replacement: path.resolve(rootDir, "src/data.ts"),
      },
      {
        find: /^@moritzbrantner\/tables\/server$/,
        replacement: path.resolve(rootDir, "src/server.ts"),
      },
      {
        find: /^@moritzbrantner\/tables\/view-state$/,
        replacement: path.resolve(rootDir, "src/view-state.ts"),
      },
      {
        find: /^@moritzbrantner\/tables\/virtualization$/,
        replacement: path.resolve(rootDir, "src/virtualization.ts"),
      },
      {
        find: /^@moritzbrantner\/tables\/wasm$/,
        replacement: path.resolve(rootDir, "src/wasm.ts"),
      },
    ],
    dedupe: ["react", "react-dom"],
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
  },
});
