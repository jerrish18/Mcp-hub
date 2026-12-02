import { BrandMark } from './BrandMark';

export function SkeletonCard({ rows = 2 }: { rows?: number }) {
  return (
    <div
      style={{
        backgroundColor: 'var(--m3-surface-container)',
        borderColor: 'var(--m3-outline)',
      }}
      className="rounded-[20px] border p-4 space-y-3"
    >
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full hub-shimmer shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-3.5 w-2/5 rounded-lg hub-shimmer" />
          <div className="h-2.5 w-3/5 rounded-lg hub-shimmer" />
        </div>
      </div>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-2.5 w-full rounded-lg hub-shimmer" />
      ))}
    </div>
  );
}

export function AppLoader({ label = 'Loading workspace…' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="h-full min-h-[220px] flex flex-col items-center justify-center gap-3.5 p-6 text-center"
    >
      <div className="relative">
        <BrandMark className="w-11 h-11 rounded-[16px]" />
        <span
          aria-hidden="true"
          className="absolute -inset-1.5 rounded-[20px] border border-[var(--m3-primary)]/30 animate-ping"
          style={{ animationDuration: '2.2s' }}
        />
      </div>
      <p className="text-xs font-medium text-[var(--hub-muted)]">{label}</p>
    </div>
  );
}
