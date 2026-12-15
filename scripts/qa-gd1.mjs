export default async function run(page, ui) {
  const BASE = 'http://localhost:3000';
  const report = { login: null, pages: [] };

  // ---- login through the real UI ----
  await page.goto(BASE + '/login', { waitUntil: 'networkidle' }).catch(() => {});
  const snap = await ui.snapshot();
  const emailRef = snap.match(/@(e\d+) textbox[^\n]*?(email|Email)/)?.[1];
  const passRef = snap.match(/@(e\d+) textbox[^\n]*?(password|Password|Mật khẩu)/)?.[1];
  const btnRefs = [...snap.matchAll(/@(e\d+) button "([^"]*)"/g)].map((m) => ({ ref: m[1], name: m[2] }));

  let emailUsed = emailRef;
  let passUsed = passRef;
  if (!emailUsed) {
    const inputs = await page.$$('input');
    if (inputs[0]) emailUsed = null;
  }

  try {
    const inputs = page.locator('input');
    const n = await inputs.count();
    let emailIdx = -1;
    let passIdx = -1;
    for (let i = 0; i < n; i++) {
      const type = (await inputs.nth(i).getAttribute('type')) || 'text';
      if (type === 'password' && passIdx < 0) passIdx = i;
      else if (type !== 'password' && emailIdx < 0) emailIdx = i;
    }
    if (emailIdx >= 0) await inputs.nth(emailIdx).fill('admin@ama.local');
    if (passIdx >= 0) await inputs.nth(passIdx).fill('Admin@123');
    const submit = page.locator('button[type=submit], button:has-text("Đăng nhập"), button:has-text("Login")').first();
    await submit.click();
    await page.waitForTimeout(3500);
    report.login = { emailIdx, passIdx, url: page.url() };
  } catch (e) {
    report.login = { error: String(e) };
  }

  const tokenNow = await page.evaluate(() => localStorage.getItem('accessToken')).catch(() => null);
  report.loginHasToken = !!tokenNow;

  // ---- walk the pages, capturing API status codes ----
  const targets = ['/history', '/settings', '/campaigns', '/brands', '/monitoring'];
  for (const t of targets) {
    const apiCalls = [];
    const onResponse = (res) => {
      const u = res.url();
      if (u.includes('/api/')) apiCalls.push({ url: u.replace(BASE, ''), status: res.status() });
    };
    const consoleErrors = [];
    const onConsole = (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 160));
    };
    const onPageError = (err) => consoleErrors.push('PAGEERROR ' + String(err).slice(0, 160));

    page.on('response', onResponse);
    page.on('console', onConsole);
    page.on('pageerror', onPageError);

    let navStatus = null;
    try {
      const resp = await page.goto(BASE + t, { waitUntil: 'networkidle', timeout: 25000 });
      navStatus = resp ? resp.status() : null;
    } catch (e) {
      navStatus = 'NAV_ERROR: ' + String(e).slice(0, 80);
    }
    await page.waitForTimeout(1500);

    page.off('response', onResponse);
    page.off('console', onConsole);
    page.off('pageerror', onPageError);

    const bodyChars = await page.evaluate(() => document.body.innerText.length).catch(() => 0);
    const title = await page.title().catch(() => '');
    const h1 = await page.evaluate(() => document.querySelector('h1,h2')?.innerText || '').catch(() => '');

    report.pages.push({
      path: t,
      navStatus,
      status500: apiCalls.filter((c) => c.status === 500),
      apiStatuses: apiCalls.reduce((acc, c) => { acc[c.status] = (acc[c.status] || 0) + 1; return acc; }, {}),
      apiCount: apiCalls.length,
      fails: apiCalls.filter((c) => c.status >= 500),
      consoleErrors: consoleErrors.slice(0, 6),
      bodyChars,
      title,
      heading: h1,
    });
  }

  await page.screenshot({ path: 'D:/Auto-tool-facebook/ama-gd1-history.png' }).catch(() => {});
  const total500 = report.pages.reduce((s, p) => s + p.status500.length, 0);
  report.TOTAL_500 = total500;
  return report;
}
