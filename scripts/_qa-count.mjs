export default async function run(page) {
  const counts = {};
  page.on("request", (req) => {
    const u = req.url();
    if (!u.includes("/api/")) return;
    const p = u.replace("http://localhost:3000", "").split("?")[0];
    counts[p] = (counts[p] || 0) + 1;
  });

  await page.goto("http://localhost:3000/campaigns", {
    waitUntil: "domcontentloaded",
  });
  await page.waitForTimeout(8000);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return { total, counts };
}
