import {createHash,randomUUID} from 'node:crypto';
import {mkdir,readFile,writeFile,rename,open,rm} from 'node:fs/promises';
import path from 'node:path';
export function canonical(v:unknown):string {if(v===undefined)return 'null'; if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';return '{'+Object.keys(v as object).sort().map(k=>JSON.stringify(k)+':'+canonical((v as any)[k])).join(',')+'}';}
export const hash=(v:unknown)=>createHash('sha256').update(typeof v==='string'||Buffer.isBuffer(v)?v:canonical(v)).digest('hex');
export const mask=(s?:string)=>s&&s.length>5?s.slice(0,3)+'••••'+s.slice(-3):'未提供';
export function parseJSON<T=any>(text:string):T {
 const source=text.replace(/^\uFEFF/,'');
 let value:T;
 try {value=JSON.parse(source);} catch {throw new Error('JSON 语法无效，请检查格式');}
 // JSON.parse 会覆盖重复键。先完成语法校验，再逐作用域检查解码后的键。
 const scopes:(Set<string>|null)[]=[];
 const tokens=/"(?:\\[\s\S]|[^"\\])*"|[{}\[\]]/g;
 for(const match of source.matchAll(tokens)) {
  const token=match[0];
  if(token==='{')scopes.push(new Set());
  else if(token==='[')scopes.push(null);
  else if(token==='}'||token===']')scopes.pop();
  else if(scopes.at(-1)&&/^\s*:/.test(source.slice(match.index+token.length))) {
   const key=JSON.parse(token) as string;const keys=scopes.at(-1)!;
   if(keys.has(key)) {
    const prefix=source.slice(0,match.index);const line=prefix.split('\n').length;
    const column=match.index-prefix.lastIndexOf('\n');
    throw new Error(`JSON 键重复：${JSON.stringify(key)}（第 ${line} 行，第 ${column} 列）`);
   }
   keys.add(key);
  }
 }
 return value;
}
export async function readJSON<T=any>(file:string):Promise<T>{try{return parseJSON<T>(await readFile(file,'utf8'));}catch(e){throw new Error(`无法读取 JSON ${path.basename(file)}：${(e as Error).message}`,{cause:e});}}
export async function readOptionalJSON<T>(file:string,fallback:T):Promise<T>{
 try{return await readJSON<T>(file);}catch(error){
  if((error as Error).cause&&(typeof (error as Error).cause==='object')&&((error as Error).cause as NodeJS.ErrnoException).code==='ENOENT')return fallback;
  throw error;
 }
}
export async function atomic(file:string,value:unknown){await mkdir(path.dirname(file),{recursive:true});const tmp=file+'.'+randomUUID()+'.tmp';try{await writeFile(tmp,typeof value==='string'?value:JSON.stringify(value,null,2));await rename(tmp,file);}finally{await rm(tmp,{force:true});}}
export async function locked<T>(file:string,fn:()=>Promise<T>):Promise<T>{await mkdir(path.dirname(file),{recursive:true});let fd;try{fd=await open(file,'wx');}catch{throw new Error('更新或签发正在进行；请稍后重试。若上次进程异常结束，请核对锁文件后删除。');}try{return await fn();}finally{await fd.close();await rm(file,{force:true});}}
export function safeRef(ref:string):string{return path.isAbsolute(ref)||ref.includes('..')?'本地脱敏证据引用':ref.replace(/(?:token|secret|password|private[_-]?key)\s*[:=]\s*\S+/gi,'[已脱敏]');}
export const escapeHTML=(s:unknown)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function dateValid(s:string){return /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(s)&&Number.isFinite(Date.parse(s));}
export function within(root:string,p:string){const rel=path.relative(root,p);return rel===''||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel));}
