const http=require("http"),fs=require('fs');
const sub='http://10.0.2.2:18677#HongKong-01\nhttp://10.0.2.2:18678#Tokyo-02\n';
for(let port of [18676,18677,18678]) {
 const s=http.createServer((req,res)=>{
 fs.appendFileSync("traffic.log",port+' '+req.url+'\n');
 res.setHeader("Subscription-Userinfo","upload=512; download=2048; total=1073741824; expire=1850000000");
 res.end(req.url==='/profile'?Buffer.from(sub).toString("base64"):'MEOW-DIRECT-OK\n')
 });
 s.on('connect',(req,sock)=>{
 fs.appendFileSync("traffic.log",port+' CONNECT '+req.url+'\n');
 sock.write('HTTP/1.1 200 Connection Established\r\n\r\n');
 sock.on('error',()=>{});
 sock.on("data",buf=>{if(buf.toString().startsWith("CONNECT ")){fs.appendFileSync('traffic.log',port+' CHAIN '+buf.toString().split('\r')[0]+'\n');sock.write('HTTP/1.1 200 Connection Established\r\n\r\n');return}
 sock.end("HTTP/1.1 200 OK\r\nContent-Length: 12\r\nConnection: close\r\n\r\nMEOW-"+port+"!\n")})
 });s.listen(port,'127.0.0.1')
}
