// Fills public/ with what the Worker serves as static files: the page, taken
// from the Python package so there is one copy of it, and the noise loop.
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { brownNoise, wavBytes } from "./noise.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const page = join(here, "..", "..", "somnus", "static");
const out = join(here, "..", "public");

mkdirSync(out, { recursive: true });
for (const name of ["index.html", "app.js", "style.css"]) {
  copyFileSync(join(page, name), join(out, name));
}
writeFileSync(join(out, "noise.wav"), wavBytes(brownNoise(30)));
console.log(`built ${out}`);
