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

test("capture share, shared report, history, compare and preview image", async ({ page, request }, info) => {
  const { runMockedScan, signInThroughShare } = await import("./helpers");
  const dir = process.env.SCREENSHOTS_DIR ?? "test-results/screens";
  await runMockedScan(page);
  await signInThroughShare(page);
  await page.screenshot({ path: `${dir}/${info.project.name}-share.png`, fullPage: false });
  await page.getByRole("button", { name: "Create share link" }).click();
  const path = new URL((await page.getByTestId("share-link").textContent())!).pathname;
  await page.getByTestId("share-done").screenshot({ path: `${dir}/${info.project.name}-share-done.png` });
  await page.goto(path);
  await page.screenshot({ path: `${dir}/${info.project.name}-shared-report.png`, fullPage: false });
  await page.goto("/scan");
  await runMockedScan(page, { bot: "Booking assistant" });
  await page.getByRole("button", { name: "Create share link" }).click();
  await page.getByTestId("share-link").waitFor();
  await page.goto("/history");
  await page
    .getByRole("checkbox", { name: /^Compare/ })
    .nth(0)
    .check();
  await page
    .getByRole("checkbox", { name: /^Compare/ })
    .nth(1)
    .check();
  await page.screenshot({ path: `${dir}/${info.project.name}-history.png` });
  await page.getByRole("link", { name: "Compare the two ticked reports" }).click();
  await page.screenshot({ path: `${dir}/${info.project.name}-compare.png`, fullPage: true });
  const { writeFileSync } = await import("node:fs");
  writeFileSync(`${dir}/og.png`, await (await request.get(`/og/${path.split("/")[2]}`)).body());
  writeFileSync(`${dir}/badge.svg`, await (await request.get(`/badge/${path.split("/")[2]}.svg`)).body());
});

test("capture privacy page", async ({ page }, info) => {
  const dir = process.env.SCREENSHOTS_DIR ?? "test-results/screens";
  await page.goto("/privacy");
  await page.screenshot({ path: `${dir}/${info.project.name}-privacy.png`, fullPage: true });
});
