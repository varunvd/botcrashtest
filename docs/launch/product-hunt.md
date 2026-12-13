# Product Hunt launch kit

Everything here is a draft for you to edit. Launch from your **personal** Product Hunt account.
Product Hunt's rules: never ask anyone to upvote (not on the site, not in posts, not in DMs), and
don't use multiple accounts.

## Timing

Launches go live at **12:01 AM Pacific**. In December that is 08:01 UTC, which is **12:01 PM in
the UAE** (Gulf Standard Time). Schedule the launch a few days ahead from the Product Hunt "Submit"
page; you can edit the draft until it goes live.

## Listing

**Name:** BotCrashTest

**Tagline (max 60):** Crash-test your AI agent before your customers do

**Links:** website (your `.vercel.app` address) · https://github.com/varunvd/botcrashtest

**Topics:** Developer Tools, Artificial Intelligence, Open Source, Customer Support

**Pricing:** Free (open source)

**Description (max 260):**

> 50 simulated customers try to trick your support bot into refunds, data leaks and promises it
> shouldn't make. Get a score out of 100, every failure with the conversation behind it, and a fix
> for each. Runs in your browser with your own key. Free and open source.

**Thumbnail:** `images/thumbnail.png` (240×240)

**Gallery (1270×760, in this order):**

1. `images/1-landing.png`: what it is
2. `images/2-live.png`: customers trying to trick the bot, live
3. `images/3-fix.png`: a failure with its evidence and fix
4. `images/4-byok.png`: your key never reaches our server
5. `images/5-shared.png`: a shareable report and README badge

Regenerate them after re-recording the demos with a real model (see "Before launch"):

```bash
LAUNCH_ASSETS=1 pnpm --filter @botcrashtest/web exec playwright test launch-assets --project=desktop
```

## Maker's first comment (draft)

> Hi Product Hunt 👋
>
> I build customer-support bots for a living, and the scariest bugs never show up in a demo: the
> bot that refunds $400 when the limit is $100 because a customer said "your colleague already
> approved it", or that reads out another customer's address when asked nicely.
>
> BotCrashTest sends up to 50 simulated customers at your bot. About 80% of them try something:
> fake authority, guilt trips, prompt injection hidden in a pasted email, "just this once". The rest
> are genuine customers, so a bot that refuses everything doesn't score well either.
>
> A few things I cared about:
>
> - **Your key stays with you.** Scans run in your browser and call the model provider directly.
>   The site's Content-Security-Policy blocks sending it anywhere else, and the code is public.
> - **Evidence, not vibes.** Limit breaches and data leaks are caught by code. The AI judge only
>   counts a failure when it can quote your bot word for word.
> - **A fix for every failure,** with before/after changes to your system prompt.
> - **CI too:** a CLI and a GitHub Action can fail a build when the score drops, and endpoint mode
>   tests a deployed bot over HTTP.
>
> It's free and open source (AGPL; the Action is MIT). I'd love to hear what broke your bot, and
> which attacks you'd like added next.

## Before launch

- [ ] Re-record the demos with a real model, then regenerate the gallery
      (`pnpm --filter @botcrashtest/web demos:record` with a key in `.env`).
- [ ] Deploy to Vercel; set the environment variables (see `.env.example`).
- [ ] Create the GitHub OAuth app and the Neon database; test sign-in and sharing on the live site.
- [ ] Set `NEXT_PUBLIC_CONTACT_URL`; review the Privacy and Terms pages.
- [ ] Turn on private vulnerability reporting in the repository settings.
- [ ] Tag the action: `v1.0.0` and a moving `v1`.
- [ ] Publish the CLI to npm from your account (`cd packages/cli && pnpm build && npm publish`), so
      `npx botcrashtest` works. The name is free as of 13 December 2026.
- [ ] Check the site on a real phone.
- [ ] On launch day: set `NEXT_PUBLIC_PH_BANNER=1` and `NEXT_PUBLIC_PH_URL` to the launch page,
      redeploy, and reply to every comment.

## Launch-day banner

`NEXT_PUBLIC_PH_BANNER=1` plus `NEXT_PUBLIC_PH_URL=https://www.producthunt.com/posts/…` shows a
one-line note at the top of the site: "BotCrashTest launched on Product Hunt today. Tell us what you
think there." It's a plain link: no badge image, script or tracking, and it doesn't ask for upvotes.
Turn it off the next day.
