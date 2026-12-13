/**
 * Launch-day note, off unless NEXT_PUBLIC_PH_BANNER=1. Product Hunt's rules: never ask for upvotes,
 * so it only invites feedback. Plain text link: no Product Hunt badge image or script is loaded.
 */
export function LaunchBanner() {
  const url = process.env.NEXT_PUBLIC_PH_URL;
  if (process.env.NEXT_PUBLIC_PH_BANNER !== "1" || !url || !/^https:\/\/www\.producthunt\.com\//.test(url))
    return null;
  return (
    <div className="launch-banner" role="note">
      BotCrashTest launched on Product Hunt today.{" "}
      <a href={url} target="_blank" rel="noreferrer">
        Tell us what you think there
      </a>
      .
    </div>
  );
}
