#!/usr/bin/env node
/**
 * 本地开发静态服务器 + 一键同步默认值 API（仅限 127.0.0.1）。
 * 用法：node tools/dev-server.mjs [port]   （默认 8020）
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(SCRIPT_DIR, '..');
const SYNC_SCRIPT = path.join(SCRIPT_DIR, 'sync-defaults.mjs');
const PORT = Math.max(1, Math.min(65535, Number(process.argv[2]) || 8020));
const MAX_BODY_BYTES = 5 * 1024 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function handleSyncDefaults(req, res) {
  const chunks = [];
  let total = 0;
  let aborted = false;

  req.on('data', (chunk) => {
    total += chunk.length;
    if (total > MAX_BODY_BYTES) {
      aborted = true;
      sendJson(res, 413, { ok: false, error: 'Payload too large (> 5 MB)' });
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });

  req.on('end', () => {
    if (aborted) return;
    const raw = Buffer.concat(chunks).toString('utf8');
    try {
      JSON.parse(raw);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: `Invalid JSON: ${err.message}` });
      return;
    }

    const syncRes = spawnSync(process.execPath, [SYNC_SCRIPT, '--stdin'], {
      input: raw,
      encoding: 'utf8',
      cwd: ROOT,
      maxBuffer: 8 * 1024 * 1024
    });
    if (syncRes.status !== 0) {
      const msg = (syncRes.stderr || syncRes.stdout || 'sync-defaults failed').trim();
      sendJson(res, 500, { ok: false, error: msg });
      return;
    }

    const checkRes = spawnSync(process.execPath, [SYNC_SCRIPT, '--stdin', '--check'], {
      input: raw,
      encoding: 'utf8',
      cwd: ROOT,
      maxBuffer: 8 * 1024 * 1024
    });
    if (checkRes.status !== 0) {
      const msg = (checkRes.stderr || checkRes.stdout || 'sync-defaults --check failed').trim();
      sendJson(res, 500, { ok: false, error: msg });
      return;
    }

    const output = `${syncRes.stdout || ''}\n${checkRes.stdout || ''}`.trim();
    const changed = /已更新/.test(syncRes.stdout || '');
    sendJson(res, 200, { ok: true, changed, output });
  });

  req.on('error', (err) => {
    if (!aborted) sendJson(res, 500, { ok: false, error: err.message });
  });
}

function serveStatic(req, res, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  let rel = decoded.replace(/^\/+/, '');
  let target = path.resolve(ROOT, rel);
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(target, (err, stat) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }
    if (stat.isDirectory()) {
      target = path.join(target, 'index.html');
    }
    fs.stat(target, (err2, stat2) => {
      if (err2 || !stat2.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const ext = path.extname(target).toLowerCase();
      const mime = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': stat2.size,
        'Cache-Control': 'no-cache'
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      fs.createReadStream(target).pipe(res);
    });
  });
}

const server = http.createServer((req, res) => {
  const host = req.headers.host || `127.0.0.1:${PORT}`;
  const url = new URL(req.url || '/', `http://${host}`);

  if (url.pathname === '/api/sync-defaults') {
    if (req.method === 'POST') {
      handleSyncDefaults(req, res);
    } else {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
    }
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  serveStatic(req, res, url.pathname);
});

server.on('error', (err) => {
  console.error(`[dev-server] 启动失败: ${err.message}`);
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Serving http://127.0.0.1:${PORT}/ (POST /api/sync-defaults enabled) - press Ctrl+C to stop.`);
});
