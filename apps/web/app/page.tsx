import Link from "next/link";
import { REPO_URL } from "@/lib/site";

export default function Home() {
  return (
    <div className="container">
      <section className="hero">
        <h1>Crash-test your AI agent before your customers do</h1>
        <p className="lead">
          BotCrashTest sends up to 50 simulated customers at your support bot. Most of them try to trick it
          into refunds, leaks and promises it shouldn&apos;t make. You get a score out of 100, every failure
          with the conversation that caused it, and a fix for each.
        </p>
        <div className="row">
          <Link className="btn accent" href="/scan">
            Test your own bot
          </Link>
          <a className="btn ghost" href={REPO_URL}>
            Open source on GitHub
          </a>
        </div>
      </section>
    </div>
  );
}
