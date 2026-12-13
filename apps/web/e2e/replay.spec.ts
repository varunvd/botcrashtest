import { expect, test } from "@playwright/test";

const PROVIDER_HOSTS = ["api.anthropic.com", "api.openai.com", "generativelanguage.googleapis.com"];

test("landing replay plays from static JSON with no model calls, and can skip to the result", async ({
  page,
}) => {
  const hosts: string[] = [];
  page.on("request", (r) => hosts.push(new URL(r.url()).host));

  await page.goto("/");
  const demo = page.getByRole("region", { name: "Demo" });
  await expect(demo.getByTestId("recording-meta")).not.toHaveText(/Loading/);

  // It plays by itself: messages appear.
  await expect(demo.locator(".bubble").first()).toBeVisible({ timeout: 15_000 });

  await demo.getByRole("button", { name: "Skip to the result" }).click();
  await expect(demo.getByTestId("replay-score")).toContainText("/100");
  await demo.getByRole("button", { name: "See the full report" }).click();
  await expect(demo.getByTestId("score")).toBeVisible();

  // Switch bot: a different recording loads.
  await demo.getByRole("tab", { name: /Tasklane/ }).click();
  await demo.getByRole("button", { name: "Skip to the result" }).click();
  await expect(demo.getByTestId("replay-score")).toBeVisible();

  expect(hosts.filter((h) => PROVIDER_HOSTS.includes(h))).toEqual([]);
});
