import {hash} from '../core/util.js';import type {Catalog,Category} from '../core/types.js';
export function textContent(html:string){return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<(?:br|\/p|\/li)\b[^>]*>/gi,'\n').replace(/<[^>]+>/g,'').replace(/&#(x[\da-f]+|\d+);/gi,(_,n)=>{const v=n[0].toLowerCase()==='x'?parseInt(n.slice(1),16):Number(n);return Number.isFinite(v)&&v<=0x10ffff?String.fromCodePoint(v):'';}).replace(/&(nbsp|amp|lt|gt|quot|apos);/g,(_,n)=>({nbsp:' ',amp:'&',lt:'<',gt:'>',quot:'"',apos:"'"}[n as string]??'')).replace(/[ \t]+/g,' ').trim();}
export interface ExtractedCategory extends Category {source_locator:string;qualification_text:string;scope_text:string;notes:string;materials:{logic_status:'pending';raw:string};extraction_status:'structural_candidate';}
// 确定性结构抽取。资质 AND/OR、开放条件和例外始终留待审定，不从关键词启用规则。
export function extractCatalog(html:string,sourceId:string,id:string):Catalog&{categories:ExtractedCategory[];extraction:{tables:number;rows:number;warnings:string[]}}{
 let subject='unknown',section='unknown',tableIndex=0;const nodes=new Map<string,ExtractedCategory>();const warnings:string[]=[];let sourceRows=0;
 const chunks=html.matchAll(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>|<table\b[^>]*>([\s\S]*?)<\/table>/gi);
 for(const chunk of chunks){
  if(chunk[1]){const heading=textContent(chunk[2]).replace(/^#\s*/,'');if(heading.includes('非个人主体')&&heading.includes('类目'))subject='non-personal';else if(heading.includes('个人主体')&&heading.includes('类目'))subject='personal';else if(heading.includes('境外主体')&&heading.includes('类目'))subject='overseas';else if(chunk[1].toLowerCase()==='h3')section=heading;continue;}
  tableIndex++;const table=chunk[3];if(!table.includes('二级分类')||!table.includes('三级分类'))continue;
  if(/<table\b/i.test(table)){warnings.push(`table ${tableIndex} 含嵌套表格，未自动处理`);continue;}
  const carry=new Map<number,{text:string;remaining:number}>();let rowIndex=0;
  for(const row of table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)){
   rowIndex++;const grid:(string|undefined)[]=[];for(const [col,span]of carry){grid[col]=span.text;span.remaining--;if(span.remaining===0)carry.delete(col);}
   let col=0;for(const cell of row[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)){
    while(grid[col]!==undefined)col++;const content=textContent(cell[2]);const attr=(name:string)=>{const match=cell[1].match(new RegExp('\\b'+name+'\\s*=\\s*["\']?(\\d+)','i'));return match?Number(match[1]):1;};
    const rowspan=attr('rowspan'),colspan=attr('colspan');if(rowspan>100||colspan>10||rowspan<1||colspan<1)throw new Error('表格跨度越界，需人工导入');
    for(let c=0;c<colspan;c++){grid[col+c]=content;if(rowspan>1)carry.set(col+c,{text:content,remaining:rowspan-1});}col+=colspan;
   }
   if(grid[0]==='二级分类')continue;if(grid.length!==5||!grid[0]||!grid[1]){warnings.push(`table ${tableIndex} row ${rowIndex} 列数或名称不完整`);continue;}sourceRows++;
   const fullpath=[section,grid[0],...(grid[1]!=='/'&&grid[1]!==grid[0]?[grid[1]]:[])];const key='internal-'+hash({kind:'miniprogram',subject,path:fullpath}).slice(0,20);const locator=`table ${tableIndex}, row ${rowIndex}`;
   if(nodes.has(key)){warnings.push(`${locator} 路径重复，保留原文并待核对：${fullpath.join('/')}`);continue;}
   const qualification=grid[2]??'';nodes.set(key,{id:key,path:fullpath,kind:'miniprogram',subjects:[subject],status:'unknown',mapping:'unmapped',rule_ids:[],source_id:sourceId,source_locator:locator,qualification_text:qualification,scope_text:grid[3]??'',notes:grid[4]??'',materials:{logic_status:'pending',raw:qualification},extraction_status:'structural_candidate'});
  }
 }
 if(!nodes.size)throw new Error('未取得可核对的类目表格，禁止用空目录替代旧快照');
 return {id,complete:false,source_id:sourceId,scope:'微信普通小程序公开网页结构抽取（非个人/个人/境外）；未审定材料组合与开放条件，不含完整小游戏目录，分母未知',categories:[...nodes.values()],extraction:{tables:tableIndex,rows:sourceRows,warnings}};
}
