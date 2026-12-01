// Server-only Quran Foundation client. Never import into the Vite frontend.
const AUTH='https://oauth2.quran.foundation/oauth2/token';
const API='https://apis.quran.foundation/content/api/v4/';
const fields='code_v2,text_qpc_hafs,page_number,line_number';
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const keyPattern=/^(?:[1-9]|[1-9][0-9]|10[0-9]|11[0-4]):[1-9][0-9]{0,2}$/;
const validCode=n=>integer(n,0xe000,0xf8ff)||integer(n,0xfb50,0xfdff)||integer(n,0xfe70,0xfeff);
export function decodeCodes(value){
 if(typeof value!=='string')throw Error('Invalid glyph string');
 const decoded=value.replace(/&#(x[0-9a-f]+|[0-9]+);/gi,(_,s)=>String.fromCodePoint(s[0].toLowerCase()==='x'?parseInt(s.slice(1),16):Number(s)));
 const codes=Array.from(decoded.replace(/\s/gu,''),x=>x.codePointAt(0));
 if(!codes.length||codes.length>32||codes.some(c=>!validCode(c)))throw Error('Invalid glyph code');
 return codes;
}
export function createQfClient({clientId,clientSecret,scope='content.quran.read',fetcher=fetch}){
 if(!clientId||!clientSecret)throw Error('QF configuration missing');
 let token='',expiry=0,pending;
 async function request(url,options={}){
  const r=await fetcher(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok){const e=Error('QF HTTP '+r.status);e.status=r.status;throw e}
  return r.json();
 }
 async function auth(){
  if(token&&Date.now()<expiry)return token;
  if(!pending)pending=(async()=>{
   const t=await request(AUTH,{method:'POST',headers:{Authorization:'Basic '+Buffer.from(clientId+':'+clientSecret).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',scope})});
   if(typeof t.access_token!=='string'||!t.access_token||!Number.isFinite(t.expires_in)||t.expires_in<=0)throw Error('Invalid token response');
   token=t.access_token;expiry=Date.now()+Math.max(1,t.expires_in-60)*1000;return token;
  })().finally(()=>{pending=undefined});
  return pending;
 }
 async function get(path,params){
  const url=API+path+'?'+new URLSearchParams(params);
  for(let attempt=0;attempt<2;attempt++){
   const access=await auth();
   try{return await request(url,{headers:{'x-auth-token':access,'x-client-id':clientId,Accept:'application/json'}})}
   catch(e){if(e.status!==401||attempt)throw e;if(token===access){token='';expiry=0}}
  }
  throw Error('QF authentication failed');
 }
 return {async page(n){
  if(!integer(n,1,604))throw Error('Invalid page');
  const words=[],seen=new Set(),verses=new Set();let lastLine=0;
  for(let p=1;p<=100;p++){
   const data=await get('verses/by_page/'+n,{mushaf:'19',words:'true',word_fields:fields,per_page:'50',page:String(p)});
   if(!Array.isArray(data.verses)||!data.pagination||data.pagination.current_page!==p)throw Error('Invalid pagination');
   for(const verse of data.verses){
    const key=verse.verse_key;if(!keyPattern.test(key)||verses.has(key)||!Array.isArray(verse.words))throw Error('Invalid verse');
    verses.add(key);
    for(const w of verse.words){
     if(!integer(w.page_number,1,604))throw Error('Invalid word page');
     if(w.page_number!==n)continue;
     const kind=w.char_type_name,position=w.position,line=w.line_number,id=key+':'+position;
     if(!['word','end'].includes(kind)||!integer(position,1,300)||!integer(line,1,n<=2?8:15)||line<lastLine||seen.has(id)||typeof w.text_qpc_hafs!=='string'||!w.text_qpc_hafs.trim())throw Error('Invalid word');
     lastLine=line;seen.add(id);
     words.push({key,position,line,kind,text:w.text_qpc_hafs,codes:kind==='word'?decodeCodes(w.code_v2):[]});
    }
   }
   const next=data.pagination.next_page;
   if(next===null){if(data.pagination.total_pages!==p||!words.length)throw Error('Incomplete page');return {source:'quran-foundation',mushaf:19,page:n,words}}
   if(next!==p+1)throw Error('Invalid next page');
  }
  throw Error('Pagination limit');
 }};
}
