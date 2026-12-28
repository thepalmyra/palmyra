
export default function WebsiteLoading() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#080808] px-5 text-white">
      <style>{`
        @keyframes pal-logo-in {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }

        @keyframes pal-line {
          0% { transform: translateX(-110%); }
          100% { transform: translateX(300%); }
        }

        @keyframes pal-ring {
          0% { transform: scale(.85); opacity: .6; }
          100% { transform: scale(1.5); opacity: 0; }
        }

        @keyframes pal-pulse {
          0%, 100% { opacity: .35; }
          50% { opacity: 1; }
        }

        .pal-brand {
          animation: pal-logo-in .7s ease-out both;
        }

        .pal-loading-line {
          animation: pal-line 1.5s ease-in-out infinite;
        }

        .pal-loading-ring {
          animation: pal-ring 1.8s ease-out infinite;
        }

        .pal-loading-dot {
          animation: pal-pulse 1.2s ease-in-out infinite;
        }

        @media (prefers-reduced-motion: reduce) {
          .pal-brand, .pal-loading-line, .pal-loading-ring,
          .pal-loading-dot {
            animation: none !important;
          }
        }
      `}</style>

      {/* Background accents */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-600/[0.045] blur-[110px]" />

      <div className="pal-brand relative z-10 flex w-full max-w-sm flex-col items-center text-center">

        {/* Animated brand mark */}
        <div className="relative mb-9 flex h-20 w-20 items-center justify-center">
          <div className="pal-loading-ring absolute inset-0 rounded-2xl border border-red-500/50" />

          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/30 bg-[#141414] shadow-[0_0_40px_rgba(239,28,36,0.12)]">
            <span className="text-4xl font-black tracking-tighter text-white">
              P<span className="text-red-500">.</span>
            </span>
          </div>
        </div>

        {/* Brand */}
        <h1 className="text-3xl font-black tracking-[0.22em]">
          PALMYRA<span className="text-red-500">.</span>
        </h1>

        <p className="mt-3 text-[9px] font-bold tracking-[0.38em] text-zinc-500">
          CULTURE. SPORT. IDENTITY.
        </p>

        {/* Loading indicator */}
        <div className="mt-14 w-full">
          <div className="h-[2px] w-full overflow-hidden rounded-full bg-white/10">
            <div className="pal-loading-line h-full w-1/3 rounded-full bg-red-500 shadow-[0_0_12px_rgba(239,28,36,0.8)]" />
          </div>
        </div>

        <div className="mt-7 flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500 pal-loading-dot" />
          <p className="text-xs font-medium tracking-wide text-zinc-300">
            Preparing your experience
          </p>
        </div>

        <p className="mt-3 text-[10px] tracking-wide text-zinc-600">
          A new world is loading.
        </p>

        {/* Footer */}
        <div className="mt-20">
          <p className="text-[9px] font-semibold tracking-[0.25em] text-zinc-700">
            MORE THAN A BRAND. A WAY OF LIFE.
          </p>
        </div>
      </div>
    </main>
  );
}
