export default async function run(page, ui) {
  const BASE = "http://localhost:3000";
  const report = {};

  // --- login through the real UI ---
  await page
    .goto(BASE + "/login", { waitUntil: "networkidle" })
    .catch(() => {});
  const inputs = page.locator("input");
  const n = await inputs.count();
  let emailIdx = -1,
    passIdx = -1;
  for (let i = 0; i < n; i++) {
    const type = (await inputs.nth(i).getAttribute("type")) || "text";
    if (type === "password" && passIdx < 0) passIdx = i;
    else if (type !== "password" && emailIdx < 0) emailIdx = i;
  }
  if (emailIdx >= 0) await inputs.nth(emailIdx).fill("admin@ama.local");
  if (passIdx >= 0) await inputs.nth(passIdx).fill("Admin@123");
  await page
    .locator(
      'button[type=submit], button:has-text("Đăng nhập"), button:has-text("Login")',
    )
    .first()
    .click();
  await page.waitForTimeout(4000);

  report.urlAfterLogin = page.url();
  const tokens = await page.evaluate(() => ({
    access: localStorage.getItem("accessToken"),
    refresh: localStorage.getItem("refreshToken"),
  }));
  report.hasAccess = !!tokens.access;
  report.hasRefresh = !!tokens.refresh;
  report.refreshIsJwt = tokens.refresh
    ? tokens.refresh.split(".").length === 3
    : false;

  // --- /auth/me must return 200 and the user profile ---
  const me = await page.evaluate(async () => {
    const t = localStorage.getItem("accessToken");
    const r = await fetch("/api/auth/me", {
      headers: { Authorization: `Bearer ${t}` },
    });
    let body = null;
    try {
      body = await r.json();
    } catch {}
    return { status: r.status, body };
  });
  report.meStatus = me.status;
  report.meRole = me.body && me.body.role;

  // --- refresh flow: the client should transparently rotate ---
  const rotated = await page.evaluate(async () => {
    const rt = localStorage.getItem("refreshToken");
    const r = await fetch("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: rt }),
    });
    let body = null;
    try {
      body = await r.json();
    } catch {}
    return {
      status: r.status,
      newToken:
        body && body.refreshToken ? body.refreshToken.slice(0, 12) : null,
    };
  });
  report.rotationStatus = rotated.status;

  // --- authenticated pages: no 500s ---
  const pages = {};
  for (const p of ["/history", "/settings"]) {
    const calls = [];
    const onRes = (res) => {
      const u = res.url();
      if (u.includes("/api/")) calls.push(res.status());
    };
    page.on("response", onRes);
    let nav = null;
    try {
      const r = await page.goto(BASE + p, {
        waitUntil: "networkidle",
        timeout: 25000,
      });
      nav = r ? r.status() : null;
    } catch (e) {
      nav = "ERR";
    }
    await page.waitForTimeout(1200);
    page.off("response", onRes);
    pages[p] = {
      nav,
      apiCalls: calls.length,
      http500: calls.filter((c) => c === 500).length,
      bad: calls.filter((c) => c >= 500),
    };
  }
  report.pages = pages;

  // --- logout button present? ---
  const snap = await ui.snapshot();
  report.hasLogoutControl = /logout|đăng xuất/i.test(snap);

  return report;
}
