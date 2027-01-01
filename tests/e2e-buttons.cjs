// E2E：Playwright 點按鈕＋驗確認框欄位、結果框內容與上一步去向（0013 管控）
// playwright 為 devDependency；本機未安裝時 fallback 既有 repeat 安裝路徑（僅本機驗證用）。
let chromium;
try { ({ chromium } = require('playwright')); }
catch (e) { ({ chromium } = require('/home/hatch/workspace/repeat/stage122906/node_modules/playwright')); }
const { spawn } = require('child_process');
const fs = require('fs');
(async () => {
  fs.rmSync('/tmp/samurai-e2e-saves', { recursive: true, force: true });
  const srv = spawn('node', ['index.js'], { cwd: __dirname + '/..', env: { ...process.env, PORT: '5198', SAVE_DIR: '/tmp/samurai-e2e-saves' } });
  let browser;
  const fail = async (msg) => { console.error('E2E FAIL:', msg); try { await browser.close(); } catch (e) {} srv.kill(); process.exit(1); };
  try {
    await new Promise(r => setTimeout(r, 2000));
    browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://localhost:5198/');
    await page.waitForTimeout(800);
    const inGame = await page.evaluate(() => !document.getElementById('gameScreen').hidden);
    if (!inGame) {
      await page.click('[data-menu="new_game"]'); await page.waitForTimeout(500);
      const factionBtns = await page.$$('#dialogButtons button');
      if (factionBtns.length) await factionBtns[0].click();
      await page.waitForTimeout(1000);
    }
    await page.evaluate(() => { goToPage('page-intrigue'); return openModulePanel('intrigue'); });
    await page.waitForTimeout(800);
    const form = await page.$('#page-intrigue form[data-action="sow"]');
    if (!form) return fail('謀略離間表單不存在');
    await page.evaluate(() => { document.querySelector('#page-intrigue form[data-action="sow"] .form-body').hidden = false; });
    await page.click('#page-intrigue form[data-action="sow"] button[type="submit"]');
    await page.waitForTimeout(500);
    let dialog = await page.evaluate(() => document.getElementById('dialogBody').textContent);
    for (const k of ['對象', '負責人', '成本', '預期效果', '反對者'])
      if (!dialog.includes(k)) return fail('確認框缺欄位：' + k + ' / ' + dialog);
    await page.click('#wizYes');
    await page.waitForTimeout(800);
    dialog = await page.evaluate(() => document.getElementById('dialogBody').textContent);
    for (const k of ['實際變化', '負責人回報品質'])
      if (!dialog.includes(k)) return fail('結果框缺欄位：' + k + ' / ' + dialog);
    if (/NaN|undefined|unit_\d|pw_\d/.test(dialog)) return fail('結果框露英文 id/NaN：' + dialog);
    await page.evaluate(() => { document.getElementById('overlay').hidden = true; });
    await page.click('#page-intrigue .wizard-back');
    await page.waitForTimeout(600);
    const cur = await page.evaluate(() => currentPageId);
    if (cur === 'page-intrigue') return fail('上一步未離開謀略頁');

    // F030-F035 評議頁流程：呈報→裁決結果框（氣氛）
    await page.evaluate(() => { goToPage('page-council'); return openModulePanel('council'); });
    await page.waitForTimeout(800);
    let councilText = await page.evaluate(() => document.getElementById('page-council').textContent);
    for (const k of ['家臣提案','大名議程','家臣呈報','裁決議案'])
      if (!councilText.includes(k)) return fail('評議頁缺：' + k + ' / ' + councilText.slice(0,300));
    if (/proposal_\d|agenda_\d|NaN|undefined/.test(councilText)) return fail('評議頁露英文 id');
    await page.evaluate(() => { document.querySelector('#page-council form[data-action="report"] .form-body').hidden = false; });
    await page.evaluate(() => document.querySelector('#page-council form[data-action="report"] button[type="submit"]').click());
    await page.waitForTimeout(500);
    await page.click('#wizYes'); await page.waitForTimeout(800);
    dialog = await page.evaluate(() => document.getElementById('dialogBody').textContent);
    if (!dialog.includes('呈報')) return fail('呈報結果框缺呈報：' + dialog);
    await page.evaluate(() => { document.getElementById('overlay').hidden = true; });
    await page.evaluate(() => { const f=document.querySelector('#page-council form[data-action="decide_item"]'); if(f) f.querySelector('.form-body').hidden=false; });
    await page.evaluate(() => document.querySelector('#page-council form[data-action="decide_item"] button[type="submit"]').click());
    await page.waitForTimeout(500);
    await page.click('#wizYes'); await page.waitForTimeout(800);
    dialog = await page.evaluate(() => document.getElementById('dialogBody').textContent);
    if (!dialog.includes('裁決') || !dialog.includes('氣氛')) return fail('裁決結果框缺氣氛：' + dialog);
    await page.evaluate(() => { document.getElementById('overlay').hidden = true; });
    console.log('council F030-F035 verified');
    const clicked = [];
    for (let round = 0; round < 2; round++) {
      const btns = await page.$$('button:visible');
      for (const b of btns) {
        const label = (await b.textContent().catch(() => '')).trim();
        if (!label || clicked.includes(label) || label === '結束回合') continue;
        clicked.push(label);
        await b.click({ timeout: 1200 }).catch(() => {});
        await page.waitForTimeout(200);
        const overlay = await page.evaluate(() => !document.getElementById('overlay').hidden);
        if (overlay) { const close = await page.$('#dialogButtons button:last-child'); if (close) await close.click().catch(() => {}); await page.waitForTimeout(150); }
      }
    }
    console.log('clicked', clicked.length, clicked.join('、'));
    console.log('result-dialog verified, wizard-back to', cur);
    console.log('pageerrors', errors.length, errors.join(' | '));
    await browser.close(); srv.kill();
    process.exit(errors.length ? 1 : 0);
  } catch (e) { return fail(e.message); }
})();
