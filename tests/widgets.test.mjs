import test from 'node:test';
import assert from 'node:assert/strict';
import { streaks, collect, renderCards } from '../scripts/widgets.mjs';

const days=(values,start='2026-12-10')=>values.map((contributionCount,i)=>({date:new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10),contributionCount}));
test('an unfinished UTC day keeps yesterday’s current streak',()=>{
 const s=streaks(days([1,2,0]),'2026-12-12');
 assert.equal(s.current.days,2);assert.equal(s.longest.days,2);assert.equal(s.current.end,'2026-12-11');
});
test('a missed yesterday ends the current streak; longest remains measured',()=>{
 const s=streaks(days([1,2,0,0]),'2026-12-13');
 assert.equal(s.current.days,0);assert.equal(s.longest.days,2);
});
test('leap days and an active today count consecutively',()=>{
 assert.equal(streaks(days([1,1,1],'2024-02-28'),'2024-03-01').current.days,3);
});
test('missing, duplicate, future and invalid contribution days fail rather than show invented totals',()=>{
 for(const input of [[...days([1]),...days([1],'2026-12-12')],[...days([1]),...days([2])],days([1,2,3]),[{date:'2026-12-10',contributionCount:-1}]])
  assert.throws(()=>streaks(input,'2026-12-11'));
});
test('empty calendar cannot be called a measured zero',()=>assert.throws(()=>streaks([],'2026-12-12')));

function api({fail=false}={}){
 const calls=[];
 const request=async(query,variables)=>{
  calls.push(variables);
  if(fail)throw Error('rate limited');
  if(query.includes('ProfileIdentity'))return {user:{login:'alice',createdAt:'2026-12-10T12:00:00Z',followers:{totalCount:3}}};
  if(query.includes('ProfileRepositories'))return {user:{repositories:{nodes:[{stargazerCount:variables.after?5:2}],pageInfo:{hasNextPage:!variables.after,endCursor:variables.after?null:'next'}}}};
  return {user:{contributionsCollection:{totalCommitContributions:4,totalPullRequestContributions:2,totalPullRequestReviewContributions:1,totalIssueContributions:0,contributionCalendar:{weeks:[{contributionDays:days([2,1,0])}]}}}};
 };
 return {request,calls};
}
test('collection paginates stars and exports only aggregate fields',async()=>{
 const a=api(),s=await collect(a.request,'alice',new Date('2026-12-12T15:00:00Z'));
 assert.equal(s.stars,7);assert.equal(s.followers,3);assert.equal(s.activity.contributions,3);assert.equal(s.streak.current.days,2);
 assert.equal(a.calls.filter(x=>'after' in x).length,2);
 assert.equal(JSON.stringify(s).includes('stargazerCount'),false);
 assert.equal(s.period.from,'2026-01-01');
});
test('API failure rejects the whole refresh',async()=>{
 await assert.rejects(collect(api({fail:true}).request,'alice',new Date('2026-12-12T15:00:00Z')),/rate limited/);
});
test('SVG escapes configurable titles and rejects invalid themes and metrics',async()=>{
 const s=await collect(api().request,'alice',new Date('2026-12-12T15:00:00Z'));
 const c={theme:{background:'0D1117',text:'C9D1D9',muted:'8B949E',accent:'00BFFF'},titles:{streak:'<test>',activity:'Activity'},metrics:['commits','stars']};
 const svg=renderCards(s,c);
 assert(svg.streak.includes('&lt;test&gt;'));assert(svg.activity.includes('Updated 2026-12-12 15:00 UTC'));
 assert(svg.activity.includes('Commits'));assert(!svg.activity.includes('Reviews'));
 assert.throws(()=>renderCards(s,{...c,metrics:['fake']}));
 assert.throws(()=>renderCards(s,{...c,theme:{...c.theme,accent:'url(evil)'}}));
});

test('the original profile sections and decorative widgets remain in place',async()=>{
 const {readFile}=await import('node:fs/promises');const readme=await readFile('README.md','utf8');
 assert.deepEqual(readme.split('\n').filter(x=>x.startsWith('## ')),['## Main tools','## Stats','## Beyond Engineering','## Reach me at']);
 for(const source of ['media1.giphy.com','media.giphy.com','readme-typing-svg.herokuapp.com','user-badge.committers.top'])assert(readme.includes(source));
 for(const tool of ['Python','Go','TypeScript','C','Bash','Linux','Redis','PostgreSQL','Docker','Docker Swarm','Apache CloudStack','Ansible','GitOps','Makefile','GitHub Actions','GitLab CI','Travis CI'])assert(readme.includes(`>${tool}</a>`));
 assert.equal((readme.match(/img.shields.io/g)||[]).length,3);
});

test('recent calendar publishes only the trailing five calendar months and their exact daily total',async()=>{
 const start='2026-08-31',today='2026-12-12',all=days(Array.from({length:104},(_,i)=>i%7===0?2:0),start);
 const source=async(query)=>{
  if(query.includes('ProfileIdentity'))return {user:{login:'alice',createdAt:start+'T00:00:00Z',followers:{totalCount:0}}};
  if(query.includes('ProfileRepositories'))return {user:{repositories:{nodes:[],pageInfo:{hasNextPage:false,endCursor:null}}}};
  return {user:{contributionsCollection:{totalCommitContributions:0,totalPullRequestContributions:0,totalPullRequestReviewContributions:0,totalIssueContributions:0,contributionCalendar:{weeks:[{contributionDays:all}]}}}};
 };
 const s=await collect(source,'alice',new Date(today+'T12:00:00Z'));
 assert.deepEqual(s.calendar.period,{from:'2026-08-31',to:today});
 assert.equal(s.calendar.days[0].date,'2026-08-31');assert.equal(s.calendar.days.at(-1).date,today);
 assert.equal(s.calendar.total,s.calendar.days.reduce((sum,d)=>sum+d.count,0));
 assert(s.calendar.days.every(d=>Object.keys(d).sort().join(',')==='count,date'));
});
test('three-month windows clamp month-end dates rather than rolling into the next month',async()=>{
 const {recentCalendar}=await import('../scripts/widgets-core.mjs');
 const s=recentCalendar(days(Array(93).fill(1),'2026-02-28'),'2026-05-31',3);
 assert.equal(s.period.from,'2026-02-28');assert.equal(s.days.length,93);assert.equal(s.total,93);
});


test('the default calendar covers five full calendar months through today',async()=>{
 const {recentCalendar}=await import('../scripts/widgets-core.mjs');
 const s=recentCalendar(days(Array(200).fill(1),'2026-06-01'),'2026-12-17');
 assert.deepEqual(s.period,{from:'2026-07-17',to:'2026-12-17'});
 assert.equal(s.total,s.days.length);assert(s.days.length>150);
});
