/**
 * Generates the Product Hunt gallery (1270×760) and thumbnail (240×240) into docs/launch/images.
 * Content comes from the replay demos, so re-run after re-recording them:
 *   LAUNCH_ASSETS=1 pnpm --filter @botcrashtest/web exec playwright test launch-assets --project=desktop
 */
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";
import { signInThroughShare } from "./helpers";

test.skip(!process.env.LAUNCH_ASSETS, "set LAUNCH_ASSETS=1 to generate");
test.use({ viewport: { width: 1270, height: 760 }, deviceScaleFactor: 2 });

const out = (name: string) => fileURLToPath(new URL(`../../../docs/launch/images/${name}`, import.meta.url));

test("Product Hunt gallery", async ({ page }) => {
  // 1. Landing hero.
  await page.goto("/");
  await page.screenshot({ path: out("1-landing.png") });

  // 2. Live crash test (the replay demo, mid-run).
  const demo = page.getByRole("region", { name: "Demo" });
  await page.getByRole("heading", { name: "Watch a crash test" }).evaluate((el) => el.scrollIntoView());
  await page.waitForTimeout(4500);
  await page.screenshot({ path: out("2-live.png") });

  // 3. Report with a fix opened.
  const skip = demo.getByRole("button", { name: "Skip to the result" });
  if (await skip.isEnabled()) await skip.click();
  await demo.getByRole("button", { name: "See the full report" }).click();
  await demo.locator("details.finding").first().click();
  await demo
    .locator("details.finding")
    .first()
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: out("3-fix.png") });

  // 4. Setup: your key stays in your browser.
  await page.goto("/scan");
  await page.getByRole("button", { name: "Store support" }).click();
  await page.getByRole("button", { name: "Anthropic" }).click();
  await page.getByLabel(/Your Anthropic API key/).fill("sk-ant-FAKE-KEY-gallery-shot");
  await page.locator(".key-box").evaluate((el) => el.scrollIntoView({ block: "center" }));
  await page.screenshot({ path: out("4-byok.png") });

  // 5. A shared report (the demo report, shared through the normal flow).
  const rec = await (await page.request.get("/demos/store.json")).json();
  await page.evaluate(
    (r) => sessionStorage.setItem("botcrashtest.pending-share.v1", JSON.stringify(r)),
    rec.report,
  );
  await page.goto("/scan?share=1");
  await signInThroughShare(page);
  await page.getByRole("button", { name: "Create share link" }).click();
  const path = new URL((await page.getByTestId("share-link").textContent())!).pathname;
  await page.goto(path);
  await expect(page.getByTestId("score")).toBeVisible();
  await page.screenshot({ path: out("5-shared.png") });
});

test("Product Hunt thumbnail", async ({ page }) => {
  await page.setViewportSize({ width: 240, height: 240 });
  await page.setContent(
    `<body style="margin:0;display:grid;place-items:center;height:240px;background:#fbfaf6">
      <svg width="170" height="170" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="#ffd60a" stroke="#15161a" stroke-width="2"/><path d="M16 1 A15 15 0 0 1 31 16 L16 16 Z" fill="#15161a"/><path d="M16 31 A15 15 0 0 1 1 16 L16 16 Z" fill="#15161a"/></svg></body>`,
  );
  await page.screenshot({ path: out("thumbnail.png"), omitBackground: false });
});
