import {readFile,writeFile,mkdir,copyFile,rm,stat} from 'node:fs/promises';
import {resolve,dirname,relative,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
const app=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const source=resolve(app,'dist'),target=resolve(app,'mushaf-site');
const sw='mushaf-preview-sw.js';
const worker=await readFile(resolve(source,sw),'utf8');
const match=worker.match(/^const ASSETS=(\[[^\n]+\]);$/m);
if(!match)throw new Error('Missing standalone reader asset manifest');
const assets=JSON.parse(match[1]);
if(!Array.isArray(assets)||!assets.includes('mushaf-preview.html')||!assets.some(x=>x.endsWith('.js')))throw new Error('Incomplete preview shell');
const names=[...new Set([...assets,sw])];
for(const name of names){
 if(typeof name!=='string'||isAbsolute(name)||name.split('/').some(p=>!p||p==='.'||p==='..')||name==='index.html'||name==='sw.js')throw new Error('Unexpected preview asset: '+name);
 const filename=resolve(source,name);
 if(relative(source,filename).startsWith('..')||!(await stat(filename)).isFile())throw new Error('Invalid preview asset: '+name);
}
await rm(target,{recursive:true,force:true});
for(const name of names){const path=resolve(target,name);await mkdir(dirname(path),{recursive:true});await copyFile(resolve(source,name),path)}
await copyFile(resolve(target,'mushaf-preview.html'),resolve(target,'mushaf-official.html'));
await writeFile(resolve(target,'index.html'),'<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="0;url=./mushaf-official.html"><title>رحلة — معاينة المصحف</title><p><a href="./mushaf-official.html">فتح قارئ المصحف التجريبي</a></p></html>');
await writeFile(resolve(target,'.nojekyll'),'');
console.log('Packaged isolated Mushaf preview: '+names.length+' reader assets');
