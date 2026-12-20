// 在受信任构建之后调用；不内置任何上传/发布器。
import {spawnSync} from 'node:child_process';
const run=spawnSync(process.execPath,['bin/wx-review.mjs','gate',...process.argv.slice(2)],{stdio:'inherit'});
process.exit(run.status??1);
