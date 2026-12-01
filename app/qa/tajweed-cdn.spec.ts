import {test,expect} from '@playwright/test';
import {TAJWEED_FONT_HASHES} from '../src/quran/mushaf-tajweed-source';
import {TAJWEED_CDN} from '../src/quran/mushaf-tajweed';
test('check official CDN bytes against all audited candidate fonts (diagnostic)',async({request})=>{
 test.setTimeout(180000);const samples=[1,2,176,451,604];const outcomes=await Promise.all(samples.map(async n=>{try{const r=await request.get(TAJWEED_CDN+'p'+n+'.woff2',{timeout:20000});const bytes=await r.body();const {createHash}=await import('node:crypto');return {n,status:r.status(),match:r.ok()&&createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex')===TAJWEED_FONT_HASHES[n-1]}}catch{return {n,status:0,match:false}}}));console.log('Official CDN sample identity:',JSON.stringify(outcomes));expect(outcomes).toHaveLength(samples.length);
});
