import http from 'http';
import fs from 'fs';
import path from 'path';
const T = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
};
http
  .createServer((q, s) => {
    let p = path.join(import.meta.dirname, decodeURIComponent(q.url.split('?')[0]));
    if (p.endsWith(path.sep)) p += 'index.html';
    fs.readFile(p, (e, d) => {
      s.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-store' });
      s.end(e ? '' : d);
    });
  })
  .listen(8124, '127.0.0.1');
