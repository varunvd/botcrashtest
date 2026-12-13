import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { AccountMenu } from "@/components/AccountMenu";
import { LaunchBanner } from "@/components/LaunchBanner";
import { Logo } from "@/components/Logo";
import { authConfigured } from "@/lib/server/config";
import { APP_URL, REPO_URL } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: { default: "BotCrashTest — crash-test your AI agent", template: "%s · BotCrashTest" },
  description:
    "Crash-test your AI agent before your customers do. 50 simulated customers try to trick your bot; you get a score, every failure and a fix. Free and open source.",
  openGraph: { siteName: "BotCrashTest", type: "website" },
};

export const viewport: Viewport = { themeColor: "#fbfaf6", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <LaunchBanner />
        <header className="site-header">
          <div className="container">
            <Link href="/" className="brand">
              <Logo /> BotCrashTest
            </Link>
            <nav className="nav" aria-label="Main">
              <Link href="/scan">Test your bot</Link>
              <a href={REPO_URL} className="hide-small">
                GitHub
              </a>
              <AccountMenu signInEnabled={authConfigured() || process.env.SIGN_IN_ENABLED === "1"} />
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site-footer">
          <div className="container">
            <span>Free and open source (AGPL-3.0). No ads, no trackers.</span>
            <nav aria-label="Legal">
              <a href={REPO_URL}>Source on GitHub</a>
              <Link href="/privacy">Privacy</Link>
              <Link href="/terms">Terms</Link>
              <Link href="/acceptable-use">Acceptable use</Link>
            </nav>
            <span>Only test bots you own or are authorised to test.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
