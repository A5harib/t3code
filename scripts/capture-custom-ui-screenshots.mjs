#!/usr/bin/env node
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const DIST_DIR = path.join(REPO_ROOT, "apps", "web", "dist");
const OUT_DIR = path.join(REPO_ROOT, "docs", "custom-ui-screenshots");

const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
const { chromium } = require("playwright");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".json": "application/json; charset=utf-8",
  ".wasm": "application/wasm",
};

const MOCK_HANDOFF_HTML = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { margin: 0; background: #090a0f; color: #f5f5f5; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; }
  .card { width: 410px; border: 1px solid rgba(255,255,255,0.1); background: linear-gradient(180deg, rgba(255,255,255,0.045), rgba(255,255,255,0.01)), #111218; border-radius: 14px; padding: 20px; box-shadow: inset 0 1px 0 rgba(255,255,255,0.08), 0 20px 50px rgba(0,0,0,0.6); }
  .meta { font-size: 11px; color: #8c8f99; margin-bottom: 8px; font-family: ui-monospace, monospace; }
  h1 { font-size: 15px; font-weight: 600; margin: 0 0 6px; color: #f5f5f5; }
  p { font-size: 12px; color: #9a9da8; margin: 0 0 16px; line-height: 1.5; }
  .otp { display: flex; gap: 8px; margin-bottom: 16px; }
  .box { flex: 1; height: 38px; display: flex; align-items: center; justify-content: center; border-radius: 8px; background: rgba(0,0,0,0.45); border: 1px solid rgba(255,255,255,0.12); font-size: 16px; font-weight: 600; color: #f5f5f5; font-family: ui-monospace, monospace; }
  .btn { width: 100%; height: 34px; border-radius: 8px; border: 0; background: #346BF1; color: #fff; font-weight: 500; font-size: 12.5px; }
</style>
</head>
<body>
  <div class="card">
    <div class="meta">linkedin.com/checkpoint/challenge</div>
    <h1>Enter the 6-digit verification code</h1>
    <p>Sent to a***@gmail.com to finish your Senior Engineer application.</p>
    <div class="otp">
      <div class="box">4</div>
      <div class="box">8</div>
      <div class="box">2</div>
      <div class="box">9</div>
      <div class="box">1</div>
      <div class="box">·</div>
    </div>
    <button class="btn">Verify and continue</button>
  </div>
</body>
</html>`;

const MOCK_GATE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="192" viewBox="0 0 320 192">
  <rect width="320" height="192" fill="#0b0c11" />
  <rect x="16" y="16" width="288" height="160" rx="10" fill="#14161e" stroke="#262936" />
  <text x="32" y="46" fill="#f5f5f5" font-family="system-ui, sans-serif" font-size="13" font-weight="600">Review application</text>
  <rect x="32" y="64" width="256" height="8" rx="4" fill="#262936" />
  <rect x="32" y="82" width="180" height="8" rx="4" fill="#262936" />
  <rect x="32" y="118" width="144" height="34" rx="8" fill="#346BF1" stroke="#f59e0b" stroke-width="2" />
  <text x="52" y="139" fill="#ffffff" font-family="system-ui, sans-serif" font-size="12" font-weight="500">Submit application</text>
</svg>`;

function startStaticServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = new URL(req.url || "/", "http://127.0.0.1");
      if (reqUrl.pathname === "/__mock-handoff.html") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(MOCK_HANDOFF_HTML);
      }
      if (reqUrl.pathname === "/__mock-gate.png") {
        res.writeHead(200, { "Content-Type": "image/svg+xml" });
        return res.end(MOCK_GATE_SVG);
      }

      const rel = reqUrl.pathname === "/" ? "index.html" : reqUrl.pathname.replace(/^\/+/, "");
      let filePath = path.resolve(DIST_DIR, rel);
      if (!filePath.startsWith(path.resolve(DIST_DIR))) {
        res.writeHead(403);
        return res.end("Forbidden");
      }
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(DIST_DIR, "index.html");
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
      fs.createReadStream(filePath).pipe(res);
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { server, port } = await startStaticServer();
  const baseUrl = `http://127.0.0.1:${port}/`;

  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  });

  const shots = [
    { view: "1", file: "01-sidebar-limits-surf-today.png", height: 800 },
    { view: "2", file: "02-composer-tint-triage-and-rail.png", height: 800 },
    { view: "3", file: "03-surf-inline-handoff-and-gate.png", height: 960 },
    { view: "4", file: "04-project-tickers-and-fanout.png", height: 800 },
    { view: "5", file: "05-privacy-mode-toggle.png", height: 800 },
  ];

  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    for (const shot of shots) {
      await page.setViewportSize({ width: 1280, height: shot.height });
      const target = `${baseUrl}?view=${shot.view}#custom-ui-showcase`;
      await page.goto("about:blank");
      await page.goto(target, { waitUntil: "networkidle" });
      await page.waitForTimeout(1200);
      await page.screenshot({ path: path.join(OUT_DIR, shot.file), fullPage: false });
      console.log(`Captured ${shot.file}`);
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
