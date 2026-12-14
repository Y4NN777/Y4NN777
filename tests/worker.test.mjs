import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../worker/worker.mjs';
const config={login:'alice',theme:{background:'0D1117',text:'C9D1D9',muted:'8B949E',accent:'00BFFF'},titles:{streak:'Streak',activity:'Activity'},metrics:['commits','stars']};
const env={GITHUB_TOKEN:'private-test-secret',PROFILE_CONFIG:JSON.stringify(config)};
const now=()=>new Date('2026-12-12T15:00:00Z');
const request=path=>new Request('https://widgets.example'+path);
function api(){let calls=0;return {get calls(){return calls;},fetcher:async(url,options)=>{
 calls++;assert.equal(options.headers.authorization,'Bearer private-test-secret');
 const {query}=JSON.parse(options.body);let data;
 if(query.includes('ProfileIdentity'))data={user:{login:'alice',createdAt:'2026-12-10T00:00:00Z',followers:{totalCount:2}}};
 else if(query.includes('ProfileRepositories'))data={user:{repositories:{nodes:[{stargazerCount:4}],pageInfo:{hasNextPage:false,endCursor:null}}}};
 else data={user:{contributionsCollection:{totalCommitContributions:3,totalPullRequestContributions:0,totalPullRequestReviewContributions:0,totalIssueContributions:0,contributionCalendar:{weeks:[{contributionDays:[{date:'2026-12-10',contributionCount:1},{date:'2026-12-11',contributionCount:1},{date:'2026-12-12',contributionCount:0}]}]}}}};
 return Response.json({data});
}};}
test('both dynamic cards share one in-flight GitHub collection and timestamp',async()=>{
 const a=api(),handle=createHandler({...a,now});
 const results=await Promise.all(['/streak.svg','/activity.svg'].map(p=>handle(request(p),env)));
 assert(results.every(r=>r.status===200));assert.equal(a.calls,3);
 assert.equal(results[0].headers.get('x-widget-updated-at'),results[1].headers.get('x-widget-updated-at'));
 for(const r of results){assert.equal(r.headers.get('cache-control'),'no-store');assert(!(await r.text()).includes('private-test-secret'));}
});
test('server cache is shared by the source record and differently styled cards',async()=>{
 const a=api(),entries=new Map(),cache={match:async k=>entries.get(k.url)?.clone(),put:async(k,v)=>{entries.set(k.url,v.clone());assert.equal(v.headers.get('cache-control'),'public, max-age=30');}};
 const handle=createHandler({...a,now,cache});
 assert.equal((await handle(request('/stats.json'),env)).status,200);
 const result=await handle(request('/streak.svg?accent=FF0000'),env);
 assert.equal(result.headers.get('x-widget-cache'),'HIT');assert((await result.text()).includes('#FF0000'));assert.equal(a.calls,3);
});
test('rate limits return unavailable without zero counters, cached-success claims or secret leakage',async()=>{
 const handle=createHandler({fetcher:async()=>new Response('private-test-secret',{status:429}),now});
 for(const path of ['/stats.json','/streak.svg']){
  const r=await handle(request(path),env),body=await r.text();
  assert.equal(r.status,503);assert.equal(r.headers.get('x-widget-updated-at'),null);assert(!body.includes('private-test-secret'));assert(!body.includes('"commits":0'));
 }
});
test('missing token blocks API access and reports the configuration limitation',async()=>{
 const handle=createHandler({fetcher:()=>{throw Error('must not call');}});
 const r=await handle(request('/stats.json'),{});assert.equal(r.status,503);assert((await r.text()).includes('not configured'));
});
test('unsupported routes, writes and unsafe colors are rejected',async()=>{
 const handle=createHandler({fetcher:()=>{throw Error('must not call');}});
 assert.equal((await handle(request('/elsewhere'),env)).status,404);
 assert.equal((await handle(new Request('https://widgets.example/stats.json',{method:'POST'}),env)).status,405);
 assert.equal((await handle(request('/streak.svg?accent=evil'),env)).status,400);
});
test('direct view offers periodic refresh and a manual refresh button',async()=>{
 const handle=createHandler();const r=await handle(request('/'),{});const body=await r.text();
 assert.equal(r.status,200);assert(body.includes('Refresh now'));assert(body.includes('setInterval(refresh,30000)'));assert(body.includes('no-store'));
 assert(r.headers.get('content-security-policy').includes("frame-ancestors 'none'"));
});

test('the public website can read daily counts without receiving credentials or repository records',async()=>{
 const a=api(),handle=createHandler({...a,now});const r=await handle(request('/stats.json'),env);
 assert.equal(r.headers.get('access-control-allow-origin'),'*');
 const data=await r.json();assert.equal(data.schemaVersion,2);assert.equal(data.calendar.total,2);
 assert.equal(data.calendar.days.length,3);assert.equal(JSON.stringify(data).includes('private-test-secret'),false);
});
