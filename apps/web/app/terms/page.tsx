import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_URL, LEGAL_UPDATED, REPO_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms",
  description: "The terms for using the BotCrashTest website.",
};

export default function Terms() {
  return (
    <article className="container prose">
      <h1>Terms of use</h1>
      <p className="muted small">Last updated {LEGAL_UPDATED}</p>
      <p>
        By using this website you agree to these terms. If you don&apos;t agree, please don&apos;t use it.
      </p>

      <h2>The service</h2>
      <p>
        BotCrashTest is free, open-source software (<a href={`${REPO_URL}/blob/main/LICENSE`}>AGPL-3.0</a>;
        the GitHub Action is MIT). This website is a free hosted copy, run on a best-effort basis. It may
        change, be limited or stop at any time, and features such as sharing may be paused when free-tier
        limits are reached.
      </p>

      <h2>Your responsibilities</h2>
      <ul>
        <li>
          Follow the <Link href="/acceptable-use">acceptable use policy</Link>. In particular, only test bots
          you own or are authorised to test.
        </li>
        <li>
          Scans run on your own API key. You are responsible for its use and for any costs your provider
          charges.
        </li>
        <li>
          You are responsible for what you share. Don&apos;t share reports containing other people&apos;s
          personal data or secrets.
        </li>
      </ul>

      <h2>Shared reports</h2>
      <p>
        You keep any rights you have in what you share. You allow us to store it and show it to anyone with
        its link until you delete it. We may remove shared reports or accounts that break these terms, or to
        stay within storage limits.
      </p>

      <h2>No warranty</h2>
      <p>
        BotCrashTest uses simulated customers and AI judges. Its scores, findings and suggested fixes can be
        wrong or incomplete, and a good score does not mean a bot is safe. Use your own judgement before
        relying on them. The software and this website are provided &quot;as is&quot;, without warranty of any
        kind, and to the extent the law allows, the maintainer is not liable for any loss or damage arising
        from their use.
      </p>

      <h2>Changes and contact</h2>
      <p>
        We may update these terms; changes are tracked in the public repository and take effect when
        published. Questions: <a href={CONTACT_URL}>contact the maintainer</a>.
      </p>
    </article>
  );
}
