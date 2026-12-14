import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const DAY=86400000;
const iso=date=>date.toISOString().slice(0,10);
const integer=value=>{if(!Number.isSafeInteger(value)||value<0)throw Error('Missing or invalid GitHub counter');return value;};
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));

export function streaks(input,today){
 if(!input.length)throw Error('Contribution calendar unavailable');
 const days=[...input].sort((a,b)=>a.date.localeCompare(b.date));
 let previous=null,run={days:0,start:null,end:null},longest={...run};
 for(const day of days){
  const time=Date.parse(day.date+'T00:00:00Z');
  if(!Number.isFinite(time)||iso(new Date(time))!==day.date||day.date>today||(previous!==null&&time!==previous+DAY))throw Error('Incomplete or invalid contribution calendar');
  integer(day.contributionCount);
  run=day.contributionCount?{days:run.days+1,start:run.days?run.start:day.date,end:day.date}:{days:0,start:null,end:null};
  if(run.days>longest.days)longest={...run};
  previous=time;
 }
 if(days.at(-1).date!==today)throw Error('Calendar does not reach today');
 let end=days.length-1;if(days[end].contributionCount===0)end--;
 let start=end;while(start>=0&&days[start].contributionCount>0)start--;
 const current=end>start?{days:end-start,start:days[start+1].date,end:days[end].date}:{days:0,start:null,end:null};
 return {current,longest};
}

export async function collect(request,login,now=new Date()){
 const identity=await request(`query ProfileIdentity($login:String!){user(login:$login){login createdAt followers{totalCount}}}`,{login});
 const user=identity.user;if(!user)throw Error('GitHub user unavailable');
 const today=iso(now),created=user.createdAt.slice(0,10),year=now.getUTCFullYear(),activity={contributions:0,commits:0,pullRequests:0,reviews:0,issues:0};
 const calendar=[];
 for(let y=Number(created.slice(0,4));y<=year;y++){
  const from=`${y}-01-01`,to=y===year?today:`${y}-12-31`;
  const data=await request(`query ProfileContributions($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){totalCommitContributions totalPullRequestContributions totalPullRequestReviewContributions totalIssueContributions contributionCalendar{weeks{contributionDays{date contributionCount}}}}}}`,{login,from:from+'T00:00:00Z',to:to+'T23:59:59Z'});
  const c=data.user?.contributionsCollection;if(!c?.contributionCalendar?.weeks)throw Error('Contribution data unavailable');
  const selected=c.contributionCalendar.weeks.flatMap(w=>w.contributionDays).filter(d=>d.date>=from&&d.date<=to&&d.date>=created);
  const expected=Math.round((Date.parse(to)-Date.parse(from>created?from:created))/DAY)+1;
  if(selected.length!==expected)throw Error('Missing contribution calendar days');
  calendar.push(...selected);
  if(y===year){
   activity.contributions=selected.reduce((sum,d)=>sum+integer(d.contributionCount),0);
   activity.commits=integer(c.totalCommitContributions);activity.pullRequests=integer(c.totalPullRequestContributions);
   activity.reviews=integer(c.totalPullRequestReviewContributions);activity.issues=integer(c.totalIssueContributions);
  }
 }
 let after=null,stars=0;const cursors=new Set();
 do{
  const data=await request(`query ProfileRepositories($login:String!,$after:String){user(login:$login){repositories(first:100,after:$after,ownerAffiliations:OWNER,privacy:PUBLIC,isFork:false){nodes{stargazerCount} pageInfo{hasNextPage endCursor}}}}`,{login,after});
  const repos=data.user?.repositories;if(!repos?.nodes||!repos.pageInfo)throw Error('Repository data unavailable');
  stars+=repos.nodes.reduce((sum,r)=>sum+integer(r.stargazerCount),0);
  after=repos.pageInfo.hasNextPage?repos.pageInfo.endCursor:null;
  if(repos.pageInfo.hasNextPage&&(!after||cursors.has(after)))throw Error('Invalid repository pagination');
  if(after)cursors.add(after);
 }while(after);
 return {schemaVersion:1,login:user.login,updatedAt:now.toISOString(),timezone:'UTC',period:{from:`${year}-01-01`,to:today},history:{from:created,to:today},visibility:'Activity visible to the workflow token; private repository details are never exported.',activity,stars,followers:integer(user.followers.totalCount),totalContributions:calendar.reduce((sum,d)=>sum+integer(d.contributionCount),0),streak:streaks(calendar,today)};
}

export function renderCards(s,config){
 for(const key of ['background','text','muted','accent'])if(!/^[0-9a-f]{6}$/i.test(config.theme?.[key]))throw Error('Invalid theme color');
 const t=config.theme,updated=`Updated ${s.updatedAt.slice(0,10)} ${s.updatedAt.slice(11,16)} UTC`;
 const labels={contributions:'Contributions',commits:'Commits',pullRequests:'Pull requests',reviews:'Reviews',issues:'Issues',stars:'Stars received',followers:'Followers'};
 const metrics=config.metrics;
 if(!Array.isArray(metrics)||!metrics.length||metrics.length>7||new Set(metrics).size!==metrics.length||metrics.some(k=>!Object.hasOwn(labels,k)))throw Error('Invalid metrics');
 const text=(x,y,value,size=13,color=t.text,weight=400)=>`<text x="${x}" y="${y}" fill="#${color}" font-size="${size}" font-weight="${weight}">${escape(value)}</text>`;
 const card=(title,height,body,scope)=>`<svg xmlns="http://www.w3.org/2000/svg" width="495" height="${height}" viewBox="0 0 495 ${height}" role="img" aria-labelledby="title description"><title id="title">${escape(title)}</title><desc id="description">${escape(scope+'; '+updated)}</desc><rect width="495" height="${height}" rx="10" fill="#${t.background}"/><g font-family="Segoe UI,Ubuntu,sans-serif">${text(22,30,title,17,t.text,600)}${body}${text(22,height-32,scope,10,t.muted)}${text(22,height-14,updated,10,t.muted)}</g></svg>\n`;
 const range=r=>r.days?`${r.start} to ${r.end}`:'No active days';
 const sections=[['Contributions',s.totalContributions,`${s.history.from} to ${s.history.to}`],['Current streak',s.streak.current.days,range(s.streak.current)],['Longest streak',s.streak.longest.days,range(s.streak.longest)]];
 const body=sections.map(([label,value,detail],i)=>{
  const x=22+i*159;
  return text(x,64,label,12,t.muted)+text(x,103,value.toLocaleString('en-US'),30,t.accent,600)+text(x,124,detail,9,t.muted);
 }).join('');
 const rows=Math.ceil(metrics.length/2),height=100+rows*61;
 const activityBody=metrics.map((key,i)=>{
  const x=22+(i%2)*238,y=67+Math.floor(i/2)*61,value=key in s.activity?s.activity[key]:s[key];integer(value);
  return text(x,y,labels[key],12,t.muted)+text(x,y+27,value.toLocaleString('en-US'),25,t.accent,600);
 }).join('');
 return {streak:card(config.titles.streak,185,body,'GitHub-visible contributions; daily streaks in UTC'),activity:card(config.titles.activity,height,activityBody,`${s.period.from} to ${s.period.to}; stars/followers: current public totals`)};
}

async function main(){
 const config=JSON.parse(await readFile('widgets/config.json','utf8'));
 const token=process.env.GH_TOKEN||process.env.GITHUB_TOKEN;if(!token)throw Error('GH_TOKEN or GITHUB_TOKEN is required');
 const request=async(query,variables)=>{
  const response=await fetch('https://api.github.com/graphql',{method:'POST',headers:{authorization:`Bearer ${token}`,'content-type':'application/json','user-agent':'profile-widgets'},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error(`GitHub API HTTP ${response.status}`);
  const body=await response.json();if(body.errors?.length||!body.data)throw Error('GitHub GraphQL returned incomplete data');return body.data;
 };
 const snapshot=await collect(request,config.login),cards=renderCards(snapshot,config);
 const output=process.env.WIDGET_OUTPUT||'widget-output';await mkdir(output,{recursive:true});
 await writeFile(`${output}/stats.json`,JSON.stringify(snapshot,null,2)+'\n');
 await writeFile(`${output}/streak.svg`,cards.streak);await writeFile(`${output}/activity.svg`,cards.activity);
 console.log(`Generated both profile cards for ${snapshot.login} at ${snapshot.updatedAt}`);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{console.error(error.message);process.exitCode=1;});
