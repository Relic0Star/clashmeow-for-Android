const http = require('http'),
  fs = require('fs');
const net = require('node:net');
const online = process.argv.includes('--https204');
const stall = process.argv.includes('--stall');
let slowReads = 0;
const targets = new Set(['cp.cloudflare.com:443', 'www.gstatic.com:443']);
const sub = 'http://10.0.2.2:18677#HongKong-01\nhttp://10.0.2.2:18678#Tokyo-02\n';
for (let port of [18676, 18677, 18678]) {
  const s = http.createServer((req, res) => {
    fs.appendFileSync('traffic.log', port + ' ' + req.url + '\n');
    res.setHeader(
      'Subscription-Userinfo',
      'upload=512; download=2048; total=1073741824; expire=1850000000'
    );
    if (req.url === '/second') return res.end('http://10.0.2.2:18678#Second-Profile\n');
    if (req.url === '/slow') {
      const send = () => res.end('http://10.0.2.2:18678#Slow-Refresh\n');
      return slowReads++ ? setTimeout(send, 8000) : send();
    }
    if (req.url === '/provider')
      return res.end(
        "proxy-providers:\n  fixture:\n    type: inline\n    payload:\n      - {name: 'Tokyo Provider', type: http, server: 10.0.2.2, port: 18678}\nproxy-groups:\n  - {name: Live, type: select, use: [fixture]}\nrules: ['MATCH,Live']\n"
      );
    res.end(req.url === '/profile' ? Buffer.from(sub).toString('base64') : 'MEOW-DIRECT-OK\n');
  });
  s.on('connect', (req, sock, head) => {
    fs.appendFileSync('traffic.log', port + ' CONNECT ' + req.url + '\n');
    sock.on('error', () => {});
    // Optional real TLS round trip. Only the two fixed test services may be reached.
    if (targets.has(req.url) && stall) {
      // HTTP CONNECT sockets are half-open. FIN marks the client's actual
      // cancellation. The server's timeout can occur much later.
      sock.once('end', () => {
        fs.appendFileSync('traffic.log', port + ' peer-closed\n');
        sock.end();
      });
      sock.resume();
      sock.setTimeout(12000, () => {
        fs.appendFileSync('traffic.log', port + ' fixture-timeout\n');
        sock.destroy();
      });
      return;
    }
    const nextHop = port === 18677 && req.url === '10.0.2.2:18678';
    if (nextHop || (targets.has(req.url) && online)) {
      if (nextHop) fs.appendFileSync('traffic.log', port + ' CHAIN 18678\n');
      const upstream = net.connect(
        nextHop ? 18678 : 443,
        nextHop ? '127.0.0.1' : req.url.split(':')[0],
        () => {
          sock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
          if (head.length) upstream.write(head);
          upstream.pipe(sock).pipe(upstream);
        }
      );
      upstream.setTimeout(12000, () => upstream.destroy());
      upstream.on('error', () => sock.destroy());
      upstream.on('close', () => sock.destroy());
      sock.on('close', () => upstream.destroy());
      return;
    }
    sock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    sock.on('data', (buf) => {
      if (buf.toString().startsWith('CONNECT ')) {
        fs.appendFileSync('traffic.log', port + ' CHAIN ' + buf.toString().split('\r')[0] + '\n');
        sock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        return;
      }
      sock.end('HTTP/1.1 200 OK\r\nContent-Length: 12\r\nConnection: close\r\n\r\nMEOW-' + port + '!\n');
    });
  });
  s.listen(port, '127.0.0.1');
}
