#!/usr/bin/env node
import {ENGINE_VERSION} from '../core/version.js';
import path from 'node:path';import {fileURLToPath} from 'node:url';
import {readFile} from 'node:fs/promises';
import {extractCatalog} from '../policy/catalog.js';
import {readJSON,readOptionalJSON,atomic,hash} from '../core/util.js';import {collect} from '../collectors/index.js';import {coverage,loadBundle} from '../policy/index.js';
import {propose,activate,refreshLock,loadLock,rollback,doctor} from '../updater/index.js';import {handoff} from '../remediation/index.js';import {retryPlan} from '../core/workflow.js';import {writeReports} from '../reporters/index.js';
import {makeDemo,makeIndustryDemo,resource} from './demo.js';import {scan,readEvidence} from './service.js';
import {dispute} from '../core/history.js';
import {html} from '../reporters/index.js';
const help=`微审 wx-review ${ENGINE_VERSION} · 微信小程序 / 小游戏本地只读合规审查

  inspect <project> [--artifact <dir>]
  scan [project] [--artifact <dir>] [--profile <json>] [--evidence <json|dir>] [--out <dir>]
  gate <project> --stage submit --artifact <dir> --profile <json> --lock <json> --out <dir>
  recheck <project> --baseline <report.json> [scan 参数]
  scan --stage idea --description <业务想法> --out <dir>
  demo --out <dir>                    生成三轮虚构商城报告
  handoff --report <json> [--issue <id> | --role 开发|测试|运营|产品]
  show --report <历史或当前 json> --out <html>
  dispute --report <json> --issue <id> --reason <理由> [--evidence <json>]
  launcher [--port 4317]             本机启动器
  catalog import --input <官方 html> --out <catalog.json>
  coverage [--catalog <catalog.json> | --lock <json>]
  doctor [--state <dir>]
  rules validate [--bundle <json>]
  rules propose-update --online [--scope daily|weekly|catalog] [--config <json>]
  rules activate --candidate <json>
  rules refresh-lock [--bundle <json>] --out <json>
  rules rollback --digest <sha256>
  plan retry --report <json> --bundle <json> --out <dir>

退出码：就绪 0 / 工具错误 1 / 已确认阻断 2 / 必需项未完成 3。
默认规则基线尚未完成正式核验；无现行官方材料时保持 INCOMPLETE。`;
export async function main(args:string[]){
 const positional:string[]=[];const flags:Record<string,string|boolean>={};const bools=new Set(['online','full','help','version']);const allowed=new Set(['artifact','profile','evidence','out','stage','lock','baseline','appid','date','state','rejection','report','issue','role','catalog','bundle','candidate','scope','config','digest','port','reason','sample','input','description','online','full','help','version']);
 for(let i=0;i<args.length;i++){if(args[i].startsWith('--')){const key=args[i].slice(2);if(!allowed.has(key))throw new Error('未知参数 --'+key);if(bools.has(key))flags[key]=true;else{if(!args[i+1]||args[i+1].startsWith('--'))throw new Error('--'+key+' 缺少值');flags[key]=args[++i];}}else positional.push(args[i]);}
 const f=(k:string)=>typeof flags[k]==='string'?flags[k] as string:undefined;const need=(k:string)=>{const v=f(k);if(!v)throw new Error('缺少 --'+k);return v;};
 const [command,sub]=positional;const state=path.resolve(f('state')??'.review-state');
 if(flags.version){console.log(ENGINE_VERSION);return 0;}
 if(!command||flags.help){console.log(help);return 0;}
 if(command==='inspect'){const c=await collect(path.resolve(sub??'.'),{artifact:f('artifact')});console.log(JSON.stringify(c,null,2));return 0;}
 if(['scan','gate','recheck'].includes(command)){if(command==='recheck')need('baseline');const r=await scan({root:sub?path.resolve(sub):undefined,artifact:f('artifact'),profile:f('profile'),evidence:f('evidence'),lock:f('lock'),baseline:f('baseline'),stage:f('stage'),appid:f('appid'),date:f('date'),out:f('out')??'review-out',partial:command==='recheck',state,rejection:f('rejection'),description:f('description')});console.log(`${r.gate} · 国内 ${r.domestic.gate} · 微信 ${r.wechat.gate}\n${r.first_action}\n${path.resolve(f('out')??'review-out','report.html')}`);return r.exit_code;}
 if(command==='demo'){const rs=f('sample')?await makeIndustryDemo(f('sample')!,f('out')??'demo-out'):await makeDemo(f('out')??'demo-out');console.log('虚构示例结果：'+rs.map(r=>r.gate).join(' → ')+'\n'+path.resolve(f('out')??'demo-out','report.html'));return 0;}
 if(command==='handoff'){process.stdout.write(handoff(await readJSON(need('report')),{issue:f('issue'),role:f('role')}));return 0;}
 if(command==='show'){await atomic(f('out')??'history-report.html',html([await readJSON(need('report'))]));return 0;}
 if(command==='dispute'){const record=dispute(await readJSON(need('report')),need('issue'),await readEvidence(f('evidence')),need('reason'));await atomic(f('out')??'dispute.json',record);console.log(record.next);return 0;}
 if(command==='launcher'){const {startLauncher}=await import('../../apps/launcher/server.js');await startLauncher({port:Number(f('port')??4317),state});return 0;}
 let bundle=await loadBundle(f('bundle')??resource('policy/baseline.json'));
 if(command==='catalog'&&sub==='import'){const result=extractCatalog(await readFile(need('input'),'utf8'),'W02','W02-import-'+new Date().toISOString().slice(0,10));await atomic(need('out'),result);console.log(`已提取 ${result.categories.length} 个结构候选；已审定 0；完整分母未知。`);return 0;}
 if(command==='coverage'){if(f('lock'))bundle=await loadLock(f('lock')!);else if(f('catalog')){const c=await readJSON(f('catalog')!);bundle={...bundle,catalog:c.catalog??c};}console.log(JSON.stringify(coverage(bundle),null,2));return 0;}
 if(command==='doctor'){console.log(JSON.stringify(await doctor(state,bundle),null,2));return 0;}
 if(command==='plan'&&sub==='retry'){const r=retryPlan(await readJSON(need('report')),bundle);await writeReports(r,need('out'));return 0;}
 if(command==='rules'){
  if(sub==='validate'){console.log('规则契约有效；不代表来源已完成核验或微信审核通过。');return 0;}
  if(sub==='propose-update'){if(!flags.online)throw new Error('联网更新需显式 --online；普通审查不会联网');const records=await propose(await readJSON(f('config')??resource('templates/update-config.json')),state,f('scope')??'daily');console.log(JSON.stringify(records,null,2));return records.some(r=>r.status==='failed')?1:0;}
  if(sub==='activate'){console.log(JSON.stringify(await activate(need('candidate'),state),null,2));return 0;}
  if(sub==='refresh-lock'){let sourceRoot=path.dirname(f('bundle')??resource('policy/baseline.json'));if(!f('bundle')){const active=await readOptionalJSON<any>(path.join(state,'active.json'),undefined);if(active!==undefined){if(!active||typeof active!=='object'||Array.isArray(active))throw new Error('当前规则指针格式无效');if(!/^releases\/[a-f0-9]{64}\/bundle\.json$/.test(active.bundle))throw new Error('当前规则指针路径无效');bundle=await loadBundle(path.join(state,active.bundle));if(hash(bundle)!==active.digest)throw new Error('当前规则包摘要与发布指针不一致');sourceRoot=path.dirname(path.join(state,active.bundle));}}console.log(await refreshLock(bundle,need('out'),sourceRoot));return 0;}
  if(sub==='rollback'){console.log(await rollback(state,need('digest')));return 0;}
 }
 throw new Error('未知命令；运行 wx-review --help 查看用法');
}
if(process.argv[1]&&(path.resolve(process.argv[1])===fileURLToPath(import.meta.url)||process.argv[1].endsWith('wx-review.mjs'))){main(process.argv.slice(2)).then(code=>{process.exitCode=code;}).catch(err=>{console.error('TOOL_ERROR：'+err.message);process.exitCode=1;});}
