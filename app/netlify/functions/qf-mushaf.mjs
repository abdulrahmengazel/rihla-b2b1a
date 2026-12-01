import {createQfClient} from '../../server/qf-content.mjs';
let client;
export default async function handler(request,context){
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const respond=(body,status)=>Response.json(body,{status,headers:status===200?{...headers,'X-Rihla-Source':'quran-foundation'}:headers});
 if(request.method!=='GET')return respond({error:'Method not allowed'},405);
 // This development endpoint is deliberately restricted to the authenticated preview team.
 if(!context.user?.id)return respond({error:'Preview login required'},403);
 const n=Number(context.params.page);
 if(!Number.isInteger(n)||n<1||n>604||String(n)!==context.params.page)return respond({error:'Invalid page'},400);
 try{
  client??=createQfClient({clientId:Netlify.env.get('QF_CLIENT_ID'),clientSecret:Netlify.env.get('QF_CLIENT_SECRET'),scope:Netlify.env.get('QF_SCOPE')||'content.quran.read'});
  return respond(await client.page(n),200);
 }catch(error){console.warn('Official Mushaf request failed',error.status??'validation/configuration');return respond({error:'Official page unavailable'},502)}
}
export const config={path:'/api/mushaf/:page',method:'GET',rateLimit:{action:'rate_limit',aggregateBy:'ip',windowSize:60,windowLimit:120}};
