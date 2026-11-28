const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
module.exports=async function withStaticUI(run){
 const root=path.resolve(__dirname,'../public'),indexFile=path.join(root,'index.html');
 const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2'};
 const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name));if(!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}fs.readFile(file,(error,body)=>{if(error){if(!path.extname(name)&&!name.startsWith('/api/')&&!name.startsWith('/health/')){fs.readFile(indexFile,(e2,html)=>{if(e2){res.writeHead(404).end();return;}res.setHeader('Content-Type','text/html');res.end(html);});return;}res.writeHead(404).end();return;}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.end(body);});});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{return await run('http://127.0.0.1:'+server.address().port);}finally{await new Promise(resolve=>server.close(resolve));}
};
