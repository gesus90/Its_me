import { plugin } from "bun";
import { afterAll } from "bun:test";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";
import { createInstrumenter } from "istanbul-lib-instrument";
import { INSTRUMENTER_OPTIONS, PRELOAD_TARGET, isMeasurable, loaderFor } from "./coverage-config.mjs";

// scripts/measure-coverage.mjs loads this file with `bun test --preload`. Bun itself only measures lines and functions;
// Istanbul additionally counts statements and branches and instruments every loaded file of the area for that.
if (!existsSync(PRELOAD_TARGET)) throw new Error(`${PRELOAD_TARGET} fehlt. Die Messung startet über scripts/measure-coverage.mjs.`);
const { source, output } = JSON.parse(readFileSync(PRELOAD_TARGET, "utf8"));

const root = resolve(source) + sep;
const instrumenter = createInstrumenter(INSTRUMENTER_OPTIONS);
const filter = new RegExp(`^${root.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}.*\\.[cm]?[jt]sx?$`);

plugin({
  name: "istanbul",
  setup(build) {
    build.onLoad({ filter }, async ({ path }) => {
      const code = await Bun.file(path).text();
      return { contents: isMeasurable(path) ? instrumenter.instrumentSync(code, path) : code, loader: loaderFor(path) };
    });
  },
});

// Hooks in a preload file apply to the whole run; afterwards the counters are final.
afterAll(() => {
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(globalThis.__coverage__ ?? {}));
});
