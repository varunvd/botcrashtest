import { fileURLToPath } from "node:url";
import { defineConfig } from "tsup";

// One self-contained file so `npx botcrashtest` installs nothing else.
export default defineConfig({
  entry: { cli: "src/bin.ts" },
  format: ["esm"],
  platform: "node",
  target: "node20",
  clean: true,
  noExternal: [/.*/],
  banner: { js: "#!/usr/bin/env node" },
  esbuildOptions(o) {
    o.alias = { "@botcrashtest/scanner": fileURLToPath(new URL("../scanner/src/index.ts", import.meta.url)) };
  },
});
