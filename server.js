import http from "http";
import https from "https";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PORT = process.env.PORT || 3001;
const PROXY_SECRET = process.env.PROXY_SECRET || "";
const NOTION_HOST = "api.notion.com";
const DIST_DIR = path.join(__dirname, "dist");

// MIME types for static files
const MIME = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

function serveStatic(req, res) {
  let filePath = path.join(DIST_DIR, req.url === "/" ? "index.html" : req.url);

  // Strip query strings
  filePath = filePath.split("?")[0];

  if (!fs.existsSync(filePath)) {
    // SPA fallback — serve index.html for any unknown route
    filePath = path.join(DIST_DIR, "index.html");
  }

  const ext = path.extname(filePath);
  const mime = MIME[ext] || "application/octet-stream";

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }
    res.writeHead(200, { "Content-Type": mime });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  // CORS
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, PATCH, DELETE, OPTIONS",
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, Notion-Version, x-proxy-secret",
  );

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  // ── Notion proxy ──────────────────────────────────────────
  if (req.url.startsWith("/notion/")) {
    // Token check
    if (PROXY_SECRET) {
      const token = req.headers["x-proxy-secret"];
      if (token !== PROXY_SECRET) {
        res.writeHead(403, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Forbidden: invalid proxy secret" }));
        return;
      }
    }

    const notionPath = req.url.replace("/notion/", "/v1/");
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      const options = {
        hostname: NOTION_HOST,
        port: 443,
        path: notionPath,
        method: req.method,
        headers: {
          "Content-Type": "application/json",
          "Notion-Version": "2022-06-28",
          ...(req.headers.authorization
            ? { Authorization: req.headers.authorization }
            : {}),
          ...(body ? { "Content-Length": Buffer.byteLength(body) } : {}),
        },
      };

      const proxyReq = https.request(options, (proxyRes) => {
        res.writeHead(proxyRes.statusCode, {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        });
        proxyRes.pipe(res);
      });

      proxyReq.on("error", (err) => {
        console.error("Proxy error:", err.message);
        res.writeHead(502);
        res.end(JSON.stringify({ error: err.message }));
      });

      if (body) proxyReq.write(body);
      proxyReq.end();
    });
    return;
  }

  // ── Static file serving ───────────────────────────────────
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log(`\n✅ Server running on port ${PORT}`);
  console.log(`   Static: ${DIST_DIR}`);
  console.log(
    `   Proxy secret: ${PROXY_SECRET ? "✅ enabled" : "⚠️  not set"}\n`,
  );
});
