"use client";

export default function SharedReportError() {
  return (
    <div className="container" style={{ paddingTop: 40, paddingBottom: 40 }}>
      <h1 style={{ fontSize: "1.5rem" }}>This report can&apos;t be shown right now</h1>
      <p className="muted">
        Shared reports live in a small free database that is busy or has reached its monthly limit. Please try
        again later. Scans still work: they run in your browser.
      </p>
      <a className="btn accent" href="/scan">
        Test your own bot
      </a>
    </div>
  );
}
