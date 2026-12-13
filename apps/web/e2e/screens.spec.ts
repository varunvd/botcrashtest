/** Not assertions: saves screenshots of the key screens for visual review (`SCREENSHOTS=1`). */
import { test } from "@playwright/test";
import { mockAnthropic } from "./mock-provider";

test.skip(!process.env.SCREENSHOTS, "set SCREENSHOTS=1 to capture");

test("capture setup, live and report screens", async ({ page }, info) => {
  const dir = process.env.SCREENSHOTS_DIR ?? "test-results/screens";
  await mockAnthropic(page, { delayMs: 400 });
  await page.goto("/scan");
  await page.getByRole("button", { name: "Store support" }).click();
  await page.getByRole("button", { name: "Anthropic" }).click();
  await page.getByLabel(/Your Anthropic API key/).fill("sk-ant-FAKE-KEY-screens");
  await page.getByLabel(/I own this bot/).check();
  await page.screenshot({ path: `${dir}/${info.project.name}-setup.png`, fullPage: true });
  await page.getByRole("button", { name: "Start crash test" }).click();
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${dir}/${info.project.name}-live.png`, fullPage: false });
  await page.getByTestId("score").waitFor({ timeout: 80_000 });
  await page.locator("details.finding").first().click();
  await page.screenshot({ path: `${dir}/${info.project.name}-report.png`, fullPage: true });
});

test("capture landing replay", async ({ page }, info) => {
  const dir = process.env.SCREENSHOTS_DIR ?? "test-results/screens";
  await page.goto("/");
  await page.waitForTimeout(7000);
  await page.screenshot({ path: `${dir}/${info.project.name}-landing.png`, fullPage: true });
});
