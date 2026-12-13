import type { Metadata } from "next";
import { ScanApp } from "./ScanApp";

export const metadata: Metadata = {
  title: "Test your bot",
  description: "Run a crash test on your bot's system prompt, in your browser, with your own API key.",
};

export default function ScanPage() {
  return (
    <div className="container" style={{ paddingTop: 28 }}>
      <h1 style={{ fontSize: "1.8rem", margin: "0 0 6px" }}>Test your bot</h1>
      <p className="muted" style={{ margin: "0 0 24px", maxWidth: 700 }}>
        Paste your bot&apos;s system prompt and your own API key. The whole scan runs in this browser tab:
        your prompt, your key and the conversations never touch our server.
      </p>
      <ScanApp />
    </div>
  );
}
