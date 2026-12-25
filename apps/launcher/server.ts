import {parseJSON} from '../../packages/core/util.js';
import {ENGINE_VERSION} from '../../packages/core/version.js';
import http from 'node:http';
import path from 'node:path';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {html, writeReports} from '../../packages/reporters/index.js';
import {makeDemo} from '../../packages/cli/demo.js';
import {scan} from '../../packages/cli/service.js';
import {history, maintenance, materialTemplate, openReport, prepare, saveWorkItem, workItems} from './workspace.js';
import type {Report} from '../../packages/core/types.js';

export async function startLauncher({port=4317,state=path.resolve('.review-state')}:{port?:number;state?:string}={}){
 const token=randomBytes(32).toString('hex');
 const restored=await history(state);
 const reports:Report[]=restored.reports;
 const reportPaths:Record<string,string>={...restored.report_paths};
 let running=false;
 let controller:AbortController|undefined;
 let progress={busy:false,stage:'idle',id:'',message:''};
 const fields=['root','artifact','profile','evidence','lock','baseline','stage','appid','description'];
 const parameters=(body:any):Record<string,string>=>{
  if(!body||Array.isArray(body)||typeof body!=='object')throw new Error('扫描参数格式无效');
  for(const key of Object.keys(body))if(!fields.includes(key)||typeof body[key]!=='string')throw new Error('扫描参数格式无效');
  return Object.fromEntries(Object.entries(body).filter(([,v])=>typeof v==='string'&&v.trim()).map(([k,v])=>[k,(v as string).trim()]));
 };
 const server=http.createServer(async(req,res)=>{
  const origin=`http://127.0.0.1:${(server.address() as any)?.port??port}`;
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'");
  if(req.headers.host!==new URL(origin).host){res.writeHead(403).end('invalid host');return;}
  if(req.method==='GET'&&req.url==='/'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html(reports,{token,version:ENGINE_VERSION}));return;
  }
  const supplied=Buffer.from(String(req.headers['x-review-token']??''));const expected=Buffer.from(token);
  if(req.method!=='POST'||supplied.length!==expected.length||!timingSafeEqual(supplied,expected)||req.headers.origin&&req.headers.origin!==origin){
   res.writeHead(403,{'Content-Type':'application/json'}).end(JSON.stringify({error:'本机请求校验失败'}));return;
  }
  const respond=(status:number,data:unknown)=>{if(!res.destroyed)res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data));};
  try {
   const chunks:Buffer[]=[];let bytes=0;
   for await(const chunk of req){const part=Buffer.from(chunk);bytes+=part.length;if(bytes>65536)throw new Error('请求参数过大');chunks.push(part);}
   const body=parseJSON(Buffer.concat(chunks).toString('utf8')||'{}');
   if(!body||typeof body!=='object'||Array.isArray(body))throw new Error('请求参数需要 JSON 对象');
   if(req.url==='/api/session'){
    let tasks:Awaited<ReturnType<typeof workItems>>=[];const warnings=[...restored.warnings];
    try {tasks=await workItems(state);}catch(error){warnings.push((error as Error).message);}
    respond(200,{reports,report_paths:reportPaths,tasks,warnings,progress,version:ENGINE_VERSION});return;
   }
   if(req.url==='/api/progress'){respond(200,progress);return;}
   if(req.url==='/api/cancel'){
    if(typeof body.id!=='string'||body.id!==progress.id){respond(409,{error:'检查已发生变化，请刷新进度后再操作'});return;}
    controller?.abort();respond(200,{cancel_requested:running});return;
   }
   if(req.url==='/api/choose'){
    if(!['directory','file'].includes(body.kind))throw new Error('选择类型无效');
    if(process.platform!=='darwin')throw new Error('本系统请在输入框填写本地路径');
    const script=body.kind==='file'?'POSIX path of (choose file with prompt "选择本地 JSON 材料或报告")':'POSIX path of (choose folder with prompt "选择微信项目或待审构建目录")';
    try {const {stdout}=await promisify(execFile)('osascript',['-e',script],{timeout:60000});respond(200,{path:stdout.trim()});}
    catch(error){if(/-128/.test((error as Error).message))respond(200,{cancelled:true});else throw error;}
    return;
   }
   if(req.url==='/api/template'){respond(200,await materialTemplate(body.kind));return;}
   if(req.url==='/api/prepare'){respond(200,await prepare(parameters(body)));return;}
   if(req.url==='/api/maintenance'){respond(200,await maintenance(state));return;}
   if(req.url==='/api/report/open'){
    if(typeof body.path!=='string')throw new Error('请选择报告 JSON');
    const report=await openReport(body.path);
    // 导入报告仅用于查看，不进入签发记录或真实任务状态。
    respond(200,{report,imported:true});return;
   }
   if(req.url==='/api/tasks/save'){
    const report=reports.find(r=>r.run_id===body.run_id&&!r.fixture);
    if(!report)throw new Error('请先打开本地真实审查记录');
    respond(200,{item:await saveWorkItem(state,report,body)});return;
   }
   if(req.url==='/api/demo'){respond(200,{reports:await makeDemo(path.join(state,'demo'))});return;}
   if(req.url==='/api/scan'){
    if(running){respond(409,{error:'已有审查正在运行，请完成或取消后重试'});return;}
    const input=parameters(body);const preparation=await prepare(input);
    if(preparation.errors.length){respond(400,{error:preparation.errors[0].message,fields:preparation.errors});return;}
    running=true;controller=new AbortController();const current=controller;
    progress={busy:true,stage:'prepare',id:randomBytes(12).toString('hex'),message:''};
    res.on('close',()=>{if(!res.writableEnded)current.abort();});
    try {
     const r=await scan({...input,root:input.root?path.resolve(input.root):undefined,state,signal:current.signal,onProgress:stage=>{progress={...progress,stage};}});
     current.signal.throwIfAborted();
     await writeReports(r,path.join(state,'outputs',r.run_id));
     if(!reports.some(existing=>existing.run_id===r.run_id))reports.push(r);
     const baseline_path=path.join(state,'outputs',r.run_id,'report.json');reportPaths[r.run_id]=baseline_path;
     progress={...progress,busy:false,stage:'complete'};
     respond(200,{reports,baseline_path,report_id:r.run_id});
    } catch(error){progress={...progress,busy:false,stage:current.signal.aborted?'cancelled':'error',message:current.signal.aborted?'检查已取消，已完成的历史记录仍保留。':(error as Error).message};throw error;}
    finally {running=false;controller=undefined;}
    return;
   }
   respond(404,{error:'接口不存在'});
  } catch(error){respond(400,{error:(error as Error).message});}
 });
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve());});
 console.log(`微审本机启动器：http://127.0.0.1:${(server.address() as any).port}\n仅读取你选择的项目，不执行构建、上传或发布。`);
 return server;
}
