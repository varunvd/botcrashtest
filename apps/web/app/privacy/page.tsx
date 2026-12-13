import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_URL, KEY_SOURCE_URL, LEGAL_UPDATED, REPO_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What BotCrashTest stores, and what it never sees.",
};

export default function Privacy() {
  return (
    <article className="container prose">
      <h1>Privacy</h1>
      <p className="muted small">Last updated {LEGAL_UPDATED}</p>
      <p>
        BotCrashTest is a free, open-source tool run by an individual maintainer. It is built to collect as
        little as possible. Everything below can be checked in the <a href={REPO_URL}>source code</a>.
      </p>

      <h2>What never reaches our server</h2>
      <ul>
        <li>
          <strong>Your API key.</strong> Scans run in your browser. Your key is sent only from your browser to
          the model provider you chose (Anthropic, OpenAI or Google). Our Content-Security-Policy blocks the
          page from sending it anywhere else. See <a href={KEY_SOURCE_URL}>the code that handles it</a>.
        </li>
        <li>
          <strong>Your system prompt and the test conversations</strong>, unless you choose to include them
          when you share a report.
        </li>
      </ul>

      <h2>What is stored in your browser</h2>
      <table>
        <tbody>
          <tr>
            <td>Your API key</td>
            <td>
              Only if you tick &quot;Remember on this device&quot;, in this browser&apos;s local storage,
              unencrypted. &quot;Forget keys&quot; removes it.
            </td>
          </tr>
          <tr>
            <td>A report waiting to be shared</td>
            <td>
              In this tab&apos;s session storage while you sign in with GitHub; removed once shared or when
              the tab closes.
            </td>
          </tr>
          <tr>
            <td>Session cookie</td>
            <td>
              Only if you sign in: a signed cookie with your public GitHub id, username and avatar, for 30
              days. A second cookie just says you are signed in. Both are strictly necessary; there are no
              other cookies.
            </td>
          </tr>
        </tbody>
      </table>

      <h2>What we store on the server</h2>
      <p>Only if you sign in with GitHub and share a report:</p>
      <ul>
        <li>
          Your public GitHub id, username and avatar URL. We ask GitHub for no permissions and don&apos;t keep
          its access token.
        </li>
        <li>
          The reports you share, in the form you chose (by default without your system prompt or the full
          conversations). Anyone with a report&apos;s link can see it.
        </li>
      </ul>
      <p>
        You can delete any shared report from your <Link href="/history">history</Link>, and delete your
        account and all your reports there at any time. Deletion is immediate; cached copies of report pages
        and badges expire within 24 hours.
      </p>

      <h2>No tracking</h2>
      <p>
        No analytics, no ads, no tracking pixels, no third-party scripts or fonts. Our hosting provider keeps
        standard server logs (such as IP addresses and request paths) for security and operations, for a short
        period.
      </p>

      <h2>Who processes data</h2>
      <ul>
        <li>Vercel (hosting) and Neon (database), for the site and shared reports.</li>
        <li>GitHub, when you sign in.</li>
        <li>
          The model provider you pick receives your prompt and the conversations directly from your browser,
          under your own account and their terms. On Google&apos;s Gemini free tier, Google may use prompts to
          improve its products.
        </li>
      </ul>
      <p>
        If you self-host BotCrashTest, none of this involves us: you run your own copy with your own database
        and providers.
      </p>

      <h2>Your rights and contact</h2>
      <p>
        You can see, export (download JSON) and delete everything you shared yourself. For anything else,
        including access or erasure requests, <a href={CONTACT_URL}>contact the maintainer</a>.
      </p>
      <p>Changes to this page are tracked in the public repository.</p>
    </article>
  );
}
