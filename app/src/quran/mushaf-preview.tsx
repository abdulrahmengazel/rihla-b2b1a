import {useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {MushafPageView} from './MushafPageView';
import {preparePreviewShell} from './mushaf-preview-shell';
import {MushafDownloads} from './MushafDownloads';
import {MushafIndex} from './MushafIndex';
import {useMushafAudio} from './useMushafAudio';
import {MushafAudioControls} from './MushafAudioControls';
import {VerseActions,BookmarkLibrary} from './MushafVerseActions';
import {readMushafBookmarks,writeMushafBookmarks} from './mushaf-bookmarks';
import {readMushafTheme,writeMushafTheme,themeOptions,type MushafTheme} from './mushaf-theme';
import {trackFor} from './mushaf-audio-data';
import {PAGE_COUNT,pageNumber} from './mushaf-repository';
const storageKey='rihla-mushaf-preview-page';
function savedPage(){try{const p=Number(localStorage.getItem(storageKey));return pageNumber(p)?p:1}catch{return 1}}
function normalizePage(value:string){return Number(value.trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0)))}
function Preview(){
 const [page,P]=useState(savedPage),[open,O]=useState(false),[input,I]=useState(String(page)),[error,E]=useState(''),[selected,V]=useState<string>();
 const freshOfficial=location.pathname.endsWith('/mushaf-official.html');
 const official=freshOfficial||new URLSearchParams(location.search).get('source')==='qf';
 const [tajweed,TJ]=useState(official);
 const [theme,H]=useState(()=>readMushafTheme(localStorage)),[themeNotice,TN]=useState('');
 function setTheme(next:MushafTheme){H(next);try{writeMushafTheme(localStorage,next);TN('')}catch{TN('تعذر حفظ المظهر على الجهاز')}}
 const start=useRef<{x:number;y:number}|null>(null);
 const [downloads,D]=useState(false),[shellReady,SR]=useState(false);
 useEffect(()=>{if(freshOfficial)return;let alive=true;void preparePreviewShell().then(ready=>{if(alive)SR(ready)},()=>{});return()=>{alive=false}},[freshOfficial]);
 const [modal,M]=useState<'verse'|'bookmarks'>(),[bookmarks,B]=useState(()=>readMushafBookmarks(localStorage));
 function toggle(key:string){if(!trackFor(key))return false;const next=bookmarks.includes(key)?bookmarks.filter(k=>k!==key):[...bookmarks,key];try{writeMushafBookmarks(localStorage,next);B(next);return true}catch{return false}}
 function chooseVerse(key:string){if(trackFor(key)){start.current=null;V(key);M('verse')}}
 function move(p:number){if(!pageNumber(p))return;P(p);I(String(p));V(undefined);M(undefined);E('');try{localStorage.setItem(storageKey,String(p))}catch{}}
 const audio=useMushafAudio(p=>{if(p!==page)move(p)});
 function go(p:number){if(!pageNumber(p))return;audio.stop();move(p)}
 return <main className="mushaf-preview" data-theme={theme} onKeyDown={e=>{if(['INPUT','SELECT','BUTTON','TEXTAREA','SUMMARY'].includes((e.target as HTMLElement).tagName)||open||modal)return;if(e.key==='ArrowRight')go(page+1);if(e.key==='ArrowLeft')go(page-1)}}>
 <header className="mushaf-preview-toolbar"><button aria-label="فتح التنقل" aria-expanded={open} onClick={()=>{I(String(page));O(true)}}>☰</button><strong>{official?'المصحف الرسمي · QF 02':'المصحف — معاينة'}</strong><span>{page} / {PAGE_COUNT}</span></header>
 <section className="mushaf-preview-reading" onTouchStart={e=>{const t=e.changedTouches[0];start.current={x:t.clientX,y:t.clientY}}} onTouchCancel={()=>start.current=null} onTouchEnd={e=>{const p=start.current;start.current=null;if(!p)return;const t=e.changedTouches[0],dx=t.clientX-p.x,dy=t.clientY-p.y;if(Math.abs(dx)>65&&Math.abs(dx)>Math.abs(dy)*1.5)go(page+(dx>0?1:-1))}}>
 <MushafPageView page={page} selected={selected} playing={audio.track?.key} onVerse={chooseVerse} bookmarks={bookmarks} tajweed={tajweed} official={official}/>
 </section>
 <footer className="mushaf-preview-toolbar"><button disabled={page===1} onClick={()=>go(page-1)}>السابق</button><span>{selected?'الآية '+selected:'صفحة '+page}</span><button disabled={page===PAGE_COUNT} onClick={()=>go(page+1)}>التالي</button></footer>
 <MushafAudioControls engine={audio} page={page} selected={selected}/>
 {open&&<div className="mushaf-preview-overlay" onClick={()=>O(false)}><aside className="mushaf-preview-drawer" aria-label="التنقل بين الصفحات" onKeyDown={e=>{if(e.key==='Escape')O(false)}} onClick={e=>e.stopPropagation()}><button onClick={()=>O(false)}>إغلاق</button><button type="button" onClick={()=>{O(false);M('bookmarks')}}>العلامات المرجعية ({bookmarks.length})</button>{freshOfficial?<p>المصدر الرسمي — معاينة مباشرة دون تخزين واجهة القارئ؛ التنزيل الرسمي قيد التطوير.</p>:<><button type="button" aria-expanded={downloads} onClick={()=>D(v=>!v)}>التنزيل دون إنترنت</button>{downloads&&<MushafDownloads page={page} shellReady={shellReady}/>}</>}<fieldset className="mushaf-theme-picker"><legend>مظهر المصحف</legend><div>{themeOptions.map(t=><button key={t.id} type="button" aria-pressed={theme===t.id} onClick={()=>setTheme(t.id)}>{t.label}</button>)}</div>{themeNotice&&<p role="status">{themeNotice}</p>}</fieldset><fieldset className="mushaf-theme-picker"><legend>التجويد الملون</legend><button type="button" aria-pressed={tajweed} onClick={()=>{TJ(v=>!v);O(false)}}>{tajweed?'إيقاف التجويد التجريبي':'تفعيل التجويد التجريبي'}</button><p>معاينة بحثية غير معتمدة، تتطلب الاتصال بالإنترنت. الخطوط من Quran Foundation.</p></fieldset><h2>الانتقال إلى صفحة</h2><form onSubmit={e=>{e.preventDefault();const p=normalizePage(input);if(!pageNumber(p)){E('أدخل رقماً من 1 إلى 604');return}go(p);O(false)}}><label>رقم الصفحة<input autoFocus inputMode="numeric" value={input} onChange={e=>I(e.target.value)}/></label><button type="submit">انتقال</button>{error&&<p role="alert">{error}</p>}</form><MushafIndex page={page} onSelect={entry=>{go(entry.page);O(false)}}/></aside></div>}
 {modal==='verse'&&selected&&<VerseActions key={selected} verse={selected} saved={bookmarks.includes(selected)} onToggle={()=>toggle(selected)} onClose={()=>M(undefined)} onListen={()=>{audio.changeRepeat('none');audio.playVerse(selected,page);M(undefined)}} onRepeat={()=>{audio.changeRepeat('verse');audio.playVerse(selected,page);M(undefined)}}/>}
 {modal==='bookmarks'&&<BookmarkLibrary keys={bookmarks} onClose={()=>M(undefined)} onRemove={toggle} onOpen={key=>{const item=trackFor(key);if(item){go(item.page);V(key)}}}/>}
 </main>
}
createRoot(document.getElementById('root')!).render(<Preview/>);
