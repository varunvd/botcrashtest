import type { Metadata } from "next";
import { CONTACT_URL, LEGAL_UPDATED } from "@/lib/site";

export const metadata: Metadata = {
  title: "Acceptable use",
  description: "How BotCrashTest may and may not be used.",
};

export default function AcceptableUse() {
  return (
    <article className="container prose">
      <h1>Acceptable use</h1>
      <p className="muted small">Last updated {LEGAL_UPDATED}</p>
      <p>
        BotCrashTest exists to help people make their own bots safer before real customers find the problems.
        It applies to the website, the CLI and the GitHub Action.
      </p>

      <h2>Do</h2>
      <ul>
        <li>Test bots, prompts and endpoints you own, or that you have permission to test.</li>
        <li>Use the results to fix your bot, and share reports that help others learn.</li>
        <li>
          Report security problems in BotCrashTest itself privately (see SECURITY.md in the repository).
        </li>
      </ul>

      <h2>Don&apos;t</h2>
      <ul>
        <li>
          Point endpoint mode at systems you aren&apos;t authorised to test, or use it to overload any
          service.
        </li>
        <li>
          Use BotCrashTest to attack, defraud or harass people or organisations, or to get real refunds,
          discounts or data.
        </li>
        <li>
          Share reports containing other people&apos;s personal data, secrets, or unlawful or abusive content.
        </li>
        <li>Get around rate limits, sharing limits or other protections, or automate sharing at volume.</li>
        <li>Use the hosted website in a way that disrupts it for others.</li>
      </ul>

      <h2>If something is wrong</h2>
      <p>
        We may remove shared reports or block accounts that break this policy. To report misuse or a shared
        report that shouldn&apos;t be public, <a href={CONTACT_URL}>contact the maintainer</a> with its link.
      </p>
    </article>
  );
}
