import {parseJSON} from '../../packages/core/util.js';
import http from 'node:http';import path from 'node:path';import {randomBytes,timingSafeEqual} from 'node:crypto';import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {html,writeReports} from '../../packages/reporters/index.js';import {makeDemo} from '../../packages/cli/demo.js';import {scan} from '../../packages/cli/service.js';import type {Report} from '../../packages/core/types.js';
export async function startLauncher({port=4317,state=path.resolve('.review-state')}:{port?:number;state?:string}={}){
 const token=randomBytes(32).toString('hex');const reports:Report[]=[];let running=false;
 const server=http.createServer(async(req,res)=>{
  const origin=`http://127.0.0.1:${(server.address() as any)?.port??port}`;const incomingHost=req.headers.host;
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; img-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'");
  if(incomingHost!==new URL(origin).host){res.writeHead(403).end('invalid host');return;}
  if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html(reports,{token}));return;}
  const supplied=Buffer.from(String(req.headers['x-review-token']??''));const expected=Buffer.from(token);
  if(req.method!=='POST'||supplied.length!==expected.length||!timingSafeEqual(supplied,expected)||req.headers.origin&&req.headers.origin!==origin){res.writeHead(403,{'Content-Type':'application/json'}).end(JSON.stringify({error:'本机请求校验失败'}));return;}
  const respond=(status:number,data:unknown)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'}).end(JSON.stringify(data));};
  try{
   let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>65536)throw new Error('请求参数过大');}const body=parseJSON(raw||'{}');
   if(req.url==='/api/choose'){
    if(process.platform!=='darwin')throw new Error('本系统请在输入框填写本地目录');
    const {stdout}=await promisify(execFile)('osascript',['-e','POSIX path of (choose folder with prompt "选择微信项目或待审构建目录")'],{timeout:60000});respond(200,{path:stdout.trim()});return;
   }
   if(req.url==='/api/demo'){const demo=await makeDemo(path.join(state,'demo'));respond(200,{reports:demo});return;}
   if(req.url==='/api/scan'){
    if(running){respond(409,{error:'已有审查正在运行，请完成或取消后重试'});return;}
    if(typeof body.root!=='string'||!body.root.trim())throw new Error('请选择项目目录');
    const allowed=['root','artifact','profile','evidence','lock','baseline','stage','appid'];for(const key of Object.keys(body))if(!allowed.includes(key)||typeof body[key]!=='string')throw new Error('扫描参数格式无效');
    running=true;const controller=new AbortController();res.on('close',()=>{if(!res.writableEnded)controller.abort();});
    try{const r=await scan({...Object.fromEntries(Object.entries(body).filter(([,v])=>v)),root:path.resolve(body.root),state,signal:controller.signal});reports.push(r);await writeReports(r,path.join(state,'outputs',r.run_id));respond(200,{reports,baseline_path:path.join(state,'outputs',r.run_id,'report.json')});}finally{running=false;}return;
   }
   respond(404,{error:'接口不存在'});
  }catch(err){if(!res.destroyed)respond(400,{error:(err as Error).message});}
 });
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>resolve());});console.log(`微审本机启动器：http://127.0.0.1:${(server.address() as any).port}\n仅读取你选择的项目，不执行构建、上传或发布。`);return server;
}
