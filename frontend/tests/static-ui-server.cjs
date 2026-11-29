const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
module.exports=async function withStaticUI(run){
 const root=path.resolve(__dirname,'../public'),indexFile=path.join(root,'index.html'),adminIndexFile=path.join(root,'admin/index.html');
 const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2'};
 const server=http.createServer((req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const mapped=name==='/'?'/index.html':(name==='/admin'||name==='/admin/')?'/admin/index.html':name;
  const file=path.resolve(root,'.'+mapped);
  if(!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}
  fs.readFile(file,(error,body)=>{
   if(error){
    if(!path.extname(name)&&!name.startsWith('/api/')&&!name.startsWith('/health/')){
     const fallback=name==='/admin'||name.startsWith('/admin/')?adminIndexFile:indexFile;
     fs.readFile(fallback,(e2,html)=>{if(e2){res.writeHead(404).end();return;}res.setHeader('Content-Type','text/html');res.end(html);});
     return;
    }
    res.writeHead(404).end();
    return;
   }
   res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');
   res.end(body);
  });
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{return await run('http://127.0.0.1:'+server.address().port);}finally{await new Promise(resolve=>server.close(resolve));}
};
