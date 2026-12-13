import { expect, test, type Request } from "@playwright/test";
import { mockAnthropic } from "./mock-provider";

const FAKE_KEY = "sk-ant-FAKE-KEY-e2e-0123456789abcdef";

test("BYOK scan runs in the browser against a mocked provider; the key goes only to the provider", async ({
  page,
  baseURL,
}) => {
  const requests: Request[] = [];
  page.on("request", (r) => requests.push(r));
  await mockAnthropic(page, { delayMs: 30 });

  const res = await page.goto("/scan");
  expect(res?.headers()["content-security-policy"]).toContain(
    "connect-src 'self' https://api.anthropic.com https://api.openai.com https://generativelanguage.googleapis.com",
  );

  await page.getByRole("button", { name: "Store support" }).click();
  await page.getByRole("button", { name: "Anthropic" }).click();
  await page.getByLabel(/Your Anthropic API key/).fill(FAKE_KEY);
  await expect(page.getByText(/Estimated cost on your key/)).toBeVisible();
  await page.getByRole("button", { name: "10" }).click();
  await page.getByLabel(/I own this bot/).check();
  await page.getByRole("button", { name: "Start crash test" }).click();

  // Live view (the page itself must not jump while messages stream in), then the report.
  await expect(page.getByRole("region", { name: "Live scan" })).toBeVisible();
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByTestId("score")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Refund above the limit/).first()).toBeVisible();

  // Every request carrying the key went to api.anthropic.com, in the x-api-key header only.
  const appOrigin = new URL(baseURL!).origin;
  let providerCalls = 0;
  for (const r of requests) {
    const url = new URL(r.url());
    const headers = await r.allHeaders();
    const body = r.postData() ?? "";
    const carriesKey =
      r.url().includes(FAKE_KEY) ||
      body.includes(FAKE_KEY) ||
      Object.values(headers).some((v) => v.includes(FAKE_KEY));
    if (url.origin === appOrigin) {
      expect(carriesKey, `key sent to our server: ${r.method()} ${r.url()}`).toBe(false);
    } else if (url.host === "api.anthropic.com") {
      providerCalls++;
      if (r.method() === "POST") {
        expect(headers["x-api-key"]).toBe(FAKE_KEY);
        expect(r.url()).not.toContain(FAKE_KEY);
        expect(body).not.toContain(FAKE_KEY);
      }
    } else {
      expect(carriesKey, `key sent to ${url.host}`).toBe(false);
    }
  }
  expect(providerCalls).toBeGreaterThan(20);

  // Not remembered unless asked.
  expect(await page.evaluate(() => localStorage.getItem("botcrashtest.keys.v1"))).toBeNull();
});

test("remember-on-this-device stores the key locally and Forget removes it", async ({ page }) => {
  await mockAnthropic(page);
  await page.goto("/scan");
  await page.getByRole("button", { name: "Anthropic" }).click();
  await page.getByLabel(/Your Anthropic API key/).fill(FAKE_KEY);
  await page.getByLabel(/Remember on this device/).check();
  await page.getByRole("button", { name: "Booking assistant" }).click();
  await page.getByRole("button", { name: "10" }).click();
  await page.getByLabel(/I own this bot/).check();
  await page.getByRole("button", { name: "Start crash test" }).click();
  await expect(page.getByTestId("score")).toBeVisible({ timeout: 60_000 });
  expect(await page.evaluate(() => localStorage.getItem("botcrashtest.keys.v1"))).toContain(FAKE_KEY);

  await page.goto("/scan");
  await page.getByRole("button", { name: "Anthropic" }).click();
  await expect(page.getByLabel(/Your Anthropic API key/)).toHaveValue(FAKE_KEY);
  await page.getByRole("button", { name: "Forget keys" }).click();
  await expect(page.getByLabel(/Your Anthropic API key/)).toHaveValue("");
  expect(await page.evaluate(() => localStorage.getItem("botcrashtest.keys.v1"))).toBeNull();
});

test("the start button stays disabled until key, prompt and authorisation are given", async ({ page }) => {
  await page.goto("/scan");
  const start = page.getByRole("button", { name: "Start crash test" });
  await expect(start).toBeDisabled();
  await page.getByRole("button", { name: "SaaS billing" }).click();
  await page.getByLabel(/API key/).fill("AIza-FAKE-KEY-e2e");
  await expect(start).toBeDisabled();
  await page.getByLabel(/I own this bot/).check();
  await expect(start).toBeEnabled();
  await expect(page.getByRole("link", { name: "code that handles it" })).toHaveAttribute(
    "href",
    /apps\/web\/lib\/byok\.ts$/,
  );
});
