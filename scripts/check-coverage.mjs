import { resolve } from "node:path";

const report = await Bun.file("coverage/lcov.info").text();
const records = report.split("end_of_record").filter((record) => record.trim());
const covered = new Map();

for (const record of records) {
  const fields = record.trim().split("\n");
  const source = fields.find((field) => field.startsWith("SF:"))?.slice(3);
  if (!source) throw new Error("Coverage-Eintrag ohne Quelldatei.");
  covered.set(resolve(source), fields);
}

const files = Array.from(new Bun.Glob("**/*.{js,jsx,ts,tsx,mjs,cjs,mts,cts}").scanSync({ cwd: "src", onlyFiles: true }));
if (files.length === 0) throw new Error("Keine Anwendungsdateien unter src gefunden.");

for (const file of files) {
  const fields = covered.get(resolve("src", file));
  if (!fields) throw new Error(`Anwendungsdatei fehlt im Coverage-Bericht: src/${file}`);
  for (const [found, hit] of [["LF", "LH"], ["FNF", "FNH"], ["BRF", "BRH"]]) {
    const total = fields.find((field) => field.startsWith(`${found}:`));
    const count = fields.find((field) => field.startsWith(`${hit}:`));
    if ((found !== "BRF" || total || count) && (!total || !count || Number(total.slice(found.length + 1)) !== Number(count.slice(hit.length + 1)))) {
      throw new Error(`Unvollständige Coverage (${found}/${hit}): src/${file}`);
    }
  }
}
