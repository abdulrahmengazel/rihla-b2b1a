import {type MushafPage,verseKey} from './mushaf-repository';
import {type ColoredGlyph,type ColoredLine,verified,gitBlobHash,TAJWEED_CDN} from './mushaf-tajweed';
import {QF_OFFICIAL_FONT_HASHES} from './mushaf-qf-font-hashes';
const fontBase='https://verses.quran.foundation/fonts/quran/';
const names='rihla-qf-surah-names',unicode='rihla-qf-uthmanic';
const isRecord=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const int=(x:unknown,a:number,b:number):x is number=>typeof x==='number'&&Number.isInteger(x)&&x>=a&&x<=b;
const allowed=(c:unknown):c is number=>int(c,0xe000,0xf8ff)||int(c,0xfb50,0xfdff)||int(c,0xfe70,0xfeff);
function invalid(reason:string):never{throw Error('Official Mushaf: '+reason)}
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function officialLines(primary:MushafPage,payload:unknown):ColoredLine[]{
 const n=primary.page,count=n<=2?8:15,family='rihla-qf-color-'+n;
 if(!isRecord(payload)||payload.source!=='quran-foundation'||payload.mushaf!==19||payload.page!==n||!Array.isArray(payload.words)||!payload.words.length)invalid('Invalid page');
 const groups=new Map<number,ColoredGlyph[]>(),ids=new Set<string>(),keys:string[]=[],ends:string[]=[];
 const positions=new Map<string,{pos:number;ended:boolean}>();
 let lastLine=0;
 for(const w of payload.words){
  if(!isRecord(w)||!verseKey(w.key)||!int(w.position,1,300)||!int(w.line,1,count)||w.line<lastLine||(w.kind!=='word'&&w.kind!=='end')||typeof w.text!=='string'||!w.text.trim()||!Array.isArray(w.codes))invalid('Invalid word');
  const id=w.key+':'+w.position,prior=positions.get(w.key);
  if(ids.has(id)||prior?.ended||(prior&&w.position!==prior.pos+1))invalid('Invalid word sequence');
  ids.add(id);lastLine=w.line;positions.set(w.key,{pos:w.position,ended:w.kind==='end'});
  if(!keys.includes(w.key))keys.push(w.key);
  const end=w.kind==='end';
  if(end){ends.push(w.key);if(w.codes.length)invalid('Invalid end marker')}
  else if(!w.codes.length||w.codes.length>32||!w.codes.every(allowed))invalid('Invalid code');
  const char=end?w.text:String.fromCodePoint(...w.codes as number[]);
  const g:ColoredGlyph={code:char.codePointAt(0)!,char,font:end?unicode:family,text:w.text,type:end?'end':'word',verse_key:w.key,position:w.position,sourceIds:[id],colored:!end};
  const line=groups.get(w.line)??[];line.push(g);groups.set(w.line,line);
 }
 const lexical=primary.lines.flatMap(l=>l.words).filter(w=>w.type==='word'||w.type==='end');
 if(!same(keys,[...new Set(lexical.map(w=>w.verse_key))])||!same(ends,lexical.filter(w=>w.type==='end').map(w=>w.verse_key)))invalid('Verse identity mismatch');
 const lines:ColoredLine[]=[];
 for(let line=1;line<=count;line++){
  const words=groups.get(line);if(words){lines.push({line,words});continue}
  let next=line+1;while(next<=count&&!groups.has(next))next++;
  const first=groups.get(next)?.[0];
  const last=groups.get(lastLine)?.at(-1);
  const chapter=first?Number(first.verse_key!.split(':')[0]):Number(last?.verse_key?.split(':')[0])+1;
  if(!int(chapter,1,114)||(first&&(first.verse_key!==chapter+':1'||first.position!==1)))invalid('Heading mismatch');
  const bismillah=!!first&&next===line+1&&chapter!==1&&chapter!==9;
  const char=bismillah?'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ':String(chapter).padStart(3,'0');
  lines.push({line,words:[{code:char.codePointAt(0)!,char,font:bismillah?unicode:names,text:bismillah?'بسم الله الرحمن الرحيم':'سورة '+chapter,type:bismillah?'bismillah':'surah_header',sura:chapter,sourceIds:[]}]});
 }
 return lines;
}
async function font(name:string,url:string,signal?:AbortSignal,hash?:string){
 const bytes=hash?await verified(url,hash,signal):await (async()=>{const r=await fetch(url,{signal,cache:'default'});if(!r.ok)invalid('Font unavailable');return r.arrayBuffer()})();
 const f=new FontFace(name,bytes);await f.load();if(f.status!=='loaded')invalid('Font decode');return f;
}
// Always bypass stale browser/CDN cache entries for the audited font revision.
// The same-origin fallback is restricted to the private preview, and both paths
// must match the exact audited bytes before a FontFace is constructed.
async function officialColorFont(n:number,signal?:AbortSignal){
 const expected=QF_OFFICIAL_FONT_HASHES[n-1],family='rihla-qf-color-'+n;
 if(!expected)invalid('Missing font revision');
 const url=TAJWEED_CDN+'p'+n+'.woff2?rihla_rev='+expected;
 let diagnostic='unavailable';
 for(const path of [url,'/api/mushaf-font/'+n+'?rev='+expected]){
  signal?.throwIfAborted();
  try{
   const timeout=AbortSignal.timeout(20000);
   const response=await fetch(path,{cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout});
   if(!response.ok){diagnostic='HTTP '+response.status;continue}
   const bytes=await response.arrayBuffer();
   const received=await gitBlobHash(bytes);
   if(received!==expected){diagnostic='revision '+received.slice(0,12)+' != '+expected.slice(0,12);continue}
   const face=new FontFace(family,bytes);await face.load();
   if(face.status!=='loaded')invalid('Font decode');
   signal?.throwIfAborted();return face;
  }catch(error){if(signal?.aborted)throw error;diagnostic=error instanceof Error?error.message:'Font unavailable'}
 }
 return invalid('Color font p'+n+' ('+diagnostic+'); expected '+expected.slice(0,12));
}
export async function loadOfficialPage(primary:MushafPage,signal?:AbortSignal):Promise<{lines:ColoredLine[];faces:FontFace[]}>{
 const n=primary.page;
 const response=await fetch('/api/mushaf/'+n,{cache:'no-store',credentials:'same-origin',signal});
 if(!response.ok)invalid('API HTTP '+response.status);
 if(response.redirected||!response.headers.get('content-type')?.includes('application/json'))invalid('API response not JSON; check preview login');
 const lines=officialLines(primary,await response.json());
 const faces=await Promise.all([
  officialColorFont(n,signal),
  font(unicode,fontBase+'hafs/uthmanic_hafs/UthmanicHafs1Ver18.woff2',signal),
  font(names,fontBase+'surah-names/v1/sura_names.woff2',signal)
 ]);
 signal?.throwIfAborted();return {lines,faces};
}
