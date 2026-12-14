import { collect, renderCards } from '../scripts/widgets-core.mjs';

const responseHeaders={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'no-referrer','access-control-allow-origin':'*'};
const xml=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const failure=message=>`<svg xmlns="http://www.w3.org/2000/svg" width="495" height="100" viewBox="0 0 495 100" role="img"><title>GitHub metrics unavailable</title><rect width="495" height="100" rx="10" fill="#0D1117"/><g fill="#C9D1D9" font-family="sans-serif"><text x="20" y="38">GitHub metrics unavailable</text><text x="20" y="68" font-size="12">${xml(message)}</text></g></svg>`;

export function createHandler({fetcher=fetch,now=()=>new Date(),cache=null}={}){
 let inFlight=null;
 return async function handle(request,env){
  const url=new URL(request.url),path=url.pathname;
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405,headers:{...responseHeaders,allow:'GET, HEAD'}});
  if(path==='/')return new Response(request.method==='HEAD'?null:dashboard,{headers:{...responseHeaders,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors 'none'"}});
  if(!['/streak.svg','/activity.svg','/stats.json'].includes(path))return new Response('Not found',{status:404,headers:responseHeaders});
  const svg=path.endsWith('.svg'),headers={...responseHeaders,'content-type':svg?'image/svg+xml; charset=utf-8':'application/json; charset=utf-8'};
  try{
   if(!env.GITHUB_TOKEN)throw Error('GitHub connection is not configured');
   const config=JSON.parse(env.PROFILE_CONFIG);
   const themed={...config,theme:{...config.theme}};
   for(const key of ['background','text','muted','accent'])if(url.searchParams.has(key)){
    const value=url.searchParams.get(key);if(!/^[a-f0-9]{6}$/i.test(value))return new Response('Invalid theme color',{status:400,headers:responseHeaders});themed.theme[key]=value;
   }
   const key=new Request(url.origin+'/internal/snapshot/five-months');
   const cached=cache?await cache.match(key):null;
   let snapshot;
   if(cached){snapshot=await cached.json();headers['x-widget-cache']='HIT';}
   else{
    if(!inFlight)inFlight=(async()=>{
     const query=async(query,variables)=>{
      const result=await fetcher('https://api.github.com/graphql',{method:'POST',headers:{authorization:`Bearer ${env.GITHUB_TOKEN}`,'content-type':'application/json','user-agent':'Y4NN777-profile-widgets'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(20000)});
      if(!result.ok)throw Error('GitHub temporarily unavailable');
      const data=await result.json();if(data.errors?.length||!data.data)throw Error('GitHub returned incomplete metrics');return data.data;
     };
     const result=await collect(query,config.login,now());
     if(cache)await cache.put(key,new Response(JSON.stringify(result),{headers:{'content-type':'application/json','cache-control':'public, max-age=30'}}));
     return result;
    })().finally(()=>{inFlight=null;});
    snapshot=await inFlight;headers['x-widget-cache']='MISS';
   }
   headers['x-widget-updated-at']=snapshot.updatedAt;
   const body=svg?renderCards(snapshot,themed)[path==='/streak.svg'?'streak':'activity']:JSON.stringify(snapshot,null,2)+'\n';
   return new Response(request.method==='HEAD'?null:body,{headers});
  }catch(error){
   // Do not expose upstream errors, authentication details or token values.
   const message=env.GITHUB_TOKEN?'Try again shortly; no replacement counts were invented.':'GitHub connection is not configured.';
   return new Response(request.method==='HEAD'?null:svg?failure(message):JSON.stringify({error:'Metrics unavailable',detail:message}),{status:503,headers});
  }
 };
}
const dashboard=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Y4NN | GitHub activity</title><style>body{margin:40px auto;padding:0 20px;max-width:1040px;font:16px/1.6 system-ui;background:#0d1117;color:#c9d1d9}h1{font-size:28px}a{color:#00bfff}button{padding:10px 20px;border:1px solid #8b949e;border-radius:6px;background:transparent;color:inherit;cursor:pointer}button:focus-visible{outline:2px solid #00bfff;outline-offset:4px}#cards{display:flex;flex-wrap:wrap;align-items:start;gap:18px;margin:24px 0}#cards svg{max-width:100%;height:auto}#status{color:#c9d1d9}</style><h1>GitHub activity</h1><p>Live GitHub data, requested on load and every 30 seconds. The service shares successful responses for up to 30 seconds. GitHub may take longer to count new contributions.</p><button id="refresh">Refresh now</button><p id="status" role="status" aria-live="polite">Loading current metrics...</p><div id="cards"></div><p><a href="/stats.json">Supporting source record</a> · <a href="https://github.com/Y4NN777/Y4NN777/blob/main/widgets/README.md">Counter definitions and customization</a> · <a href="https://github.com/Y4NN777">GitHub profile</a></p><script>const status=document.getElementById('status'),cards=document.getElementById('cards'),button=document.getElementById('refresh');let busy=false;async function refresh(){if(busy)return;busy=true;button.disabled=true;try{const results=await Promise.all(['/streak.svg','/activity.svg'].map(p=>fetch(p,{cache:'no-store'})));if(results.some(r=>!r.ok))throw Error('Metrics unavailable. Any cards below are from the previous successful refresh.');const dates=results.map(r=>r.headers.get('x-widget-updated-at'));if(dates[0]!==dates[1])throw Error('Refresh crossed a snapshot boundary. Retrying on the next refresh.');cards.innerHTML=(await Promise.all(results.map(r=>r.text()))).join('');status.textContent='Last successful collection: '+dates[0]+' · UTC';}catch(e){status.textContent=e.message;}finally{busy=false;button.disabled=false;}}button.addEventListener('click',refresh);refresh();setInterval(refresh,30000);</script></html>`;
const live=createHandler({cache:typeof caches!=='undefined'?caches.default:null});
export default {fetch:live};
