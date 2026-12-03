import { resolve, sep } from "node:path";

// Serves the build from dist/ at 127.0.0.1 like a simple static server would: `/` is the only page, the hashed
// assets are served under their file names, all other paths return 404. Basis of the browser E2E tests. The optional
// arguments name another build directory and port; the E2E tests serve their builds with fictional CV files that way.
const ROOT = resolve(process.argv[2] ?? "dist");
const PORT = Number(process.argv[3] ?? 4174);
const page = Bun.file(`${ROOT}/index.html`);
if (!(await page.exists())) throw new Error(`${ROOT}/index.html fehlt. Vorher \`bun run build\` ausführen.`);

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
