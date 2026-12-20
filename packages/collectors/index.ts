import {readdir,readFile,lstat,realpath} from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';
import {hash,within,parseJSON} from '../core/util.js';
import type {Collection} from '../core/types.js';
const ignore=new Set(['node_modules','.git','.review-state','review-out','demo-out','coverage','.next']);
export interface CollectOptions {artifact?:string;exclude?:string[];signal?:AbortSignal;}
export async function collect(root:string,options:CollectOptions={}):Promise<Collection>{
 const result:Collection={kind:'unknown',appids:[],build:null,manifest:[],locations:[],signals:[],diagnostics:[],coverage:{files:0,parsed:0,failed:0,skipped:0,adapters:[]}};
 root=await realpath(root);let bytes=0;
 async function walk(base:string,layer:'source'|'artifact'){
  const actual=await realpath(base);let count=0;
  async function visit(dir:string){
   for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
    options.signal?.throwIfAborted();const full=path.join(dir,e.name);const rel=path.relative(actual,full).split(path.sep).join('/');
    if(ignore.has(e.name)||options.exclude?.some(x=>within(path.resolve(x),full))){result.coverage.skipped++;continue;}
    if(e.isSymbolicLink()){result.coverage.skipped++;result.diagnostics.push({code:'SYMLINK_SKIPPED',path:rel,message:'符号链接未跟随；相关证据范围未覆盖'});continue;}
    if(e.isDirectory()){if(rel.split('/').length>30){result.coverage.skipped++;continue;}await visit(full);continue;}
    if(!e.isFile())continue;
    const stat=await lstat(full);if(++count>20000||stat.size>5_000_000||bytes+stat.size>100_000_000){result.coverage.skipped++;continue;}
    const data=await readFile(full);bytes+=data.length;result.coverage.files++;
    if(layer==='artifact')result.manifest.push({path:rel,sha256:hash(data),bytes:data.length});
    if(e.name==='app.json')result.kind='miniprogram';if(e.name==='game.json')result.kind='minigame';
    if(e.name==='project.config.json'){try{const c=parseJSON(data.toString());if(c.appid&&!result.appids.includes(c.appid))result.appids.push(c.appid);if(c.compileType==='game')result.kind='minigame';}catch(error){result.coverage.failed++;result.diagnostics.push({code:'CONFIG_PARSE',path:rel,message:'项目配置无法解析：'+(error as Error).message});}}
    if(/\.(?:[cm]?js|tsx?)$/.test(e.name)){
     const source=ts.createSourceFile(rel,data.toString(),ts.ScriptTarget.Latest,true,e.name.endsWith('tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
     const errors=(source as any).parseDiagnostics as any[];
     if(errors?.length){result.coverage.failed++;result.diagnostics.push({code:'AST_PARSE',path:rel,message:'JS/TS 部分语法无法解析；仅保留可读事实'});}else result.coverage.parsed++;
     function visitNode(n:ts.Node){
      if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)){
       const receiver=n.expression.expression.getText(source);const name=n.expression.name.text;
       if(['wx','uni','Taro','cloud'].includes(receiver)){
        const pos=source.getLineAndCharacterOfPosition(n.getStart(source));result.locations.push({path:rel,line:pos.line+1,column:pos.character+1,symbol:`${receiver}.${name}`,layer});result.signals.push(name);
       }
      }
      ts.forEachChild(n,visitNode);
     }visitNode(source);
     if(layer==='source'&&/cloudfunctions|server|backend/.test(rel))result.coverage.adapters.push('node-backend/1.3-partial');
    }else if(/\.(vue|wxml|json)$/.test(e.name))result.coverage.adapters.push(e.name.endsWith('vue')?'uni-app-template/partial':'wechat-config/1.3');
   }
  }await visit(actual);
 }
 await walk(root,'source');if(options.artifact){const artifact=await realpath(options.artifact);await walk(artifact,'artifact');result.build=hash(result.manifest);}
 result.coverage.adapters=[...new Set([result.kind==='minigame'?'wechat-game/1.3':'wechat-native/1.3',...result.coverage.adapters])];result.signals=[...new Set(result.signals)];return result;
}
