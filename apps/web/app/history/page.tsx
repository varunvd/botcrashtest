import type { Metadata } from "next";
import { HistoryList } from "./HistoryList";

export const metadata: Metadata = { title: "Your shared reports", robots: { index: false } };

export default function HistoryPage() {
  return (
    <div className="container" style={{ paddingTop: 28, paddingBottom: 40 }}>
      <h1 style={{ fontSize: "1.8rem", margin: "0 0 6px" }}>Your shared reports</h1>
      <p className="muted" style={{ margin: "0 0 20px" }}>
        Every report you shared, newest first. Tick two to compare them.
      </p>
      <HistoryList />
    </div>
  );
}
