// Sits between the public tunnel and the app. Only the two Twilio webhooks get through,
// so the login page and the CRM are never reachable from the internet.
import http from 'node:http';
const allowed = new Set(['/api/twilio/voice', '/api/twilio/missed']);
http.createServer((req, res) => {
  if (req.method !== 'POST' || !allowed.has(req.url)) return res.writeHead(404).end('Not found');
  const up = http.request({ host: '127.0.0.1', port: 3100, path: req.url, method: 'POST', headers: req.headers }, (r) => {
    res.writeHead(r.statusCode, r.headers);
    r.pipe(res);
  });
  up.on('error', () => res.writeHead(502).end('App is not running'));
  req.pipe(up);
}).listen(3102, '127.0.0.1', () => console.log('webhook proxy on 127.0.0.1:3102'));
