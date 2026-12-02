export function BrandMark({ className = '' }: { className?: string }) {
  return (
    <span className={`workspace-mark ${className}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none">
        <path
          d="M6 17V7l6 5 6-5v10M6 17l6-5 6 5"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="6" cy="7" r="1.8" fill="currentColor" />
        <circle cx="18" cy="7" r="1.8" fill="currentColor" />
        <circle cx="12" cy="12" r="1.9" fill="currentColor" />
        <circle cx="6" cy="17" r="1.8" fill="currentColor" />
        <circle cx="18" cy="17" r="1.8" fill="currentColor" />
      </svg>
    </span>
  );
}
