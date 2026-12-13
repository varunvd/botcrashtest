/** Crash-test target marker: the yellow-and-black quartered circle used on crash-test dummies. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="15" fill="#ffd60a" stroke="#15161a" strokeWidth="2" />
      <path d="M16 1 A15 15 0 0 1 31 16 L16 16 Z" fill="#15161a" />
      <path d="M16 31 A15 15 0 0 1 1 16 L16 16 Z" fill="#15161a" />
    </svg>
  );
}
