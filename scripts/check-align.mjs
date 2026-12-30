// Alignment check (STYLE.md → "Alignment"): walks every dashboard section / inner tab at phone, tablet and desktop sizes
// and reports every action button (.btn, .acts group) that is not at the END of its row (left in Arabic).
// Usage: BASE=http://localhost:8799 USER=admin PASS=adminpw1 NODE_PATH=$(npm root -g) node scripts/check-align.mjs
import { createRequire } from 'module';
const { chromium } = createRequire(import.meta.url)('playwright');
const BASE = process.env.BASE || 'http://localhost:8799', USER = process.env.USER_NAME || 'admin', PASS = process.env.PASS || 'adminpw1';
const SIZES = [['phone', 390, 844], ['tablet-portrait', 820, 1180], ['tablet-landscape', 1180, 820], ['desktop', 1600, 900]];
const probe = () => {
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && getComputedStyle(e).visibility !== 'hidden'; }, out = [];
  const rtl = getComputedStyle(document.body).direction === 'rtl';
  for (const e of document.querySelectorAll('.adm-body .btn, .adm-body .acts, .adm-body .dt-bar .pill.act')) {
    if (!vis(e) || e.closest('.acts') !== (e.classList.contains('acts') ? e : e.closest('.acts')) && false) continue;
    if (e.classList.contains('btn') && e.closest('.acts') && e.closest('.acts') !== e) continue;       // judged through its .acts group
    const p = e.parentElement, pr = p.getBoundingClientRect(), r = e.getBoundingClientRect(); if (pr.width < 1 || r.width > pr.width * .6 || e.closest('td,.dt-wrap,.kboard')) continue;
    const cx = r.left + r.width / 2, mid = pr.left + pr.width / 2, atEnd = rtl ? cx <= mid : cx >= mid;
    const peer = [...p.children].some(o => o !== e && (o.matches('.btn,.acts')) && vis(o) && Math.abs(o.getBoundingClientRect().top - r.top) < 8 && (rtl ? o.getBoundingClientRect().left < r.left : o.getBoundingClientRect().left > r.left));   // part of a group of actions that fills the row
    if (!atEnd && !peer) out.push((e.textContent || '').trim().slice(0, 28) + ' | ' + (p.className || p.tagName));
  }
  return out;
};
const browser = await chromium.launch(); let bad = 0;
for (const [name, w, h] of SIZES) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  await page.goto(BASE + '/'); await page.waitForTimeout(1200);
  const ins = await page.$$('input'); await ins[0].fill(USER); await ins[1].fill(PASS); await ins[1].press('Enter'); await page.waitForTimeout(3000);
  await page.locator('button.tbtn').nth(1).click(); await page.waitForTimeout(1200);
  const nSec = await page.locator('.adm-tabs .pill:visible, .snav:visible').count();
  for (let i = 0; i < nSec; i++) {
    await page.locator('.adm-tabs .pill:visible, .snav:visible').nth(i).click(); await page.waitForTimeout(500);
    const nIn = Math.max(1, await page.locator('.inner-tabs .pill:visible').count());
    for (let j = 0; j < nIn; j++) {
      if (await page.locator('.inner-tabs .pill:visible').count()) await page.locator('.inner-tabs .pill:visible').nth(j).click(); await page.waitForTimeout(700);
      const label = (await page.locator('.inner-tabs .pill.on:visible, .snav.on:visible, .adm-tabs .pill.on:visible').last().textContent() || '').replace(/\d+$/, '').trim();
      const v = await page.evaluate(probe); v.forEach(x => { bad++; console.log(`✗ [${name}] ${label}: ${x}`); });
    }
  }
  await page.context().close();
}
await browser.close(); console.log(bad ? `\n${bad} action(s) not at the end of their row` : 'All actions are at the end of their row ✓'); process.exit(bad ? 1 : 0);
