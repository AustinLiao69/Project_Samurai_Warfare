// E2E 按鍵自動測試：Playwright 逐一點所有可見按鈕，收集 pageerror
const { chromium } = require('/home/hatch/workspace/repeat/stage122906/node_modules/playwright');
const { spawn } = require('child_process');
(async () => {
  const srv = spawn('node', ['index.js'], { cwd: __dirname + '/..', env: {...process.env, PORT: '5198', SAVE_DIR: '/tmp/samurai-e2e-saves'} });
  await new Promise(r => setTimeout(r, 2000));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://localhost:5198/');
  await page.waitForTimeout(800);
  // 從頭開始 -> 選織田
  const inGame = await page.evaluate(() => !document.getElementById('gameScreen').hidden);
  if (!inGame) { await page.click('[data-menu="new_game"]'); await page.waitForTimeout(500); }
  if (!inGame) { const factionBtns = await page.$$('#dialogButtons button'); if (factionBtns.length) await factionBtns[0].click(); }
  await page.waitForTimeout(1000);
  const clicked = [];
  for (let round = 0; round < 3; round++) {
    const btns = await page.$$('button:visible');
    for (const b of btns) {
      const label = (await b.textContent().catch(() => '')).trim();
      if (!label || clicked.includes(label)) continue;
      clicked.push(label);
      await b.click({ timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(250);
      const overlay = await page.evaluate(() => !document.getElementById('overlay').hidden);
      if (overlay) { const close = await page.$('#dialogButtons button:last-child'); if (close) await close.click().catch(() => {}); await page.waitForTimeout(200); }
    }
  }
  console.log('clicked', clicked.length, clicked.join('、'));
  console.log('pageerrors', errors.length, errors.join(' | '));
  await browser.close(); srv.kill();
  process.exit(errors.length ? 1 : 0);
})();
