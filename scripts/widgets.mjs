import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

import { collect, renderCards } from './widgets-core.mjs';
export { streaks, collect, renderCards } from './widgets-core.mjs';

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
