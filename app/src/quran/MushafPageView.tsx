import {useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from 'react';
import {loadMushafPage,type MushafPage,type MushafLine} from './mushaf-repository';
import {loadColoredPage,type ColoredLine} from './mushaf-tajweed';
import {loadOfficialPage} from './mushaf-qf';
import {loadPageFonts} from './mushaf-fonts';
import {useVersePress} from './useVersePress';
import './mushaf.css';

function Line({line,onVerse,selected,playing,bookmarks}:{line:MushafLine|ColoredLine;onVerse?:(key:string)=>void;selected?:string;playing?:string;bookmarks?:readonly string[]}){
 const row=useRef<HTMLDivElement>(null),inner=useRef<HTMLDivElement>(null);
 const [scale,S]=useState(1);
 const press=useVersePress(onVerse);
 useLayoutEffect(()=>{
  const measure=()=>{if(row.current&&inner.current){const width=inner.current.offsetWidth;S(width?Math.min(1,row.current.clientWidth/width):1)}};
  measure();const observer=new ResizeObserver(measure);if(row.current)observer.observe(row.current);if(inner.current)observer.observe(inner.current);return()=>observer.disconnect();
 },[line]);
 return <div className="mushaf-line" ref={row} data-line={line.line}><div ref={inner} className="mushaf-line-inner" style={{transform:'scaleX('+scale+')'}}>
 {line.words.map((word,i)=><span key={i} className="mushaf-glyph" data-verse={word.verse_key} data-tajweed={'colored' in word&&word.colored===true?true:undefined} data-selected={!!selected&&selected===word.verse_key} data-playing={!!playing&&playing===word.verse_key} data-bookmarked={!!word.verse_key&&!!bookmarks?.includes(word.verse_key)} onPointerDown={e=>press.start(e,word.verse_key)} onPointerMove={press.move} onPointerUp={press.cancel} onPointerCancel={press.cancel} onPointerLeave={press.cancel} tabIndex={word.type==='end'&&onVerse?0:undefined} role={word.type==='end'&&onVerse?'button':undefined} onKeyDown={word.type==='end'&&word.verse_key&&onVerse?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();press.cancel();onVerse(word.verse_key!)}}:undefined} style={{fontFamily:word.font}} aria-label={word.type==='end'?'نهاية الآية '+word.verse_key:word.text} onContextMenu={word.verse_key&&onVerse?e=>{e.preventDefault();press.cancel();onVerse(word.verse_key!)}:undefined}>{word.char}</span>)}
 </div></div>
}
type LoadState={page:number;status:'loading'}|{page:number;status:'error'}|{page:number;status:'ready';data:MushafPage};
export function MushafPageView({page,onVerse,selected,playing,bookmarks,tajweed=false,official=false}:{page:number;tajweed?:boolean;official?:boolean;onVerse?:(key:string)=>void;selected?:string;playing?:string;bookmarks?:readonly string[]}){
 const [attempt,R]=useState(0),[state,S]=useState<LoadState>({page,status:'loading'});
 const [colorAttempt,CA]=useState(0),[color,C]=useState<{data:MushafPage;lines?:ColoredLine[];error?:string}>();
 const primary=state.status==='ready'&&state.page===page?state.data:undefined;
 useEffect(()=>{if(!tajweed||!primary){C(undefined);return}let active=true;const controller=new AbortController();let faces:FontFace[]=[];C({data:primary});const task=official?loadOfficialPage(primary,controller.signal):loadColoredPage(primary,controller.signal).then(r=>({lines:r.lines,faces:[r.face]}));void task.then(result=>{if(!active)return;faces=result.faces;for(const face of faces)document.fonts.add(face);C({data:primary,lines:result.lines})},error=>{if(active)C({data:primary,error:error instanceof Error?error.message:'Unknown error'})});return()=>{active=false;controller.abort();for(const face of faces)document.fonts.delete(face)}},[tajweed,primary,colorAttempt,official]);
 useEffect(()=>{let current=true;S({page,status:'loading'});(async()=>{try{const data=await loadMushafPage(page);await loadPageFonts(data);if(current)S({page,status:'ready',data})}catch{if(current)S({page,status:'error'})}})();return()=>{current=false}},[page,attempt]);
 if(state.page!==page||state.status==='loading')return <div className="mushaf-message" role="status">جارٍ تحميل صفحة المصحف والخطوط…</div>;
 if(state.status==='error')return <div className="mushaf-message" role="alert">تعذر عرض الصفحة بالخط الصحيح. <button type="button" onClick={()=>R(a=>a+1)}>إعادة المحاولة</button></div>;
 const data=state.data;
 const currentColor=tajweed&&color?.data===data?color:undefined;
 const lines=currentColor?.lines??data.lines;
 return <><article className="mushaf-sheet" dir="rtl" lang="ar" aria-label={'صفحة المصحف '+page} data-page={page} data-tajweed-mode={currentColor?.lines?'color':'plain'} data-quran-source={currentColor?.lines?(official?'quran-foundation':'legacy'):'plain'} style={{'--mushaf-lines':data.lines.length} as CSSProperties}>
 <header className="mushaf-sheet-meta">{data.surahs.map(s=>s.name_arabic).join(' · ')}</header>
 <div className="mushaf-lines">{lines.map(line=><Line key={line.line} line={line} onVerse={onVerse} selected={selected} playing={playing} bookmarks={bookmarks}/>)}</div>
 <footer className="mushaf-sheet-meta">{page.toLocaleString('ar-EG')}</footer>
 </article>{tajweed&&<p className="mushaf-tajweed-status" role="status">{currentColor?.lines?(official?'التجويد الملون — Quran Foundation (معاينة)':'التجويد الملون — معاينة غير معتمدة'):currentColor?.error?<>تعذر التحقق من الخط الملون؛ يظهر المصحف العادي. <small className="mushaf-tajweed-diagnostic" dir="ltr">p{page}: {currentColor.error}</small> <button type="button" onClick={()=>CA(a=>a+1)}>إعادة محاولة التلوين</button></>:'جارٍ التحقق من الخط الملون؛ يظهر المصحف العادي مؤقتاً.'}</p>}</>
}
