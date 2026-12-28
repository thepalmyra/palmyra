
export default function AdminLoading() {
  return (
    <main className="flex min-h-[75vh] items-center justify-center bg-[#09090B] px-5 text-white">
      <div className="w-full max-w-md text-center">
        <div className="mx-auto mb-10 flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/30 bg-red-600/10 text-3xl font-black text-red-500 shadow-[0_0_45px_rgba(239,68,68,0.12)]">
          P
        </div>

        <p className="text-xl font-black tracking-[0.25em]">
          PALMYRA<span className="text-red-500">.</span>
        </p>

        <p className="mt-3 text-[10px] font-bold tracking-[0.35em] text-zinc-500">
          ADMIN CONTROL CENTER
        </p>

        <div className="mx-auto mt-12 h-1 w-full max-w-[220px] overflow-hidden rounded-full bg-white/10">
          <div className="admin-loading-progress h-full w-1/3 rounded-full bg-red-500" />
        </div>

        <h1 className="mt-8 text-lg font-semibold text-white">
          Preparing your workspace
        </h1>

        <p className="mt-2 text-sm text-zinc-500">
          Securely loading your administration dashboard.
        </p>

        <p className="mt-10 text-[10px] font-semibold tracking-[0.2em] text-zinc-700">
          PLEASE WAIT
        </p>
      </div>

      <style>{`
        @keyframes adminLoadingProgress {
          0% {
            transform: translateX(-120%);
          }
          100% {
            transform: translateX(420%);
          }
        }

        .admin-loading-progress {
          animation: adminLoadingProgress 1.4s ease-in-out infinite;
        }
      `}</style>
    </main>
  );
}
