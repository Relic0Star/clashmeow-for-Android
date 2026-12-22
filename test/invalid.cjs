const fs=require('fs');
require('http').createServer((req,res)=>{
  res.setHeader('Content-Type','text/plain');
  if(req.url==='/guard')res.end('proxies:\n  - { name: Secure-A, type: trojan, server: 10.0.2.2, port: 18677, password: localtest, sni: example.com }\n  - { name: Secure-B, type: trojan, server: 10.0.2.2, port: 18678, password: localtest, sni: example.com }\n')
  else res.end('<<<< invalid yaml');
}).listen(18680,'127.0.0.1');
