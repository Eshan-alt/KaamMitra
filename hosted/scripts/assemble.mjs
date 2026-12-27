import fs from 'node:fs'
import path from 'node:path'
const root=process.argv[2],assets={}
for(const file of fs.readdirSync(root,{recursive:true})){
 const type={html:'text/html; charset=utf-8',webp:'image/webp',js:'application/javascript',css:'text/css'}[path.extname(file).slice(1)]
 if(type)assets[file==='index.html'?'/':'/'+file]=[type,fs.readFileSync(path.join(root,file),type==='image/webp'?'base64':'utf8')]
}
fs.writeFileSync('worker/index.js',fs.readFileSync('worker/api.js','utf8')+'\nconst assets='+JSON.stringify(assets))
