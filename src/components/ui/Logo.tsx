// The app's mark: the same stopwatch as the browser tab icon (src/app/icon.svg)
export function Logo({ size = 36 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden className="shrink-0">
      <rect width="32" height="32" rx="8" fill="#0f172a" />
      <rect x="13.5" y="4" width="5" height="3" rx="1.2" fill="#ffffff" />
      <circle cx="16" cy="18" r="9" fill="none" stroke="#ffffff" strokeWidth="2.5" />
      <path d="M16 18 L20.5 13.5" stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="16" cy="18" r="1.8" fill="#f59e0b" />
    </svg>
  );
}
