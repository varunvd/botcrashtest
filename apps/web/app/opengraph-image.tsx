import { ImageResponse } from "next/og";

export const alt = "BotCrashTest: crash-test your AI agent before your customers do";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The site's own link preview (home page, Product Hunt, social posts). Rendered once at build. */
export default function OpengraphImage() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="15" fill="#ffd60a" stroke="#15161a" stroke-width="2"/><path d="M16 1 A15 15 0 0 1 31 16 L16 16 Z" fill="#15161a"/><path d="M16 31 A15 15 0 0 1 1 16 L16 16 Z" fill="#15161a"/></svg>`;
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        background: "#fbfaf6",
        padding: 80,
        color: "#16161a",
        fontFamily: "sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", fontSize: 40, fontWeight: 700 }}>
        <img
          src={`data:image/svg+xml,${encodeURIComponent(svg)}`}
          width={64}
          height={64}
          alt=""
          style={{ marginRight: 20 }}
        />
        BotCrashTest
      </div>
      <div
        style={{
          display: "flex",
          fontSize: 76,
          fontWeight: 800,
          lineHeight: 1.05,
          marginTop: 40,
          maxWidth: 1000,
        }}
      >
        Crash-test your AI agent before your customers do
      </div>
      <div style={{ display: "flex", fontSize: 32, color: "#6b6b73", marginTop: 36 }}>
        50 simulated customers · a score out of 100 · a fix for every failure · free and open source
      </div>
    </div>,
    size,
  );
}
