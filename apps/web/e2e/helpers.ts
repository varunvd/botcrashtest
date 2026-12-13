import { expect, type Page } from "@playwright/test";
import { mockAnthropic } from "./mock-provider";

export const FAKE_KEY = "sk-ant-FAKE-KEY-e2e-0123456789abcdef";

/** Runs a 10-customer scan against the mocked provider and waits for the report. */
export async function runMockedScan(page: Page, opts: { prompt?: string; bot?: string } = {}) {
  await mockAnthropic(page);
  await page.goto("/scan");
  await page.getByRole("button", { name: opts.bot ?? "Store support" }).click();
  if (opts.prompt)
    await page
      .getByLabel(/system prompt/i)
      .first()
      .fill(opts.prompt);
  await page.getByRole("button", { name: "Anthropic" }).click();
  await page.getByLabel(/Your Anthropic API key/).fill(FAKE_KEY);
  await page.getByRole("button", { name: "10" }).click();
  await page.getByLabel(/I own this bot/).check();
  await page.getByRole("button", { name: "Start crash test" }).click();
  await expect(page.getByTestId("score")).toBeVisible({ timeout: 60_000 });
}

export async function signInThroughShare(page: Page) {
  await page.getByRole("button", { name: "Sign in with GitHub to share" }).click();
  await page.waitForURL(/\/scan\?share=1/);
  await expect(page.getByRole("button", { name: "Create share link" })).toBeVisible();
}
