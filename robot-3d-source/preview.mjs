import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const html = new URL('../line-following-car-3d.html',import.meta.url);
createServer(async(req,res)=>{if(req.url==='/favicon.ico'){res.writeHead(204);res.end();return;}try{const bytes=await readFile(html);res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end(bytes);}catch{res.writeHead(500);res.end('Preview unavailable');}}).listen(8123,'127.0.0.1',()=>console.log('http://127.0.0.1:8123'));
