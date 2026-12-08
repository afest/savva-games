// Поднимает игру по http:// на свободном порту (127.0.0.1) и запускает в том же вызове проверку,
// подставив адрес вместо index.html: по http:// игра берёт записанный голос, по file:// — синтез.
// node tests/serve.js tests/test-letters.js <папка-скриншотов> [ещё аргументы…]
const http = require("http"), fs = require("fs"), path = require("path"), { spawn } = require("child_process");
const ROOT = path.resolve(__dirname, "..");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".mp3": "audio/mpeg", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "") || "index.html");
  if (!p.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
  fs.readFile(p, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { "Content-Type": TYPES[path.extname(p)] || "application/octet-stream" }); res.end(b); });
});
srv.listen(0, "127.0.0.1", () => {
  const url = `http://127.0.0.1:${srv.address().port}/`;
  const [script, out, ...rest] = process.argv.slice(2);
  const ch = spawn(process.execPath, [script, out, url, ...rest], { stdio: "inherit" });
  ch.on("exit", (code) => { srv.close(); process.exit(code); });
});
