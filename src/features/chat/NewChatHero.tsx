import type { Conversation } from '../../types';

export function NewChatHero({recent, select, connected}: {
  recent:Conversation[]; select:(id:string)=>void; connected:number;
}) {
  return (
    <div
      data-testid="new-chat-hero"
      className="chat-empty relative w-full max-w-2xl mx-auto px-2 sm:px-4 pt-4 pb-3 text-center flex flex-col items-center gap-4"
    >
      {/* Focal Headline + Single Indigo-to-Cyan Framing Arc */}
      <div className="relative w-full flex flex-col items-center pt-2 pb-1">
        <svg

          aria-hidden="true"
          viewBox="0 0 560 92"
          className="pointer-events-none w-[min(96%,520px)] h-[56px] sm:h-[68px] -mb-4 sm:-mb-5 select-none"
          fill="none"
        >
          <defs>
            <linearGradient id="mcpHubHeroArcGrad" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#6366F1" stopOpacity="0.92" />
              <stop offset="55%" stopColor="#3B82F6" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#22D3EE" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <path
            d="M 28 78 Q 280 -24 532 78"
            stroke="url(#mcpHubHeroArcGrad)"
            strokeWidth="3"
            strokeLinecap="round"
            className="chat-arc-stroke"
          />
        </svg>

        <h1 className="relative z-10 font-display text-2xl sm:text-4xl font-bold tracking-tight text-[var(--hub-ink)] text-balance px-2">
          What are we working on?
        </h1>
      </div>

      {connected > 0 && <p className="text-xs text-[var(--hub-muted)]">{connected} connected</p>}
      {!!recent.length && <section className="w-full max-w-md text-left">
        <h2 className="mb-2 text-xs font-semibold text-[var(--hub-muted)]">Recent chats</h2>
        {recent.map(c=><button key={c.id} onClick={()=>select(c.id)}
          className="block w-full truncate rounded-xl px-3 py-2 text-left text-sm hover:bg-[var(--m3-surface-container)]">{c.title}</button>)}
      </section>}
    </div>
  );
}
