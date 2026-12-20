import type {Expr,Facts,Tri,Gate,Item} from './types.js';
export function fact(facts:Facts,key:string):unknown {if(Object.hasOwn(facts,key))return facts[key];return key.split('.').reduce<any>((v,k)=>v&&Object.hasOwn(v,k)?v[k]:undefined,facts);}
const missing=(v:unknown)=>v===undefined||v===null||v==='unknown';
export function evaluate(expr:Expr,facts:Facts):Tri {
 if('all'in expr){const vs=expr.all.map(e=>evaluate(e,facts));return vs.includes(false)?false:vs.every(v=>v===true)?true:'unknown';}
 if('any'in expr){const vs=expr.any.map(e=>evaluate(e,facts));return vs.includes(true)?true:vs.every(v=>v===false)?false:'unknown';}
 if('not'in expr){const v=evaluate(expr.not,facts);return v==='unknown'?v:!v;}
 if('exists'in expr)return missing(fact(facts,expr.exists))?'unknown':true;
 if('eq'in expr){const v=fact(facts,expr.eq[0]);return missing(v)?'unknown':v===expr.eq[1];}
 if('in'in expr){const v=fact(facts,expr.in[0]);return missing(v)?'unknown':expr.in[1].includes(v);}
 throw new Error('不支持的规则表达式');
}
export function adjudicate(items:Pick<Item,'result'|'mandatory'>[],gaps:number,stage:string,partial=false):Gate {
 if(items.some(i=>i.mandatory&&i.result==='fail'))return 'BLOCKED';
 if(gaps||partial||items.some(i=>i.mandatory&&(i.result==='unknown'||i.result==='error')))return 'INCOMPLETE';
 return stage==='submit'?'READY_FOR_SUBMISSION':'READY_FOR_STAGE';
}
export const exitCode=(gate:Gate)=>({BLOCKED:2,INCOMPLETE:3,TOOL_ERROR:1,READY_WITH_NOTES:0,READY_FOR_SUBMISSION:0,READY_FOR_STAGE:0}[gate]);
