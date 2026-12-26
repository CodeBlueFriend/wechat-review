import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {handoff} from '../dist/packages/remediation/index.js';

export async function assertHandoffDownload(page, report, destination) {
  await page.getByRole('button', {name:'审查报告', exact:true}).click();
  const hero = await page.locator('.hero').innerText();
  assert.ok(hero.includes(report.gate));
  assert.equal(await page.locator('.hero strong').nth(0).innerText(), String(report.counts.blocked));
  assert.equal(await page.locator('.hero strong').nth(1).innerText(), String(report.counts.pending));
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', {name:'导出交接清单', exact:true}).click(),
  ]);
  await download.saveAs(destination);
  const text = await readFile(destination, 'utf8');
  assert.equal(text, handoff(report), '浏览器实际下载必须与 CLI/文件导出逐字一致');
  assert.ok(text.includes(report.decision.id));
  assert.ok(text.includes(report.gate));
  await page.getByRole('button', {name:'复查记录', exact:true}).click();
  for (const delta of report.delta) {
    const row = page.getByRole('row').filter({hasText:delta.item_id});
    const cells = await row.getByRole('cell').allTextContents();
    assert.deepEqual(cells, [delta.item_id, delta.status, delta.reason]);
    for (const value of cells) assert.ok(text.includes(value), '导出保留页面每项差异及原始依据');
  }
  return text;
}
