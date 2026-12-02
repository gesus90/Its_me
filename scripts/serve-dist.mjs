import { resolve, sep } from "node:path";

// Liefert den Build aus dist/ unter 127.0.0.1 aus, wie es ein einfacher Static-Server täte: `/` ist die einzige Seite,
// die gehashten Assets kommen unter ihrem Dateinamen, alle übrigen Pfade ergeben 404. Grundlage der Browser-E2E-Tests.
const ROOT = resolve("dist");
const PORT = 4174;
const page = Bun.file(`${ROOT}/index.html`);
if (!(await page.exists())) throw new Error("dist/index.html fehlt. Vorher `bun run build` ausführen.");

function assetPath(pathname) {
  try {
    const file = resolve(ROOT, `.${decodeURIComponent(pathname)}`);
    return file.startsWith(ROOT + sep) && !file.endsWith(".html") ? file : null;
  } catch {
    return null;
  }
}

Bun.serve({
  hostname: "127.0.0.1",
  port: PORT,
  async fetch(request) {
    const { pathname } = new URL(request.url);
    if (pathname === "/") return new Response(page, { headers: { "content-type": "text/html; charset=utf-8" } });
    const file = assetPath(pathname);
    if (file !== null && (await Bun.file(file).exists())) return new Response(Bun.file(file));
    return new Response("Nicht gefunden", { status: 404 });
  },
});

console.log(`Statischer Build unter http://127.0.0.1:${PORT}/`);
