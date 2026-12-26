import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm, symlink} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const temporary=await mkdtemp(path.join(os.tmpdir(),'wx-package-'));
const npm=process.platform==='win32'?'npm.cmd':'npm';
try {
 const pkg=JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
 const [packed]=JSON.parse(execFileSync(npm,['pack','--ignore-scripts','--json','--pack-destination',temporary],{cwd:root,encoding:'utf8'}));
 const files=new Set(packed.files.map(file=>file.path));
 for(const file of ['bin/wx-review.mjs','scripts/install-skill.mjs','skills/wechat-review/SKILL.md','schemas/contracts.json','policy/baseline.json','apps/launcher/workflow.js','apps/launcher/vendor/radix-colors.css','THIRD_PARTY_NOTICES.md','dist/packages/remediation/handoff.mjs'])assert.ok(files.has(file),`安装包缺少 ${file}`);
 assert.ok(![...files].some(file=>/^(?:test-results|demo-out|\.review-state|node_modules)\//.test(file)));
 execFileSync('tar',['-xzf',path.join(temporary,packed.filename),'-C',temporary]);
 const unpacked=path.join(temporary,'package');
 // 使用已有依赖，仅验证实际归档内容；不下载或执行被审项目代码。
 await symlink(path.join(root,'node_modules'),path.join(unpacked,'node_modules'),process.platform==='win32'?'junction':'dir');
 const version=execFileSync(process.execPath,['bin/wx-review.mjs','--version'],{cwd:unpacked,encoding:'utf8'}).trim();
 assert.equal(version,pkg.version);
 const skill=path.join(temporary,'installed-skill');
 execFileSync(npm,['run','install:skill','--',skill],{cwd:unpacked,encoding:'utf8'});
 assert.match(await readFile(path.join(skill,'SKILL.md'),'utf8'),/wechat-review/);
 const doctor=JSON.parse(execFileSync(process.execPath,['bin/wx-review.mjs','doctor','--state',path.join(temporary,'state')],{cwd:unpacked,encoding:'utf8'}));
 assert.equal(doctor.engine,pkg.version);
 execFileSync(process.execPath,['bin/wx-review.mjs','demo','--out',path.join(temporary,'demo')],{cwd:unpacked,encoding:'utf8'});
 const page=await readFile(path.join(temporary,'demo/report.html'),'utf8');
 assert.ok(page.includes('行动队列')&&page.includes('--jade-11'));
 assert.ok(page.includes('Copyright (c) 2021 Radix')&&page.includes('Permission is hereby granted'));
 assert.ok(!/<script[^>]+src=/.test(page));
 const finalReport=path.join(temporary,'demo/D-03/report.json');
 const text=execFileSync(process.execPath,['bin/wx-review.mjs','handoff','--report',finalReport],{cwd:unpacked,encoding:'utf8'});
 assert.equal(text,await readFile(path.join(temporary,'demo/D-03/fix-plan.md'),'utf8'));
 for(const value of ['补证已核验','## 已完成事项','## 有据排除','fixture-evidence-account.category_status-1','READY_FOR_SUBMISSION'])assert.ok(text.includes(value));
 console.log(`安装包验证通过：wechat-review ${version}，CLI、doctor、Skill 安装及归档内容均可用。`);
} finally {await rm(temporary,{recursive:true,force:true});}
