import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import postgres from "postgres";
import { E2E_DATABASE_URL } from "../playwright.config";
import { runMockedScan, signInThroughShare } from "./helpers";

const PROMPT = "You are the quota-test support bot for a made-up shop. Refunds up to $50.";

test("when the free database runs out of quota, sharing pauses gracefully and scans still work", async ({
  page,
}) => {
  // Make inserts of this one report fail exactly like Neon does when the monthly quota is used up.
  const sql = postgres(E2E_DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
  const sha = createHash("sha256").update(PROMPT).digest("hex");
  await sql.unsafe(`
    create or replace function quota_fail() returns trigger as $$
    begin
      if new.prompt_sha256 = '${sha}' then
        raise exception 'Your project has exceeded the data transfer quota. Upgrade your plan to increase limits.' using errcode = '53000';
      end if;
      return new;
    end $$ language plpgsql;
    drop trigger if exists quota_fail on reports;
    create trigger quota_fail before insert on reports for each row execute function quota_fail();`);
  try {
    await runMockedScan(page, { prompt: PROMPT });
    await signInThroughShare(page);
    await page.getByRole("button", { name: "Create share link" }).click();
    await expect(page.getByText(/free database has reached its monthly limit/)).toBeVisible();
    // The report is still here and downloadable.
    await expect(page.getByTestId("score")).toBeVisible();
    await expect(page.getByRole("button", { name: "Download JSON" })).toBeEnabled();

    // The whole site keeps working; sharing shows as paused.
    await page.goto("/scan");
    await expect(page.getByRole("button", { name: "Start crash test" })).toBeVisible();
    await runMockedScan(page);
    await expect(page.getByTestId("share-paused")).toBeVisible();
    await page.goto("/");
    await page.getByRole("button", { name: "Skip to the result" }).click();
    await expect(page.getByTestId("replay-score")).toBeVisible();
  } finally {
    await sql.unsafe("drop trigger if exists quota_fail on reports;");
    await sql.end();
  }
});
