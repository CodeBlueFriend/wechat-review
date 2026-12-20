import {Ajv2020} from 'ajv/dist/2020.js';import {readFileSync} from 'node:fs';import {fileURLToPath} from 'node:url';
const ajv=new Ajv2020({allErrors:true,strict:false});
// 同时支持源代码运行和编译后的 dist 目录。
const candidates=[new URL('../../schemas/contracts.json',import.meta.url),new URL('../../../schemas/contracts.json',import.meta.url)];let schema:any;for(const p of candidates){try{schema=JSON.parse(readFileSync(fileURLToPath(p),'utf8'));break;}catch{}}
if(!schema)throw new Error('缺少 schemas/contracts.json；请在完整安装包内运行');
const checks=new Map<string,any>();
export function validateInput(kind:string,value:unknown){let check=checks.get(kind);if(!check){check=ajv.compile({...schema,$id:'wx-review/contracts/1.3/'+kind,$ref:'#/$defs/'+kind});checks.set(kind,check);}if(!check(value))throw new Error(`输入 ${kind} 校验失败：`+ajv.errorsText(check.errors,{separator:'；'}));}
