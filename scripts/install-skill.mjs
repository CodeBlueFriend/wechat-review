import {cp,mkdir,access} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');const target=process.argv[2]??path.join(process.env.CODEX_HOME??path.join(os.homedir(),'.codex'),'skills','wechat-review');
try{await access(target);throw new Error('目标已存在，请指定新的安装位置以保留现有 Skill：'+target);}catch(err){if(err.code!=='ENOENT')throw err;}
await mkdir(path.dirname(target),{recursive:true});await cp(path.join(root,'skills/wechat-review'),target,{recursive:true,errorOnExist:true});console.log('Skill 已复制到 '+target+'\n使用前设置 WX_REVIEW_HOME='+root+'，CLI 安装：npm link');
