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

test('asset branch bootstrap does not confuse a matching feature branch with the output branch',async()=>{
 const {mkdtemp,rm}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {join,resolve}=await import('node:path');const {execFileSync}=await import('node:child_process');
 const root=await mkdtemp(join(tmpdir(),'profile-widget-git-')),script=resolve('scripts/prepare-widget-branch.sh');
 const git=(cwd,...args)=>execFileSync('git',args,{cwd,stdio:'pipe'}).toString().trim();
 try{
  const remote=join(root,'remote.git'),source=join(root,'source'),output=join(root,'output');
  git(root,'init','--bare',remote);git(root,'init',source);git(source,'config','user.name','Y4NN777');git(source,'config','user.email','axel.studiesmail@gmail.com');
  git(source,'commit','--allow-empty','-m','test: initialize branch fixture');git(source,'remote','add','origin',remote);git(source,'push','origin','HEAD:refs/heads/feat/profile-widgets');
  execFileSync('bash',[script],{cwd:source,env:{...process.env,WIDGET_OUTPUT:output},stdio:'pipe'});
  assert.equal(git(output,'branch','--show-current'),'profile-widgets');
  git(output,'commit','--allow-empty','-m','test: initialize widget fixture');git(output,'push','origin','HEAD:refs/heads/profile-widgets');
  const expected=git(output,'rev-parse','HEAD');git(source,'worktree','remove',output);git(source,'branch','-D','profile-widgets');
  execFileSync('bash',[script],{cwd:source,env:{...process.env,WIDGET_OUTPUT:output},stdio:'pipe'});
  assert.equal(git(output,'rev-parse','HEAD'),expected);
 }finally{await rm(root,{recursive:true,force:true});}
});
