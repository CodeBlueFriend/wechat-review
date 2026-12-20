import path from 'node:path';import {mkdir,writeFile} from 'node:fs/promises';import {fileURLToPath} from 'node:url';
import type {Report,Profile,Evidence,PolicyBundle} from '../core/types.js';import {readJSON,atomic} from '../core/util.js';import {review} from '../core/workflow.js';import {collect} from '../collectors/index.js';import {writeReports,html} from '../reporters/index.js';
export function resource(relative:string){const root=fileURLToPath(new URL('../../',import.meta.url));return path.resolve(root.endsWith('/dist/')?path.dirname(root):root,relative);}
export async function fixtureBundle(){return readJSON<PolicyBundle>(resource('evals/policy.fixture.json'));}
export function fixtureProfile(industry='commerce'):Profile {return {schema_version:'1.3',name:industry==='commerce'?'青禾生活商城':'示例'+industry,appid:'wxdemoreview000001',kind:industry==='game'?'minigame':'miniprogram',subject:'enterprise',stage:'submit',regions:['CN'],version:'1.4.0',facts:{'service.wechat':true,'service.mainland':true,'business.inventory_complete':true,'business.commerce':industry==='commerce','business.game':industry==='game','business.public_comments':industry==='social','business.religious_information':industry==='religion','commerce.manual_address':true}};}
export function fixtureEvidence(profile:Profile,build:string,values:Record<string,unknown>,complete=true):Evidence[]{return Object.entries(values).map(([key,value],i)=>({id:'fixture-evidence-'+key+'-'+i,key,value,strength:key.startsWith('account.')?'account_snapshot':key==='commerce.location_gate'||key==='social.governance'||key==='religion.donation'?'runtime_observed':'official_record',appid:profile.appid!,feature:key.startsWith('account.')?'general':key.split('.')[0],stage:'submit',collected_at:'2026-11-25',build,scope_complete:complete,reference:'fixture-records/'+key+'.json',verified_by:'fixture-verifier',fixture:true}));}
export async function makeDemo(out:string):Promise<Report[]>{
 const bundle=await fixtureBundle();const reports:Report[]=[];
 for(let i=0;i<3;i++){
  const sample=path.join(out,'fixtures',i===0?'before':'after');await mkdir(path.join(sample,'pages/checkout'),{recursive:true});
  await atomic(path.join(sample,'project.config.json'),{appid:'wxdemoreview000001',compileType:'miniprogram'});await atomic(path.join(sample,'app.json'),{pages:['pages/checkout/index']});
  await writeFile(path.join(sample,'pages/checkout/index.js'),i===0?'Page({submit(){wx.getLocation({success(){wx.request({url:"https://example.invalid/order"})}})}});':'Page({submit(){wx.request({url:"https://example.invalid/order"})},nearby(){wx.getLocation({})}});');
  const c=await collect(sample,{artifact:sample});const profile=fixtureProfile();profile.version=i===0?'1.4.0':'1.4.1';
  const evidence=fixtureEvidence(profile,c.build!,{'commerce.location_gate':i===0?'required':'optional','account.category_status':i===2?'approved':'unknown'},i===2);
  const r=await review({profile,evidence,bundle,collection:c,date:'2026-11-25',fixture:true,simulateInitialError:i===0,baseline:reports.at(-1)});reports.push(r);await writeReports(r,path.join(out,'D-0'+(i+1)));
 }
 await atomic(path.join(out,'report.html'),html(reports));await atomic(path.join(out,'history.json'),reports);await atomic(path.join(out,'report.json'),reports[0]);return reports;
}
export async function makeIndustryDemo(industry:string,out:string):Promise<Report[]>{
 if(!['game','social','religion','tool'].includes(industry))throw new Error('示例类型支持 game / social / religion / tool；商城三轮用不带 --sample 的 demo');
 const bundle=await fixtureBundle();const source=resource(industry==='game'?'evals/projects/game':'evals/projects/native');const collection=await collect(source,{artifact:source});const profile=fixtureProfile(industry);
 const good:Record<string,unknown>={...industry==='game'?{'game.publication':'valid_path','game.minor_controls':'verified'}:industry==='social'?{'social.governance':'verified'}:industry==='religion'?{'religion.license':'valid','religion.donation':'absent_verified'}:{},'account.category_status':'approved'};
 const bad={...good,...industry==='game'?{'game.publication':'officially_denied'}:industry==='social'?{'social.governance':'officially_noncompliant'}:industry==='religion'?{'religion.license':'officially_unlicensed'}:{'account.category_status':'denied'}};
 const unknown=industry==='tool'?{}:{'account.category_status':'approved'};const reports:Report[]=[];
 for(const [name,values]of Object.entries({positive:good,negative:bad,missing:unknown})){const r=await review({profile,bundle,collection,evidence:fixtureEvidence(profile,collection.build!,values),fixture:true,date:'2026-11-25'});reports.push(r);await writeReports(r,path.join(out,name));}await atomic(path.join(out,'report.html'),html(reports));await atomic(path.join(out,'history.json'),reports);return reports;
}
