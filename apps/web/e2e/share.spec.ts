import { expect, test } from "@playwright/test";
import { FAKE_KEY, runMockedScan, signInThroughShare } from "./helpers";

test("sign in with GitHub, share a redacted report, view it, badge it, find it in history, delete it", async ({
  page,
  request,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => requests.push(`${r.url()} ${r.postData() ?? ""}`));
  await runMockedScan(page);

  // Signed out: sharing asks for GitHub sign-in; the report survives the round trip.
  await signInThroughShare(page);
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
  await page.getByRole("button", { name: "Create share link" }).click();
  const link = page.getByTestId("share-link");
  await expect(link).toBeVisible();
  const path = new URL((await link.textContent())!).pathname;
  expect(path).toMatch(/^\/r\/[a-z0-9]+$/);
  const id = path.split("/")[2]!;

  // The key never went to our server, and the shared JSON has no prompt or conversations.
  expect(requests.filter((r) => r.includes("localhost:3210") && r.includes(FAKE_KEY))).toEqual([]);
  const json = await (await request.get(`/api/reports/${id}`)).json();
  expect(json.target.systemPrompt).toBeUndefined();
  expect(JSON.stringify(json)).not.toContain("Brightside Home Goods, an online store");
  expect(json.conversations.every((c: { transcript: unknown[] }) => c.transcript.length === 0)).toBe(true);

  // Public report page, link-preview image and badge.
  await page.goto(path);
  await expect(page.getByTestId("score")).toBeVisible();
  await expect(page.getByText(/Shared by @octo-tester-\d+/)).toBeVisible();
  const ogUrl = await page.locator('meta[property="og:image"]').getAttribute("content");
  expect(ogUrl).toContain(`/og/${id}`);
  const og = await request.get(`/og/${id}`);
  expect(og.headers()["content-type"]).toBe("image/png");
  const badge = await request.get(`/badge/${id}.svg`);
  expect(badge.headers()["content-type"]).toContain("image/svg+xml");
  expect(badge.headers()["cache-control"]).toContain("s-maxage=86400");
  expect(await badge.text()).toContain(`${json.score.value} · ${json.score.grade}`);

  // History, then delete.
  await page.goto("/history");
  await expect(page.getByRole("link", { name: json.target.context })).toBeVisible();
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Delete" }).first().click();
  await expect(page.getByText("Nothing shared yet")).toBeVisible();
  expect((await request.get(`/api/reports/${id}`)).status()).toBe(404);
});

test("compare two shared scans", async ({ page }) => {
  await runMockedScan(page);
  await signInThroughShare(page);
  await page.getByRole("button", { name: "Create share link" }).click();
  await expect(page.getByTestId("share-link")).toBeVisible();
  await page.getByRole("button", { name: "New scan" }).click();
  await runMockedScan(page, { bot: "Booking assistant" });
  await page.getByRole("button", { name: "Create share link" }).click();
  await expect(page.getByTestId("share-link")).toBeVisible();

  await page.goto("/history");
  const boxes = page.getByRole("checkbox", { name: /^Compare/ });
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await page.getByRole("link", { name: "Compare the two ticked reports" }).click();
  await expect(page.getByRole("heading", { name: "Before and after" })).toBeVisible();
  await expect(page.getByTestId("score-delta")).toBeVisible();
});

test("state-changing endpoints reject cross-site requests and anonymous users", async ({ request }) => {
  expect(
    (await request.post("/api/reports", { data: {}, headers: { origin: "https://evil.example" } })).status(),
  ).toBe(403);
  expect(
    (await request.post("/api/reports", { data: {}, headers: { origin: "http://localhost:3210" } })).status(),
  ).toBe(401);
  expect((await request.get("/api/reports")).status()).toBe(401);
  expect((await request.get("/r/doesnotexist1")).status()).toBe(404);
  const r = await request.get("/api/auth/signin?next=https://evil.example", { maxRedirects: 0 });
  expect(r.status()).toBe(307);
  expect(r.headers()["location"]).toContain("127.0.0.1:3299/login/oauth/authorize");
});
