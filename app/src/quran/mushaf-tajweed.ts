import {TAJWEED_REVISION,acceptedTajweedHashes,TAJWEED_WORDS_HASH,TAJWEED_MAP_HASH} from './mushaf-tajweed-source';
import {type MushafPage,type MushafLine,type MushafWord} from './mushaf-repository';
const root='https://raw.githubusercontent.com/hussainsajib/qpc-v4-mushaf-bundle/'+TAJWEED_REVISION+'/data/';
export const TAJWEED_CDN='https://verses.quran.foundation/fonts/quran/hafs/v4/colrv1/woff2/';
const sajda=new Set(['7:206','13:15','16:50','17:109','19:58','22:18','22:77','25:60','27:26','32:15','38:24','41:38','53:62','84:21','96:19']);
const merged='37:130';
type Candidate={id:number;location:string;text:string;codes:number[];page:number};
export type ColoredGlyph=MushafWord&{sourceIds:string[];colored?:boolean};
export type ColoredLine={line:number;words:ColoredGlyph[]};
type Catalog=Map<number,Candidate[]>;
function fail(message:string):never{throw Error('Tajweed research: '+message)}
export async function gitBlobHash(bytes:ArrayBuffer){const head=new TextEncoder().encode('blob '+bytes.byteLength+'\0');const all=new Uint8Array(head.length+bytes.byteLength);all.set(head);all.set(new Uint8Array(bytes),head.length);return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',all)),x=>x.toString(16).padStart(2,'0')).join('')}
class FontIntegrityError extends Error{}
export async function verified(url:string,hash:string|readonly string[],signal?:AbortSignal){
 let last:unknown;
 for(let attempt=0;attempt<3;attempt++){
  signal?.throwIfAborted();
  try{
   const timeout=AbortSignal.timeout(30000);
   const r=await fetch(url,{cache:attempt===0?'default':'reload',signal:signal?AbortSignal.any([signal,timeout]):timeout});
   if(!r.ok){if(r.status<500&&r.status!==429&&r.status!==408)throw new FontIntegrityError('HTTP '+r.status);throw Error('HTTP '+r.status)}
   const bytes=await r.arrayBuffer();
   if(!(typeof hash==='string'?[hash]:hash).includes(await gitBlobHash(bytes)))throw new FontIntegrityError('Resource revision mismatch');
   return bytes;
  }catch(error){if(signal?.aborted||error instanceof FontIntegrityError)throw error;last=error;if(attempt<2)await new Promise(r=>setTimeout(r,350*(attempt+1)))}
 }
 throw last;
}
export function parseTajweedCatalog(words:string,mappings:string):Catalog{
 const map=new Map<number,{page:number;codes:number[]}>();
 const ms=mappings.trimEnd().split(/\r?\n/);if(ms.shift()!=='word_id,page_number,code')fail('Mapping header');
 for(const row of ms){const m=/^(\d+),(\d+),([0-9]+(?: [0-9]+)*)$/.exec(row);if(!m)fail('Invalid mapping row');const id=Number(m[1]),page=Number(m[2]),codes=m[3].split(' ').map(Number);if(map.has(id)||page<1||page>604||codes.some(c=>c<1||c>0x10ffff||(c>=0xd800&&c<=0xdfff)))fail('Invalid mapping');map.set(id,{page,codes})}
 const result:Catalog=new Map();const ws=words.trimEnd().split(/\r?\n/);if(ws.shift()!=='id,location,surah,ayah,word,text')fail('Word header');
 let prev=0;const seen=new Set<string>();
 for(const row of ws){const m=/^(\d+),(\d+:\d+:\d+),(\d+),(\d+),(\d+),(.*)$/.exec(row);if(!m)fail('Invalid word row');const id=Number(m[1]);const item=map.get(id);if(id!==prev+1||!item||seen.has(m[2])||m[2]!==m[3]+':'+m[4]+':'+m[5])fail('Invalid identity');prev=id;seen.add(m[2]);let text=m[6];if(text.startsWith('"')){if(!text.endsWith('"'))fail('Invalid quoted text');text=text.slice(1,-1).replace(/""/g,'"')}const entries=result.get(item.page)??[];entries.push({id,location:m[2],text,...item});result.set(item.page,entries)}
 if(prev!==83668||map.size!==prev||result.size!==604)fail('Incomplete catalog');return result;
}
let catalog:Promise<Catalog>|undefined;
function loadCatalog(){if(!catalog){const task=Promise.all([verified(root+'words.csv',TAJWEED_WORDS_HASH),verified(root+'qpc_mapping.csv',TAJWEED_MAP_HASH)]).then(([w,m])=>parseTajweedCatalog(new TextDecoder().decode(w),new TextDecoder().decode(m)));catalog=task;void task.catch(()=>{if(catalog===task)catalog=undefined})}return catalog}
const ident=(w:MushafWord)=>w.verse_key+':'+w.position;
const lexical=(w:MushafWord)=>w.type==='word'||w.type==='end';
const ascii=(s:string)=>s.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0));
export function reconcileColoredPage(page:MushafPage,rows:readonly Candidate[]):ColoredLine[]{
 let cursor=0;const family='rihla-tajweed-'+page.page;
 const result=page.lines.map(line=>{
  const output:ColoredGlyph[]=[];
  for(let i=0;i<line.words.length;i++){
   const word=line.words[i];if(!lexical(word)){output.push({...word,sourceIds:[]});continue}
   const row=rows[cursor++];if(!row||row.page!==page.page)fail('Missing page mapping');
   const key=word.verse_key!,loc=ident(word);let span=1;
   const next=line.words[i+1];
   if(sajda.has(key)&&word.type==='word'&&word.text!=='#1969'&&next?.verse_key===key&&next.text==='#1969'){
    span=2;if(row.location!==loc||!row.text.trimEnd().endsWith('۩'))fail('Sajda mismatch');
   }else if(key===merged&&word.position===3){
    span=2;if(word.text!=='إِلْ'||next?.verse_key!==key||next.text!=='يَاسِينَ'||row.location!==loc||row.text!=='إِلۡ يَاسِينَ')fail('Merged token mismatch');
   }else if(word.type==='end'){
    const offset=sajda.has(key)||key===merged?1:0;
    if(row.location!==key+':'+(word.position!-offset)||ascii(row.text.trim())!==key.split(':')[1])fail('End marker mismatch');
   }else if(row.location!==loc||word.text==='#1969')fail('Word identity mismatch');
   const originals=line.words.slice(i,i+span);if(originals.length!==span||originals.some(w=>!lexical(w)||w.verse_key!==key))fail('Line group mismatch');
   output.push({...word,font:family,char:String.fromCodePoint(...row.codes),text:originals.map(w=>w.text==='#1969'?'۩':w.text).join(' '),sourceIds:originals.map(ident),colored:true});i+=span-1;
  }
  const expected=line.words.filter(lexical).map(ident);if(JSON.stringify(output.flatMap(g=>g.sourceIds))!==JSON.stringify(expected))fail('Line identity mismatch');
  return {line:line.line,words:output};
 });
 if(cursor!==rows.length)fail('Unconsumed mappings');return result;
}
// Bounded in-memory cache only; do not persist third-party font bytes offline.
const recent=new Map<number,FontFace>();
export async function loadColoredPage(page:MushafPage,signal?:AbortSignal):Promise<{lines:ColoredLine[];face:FontFace}>{
 signal?.throwIfAborted();
 const rows=(await loadCatalog()).get(page.page);if(!rows)fail('Missing catalog page');
 signal?.throwIfAborted();
 const lines=reconcileColoredPage(page,rows);
 const existing=recent.get(page.page);if(existing){recent.delete(page.page);recent.set(page.page,existing);return {lines,face:existing}}
 // Only use the official documented CDN; refuse if its bytes differ from the font audited in research.
 const bytes=await verified(TAJWEED_CDN+'p'+page.page+'.woff2',acceptedTajweedHashes(page.page),signal);
 const face=new FontFace('rihla-tajweed-'+page.page,bytes);await face.load();if(face.status!=='loaded')fail('Font load failed');
 signal?.throwIfAborted();recent.set(page.page,face);if(recent.size>8)recent.delete(recent.keys().next().value!);
 return {lines,face};
}
