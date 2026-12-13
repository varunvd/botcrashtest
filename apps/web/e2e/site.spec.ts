import { expect, test } from "@playwright/test";
import { runMockedScan, signInThroughShare } from "./helpers";

test("legal pages are linked from every page footer", async ({ page }) => {
  await page.goto("/");
  for (const [name, heading] of [
    ["Privacy", "Privacy"],
    ["Terms", "Terms of use"],
    ["Acceptable use", "Acceptable use"],
  ] as const) {
    await page.getByRole("navigation", { name: "Legal" }).getByRole("link", { name, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  }
});

test("no trackers: pages load nothing from other sites, and signed-out visitors make no API calls", async ({
  page,
  baseURL,
}) => {
  const origin = new URL(baseURL!).origin;
  const external: string[] = [];
  const api: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.origin !== origin && u.protocol.startsWith("http")) external.push(r.url());
    if (u.origin === origin && u.pathname.startsWith("/api/")) api.push(u.pathname);
  });
  for (const path of ["/", "/scan", "/privacy", "/terms", "/acceptable-use"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  expect(external).toEqual([]);
  expect(api).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
});

test("caching and security headers", async ({ request }) => {
  const demo = await request.get("/demos/store.json");
  expect(demo.headers()["cache-control"]).toContain("s-maxage=86400");
  const home = await request.get("/");
  expect(home.headers()["strict-transport-security"]).toContain("max-age=");
  expect(home.headers()["x-content-type-options"]).toBe("nosniff");
  expect(home.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
});

test("deleting your account removes every shared report and signs you out", async ({ page, request }) => {
  await runMockedScan(page);
  await signInThroughShare(page);
  await page.getByRole("button", { name: "Create share link" }).click();
  const path = new URL((await page.getByTestId("share-link").textContent())!).pathname;
  await page.goto("/history");
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete my account and reports" }).click();
  await page.waitForURL(/account=deleted/);
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  expect((await request.get(`/api/reports/${path.split("/")[2]}`)).status()).toBe(404);
  expect((await page.context().cookies()).map((c) => c.name)).not.toContain("bct_session");
});
