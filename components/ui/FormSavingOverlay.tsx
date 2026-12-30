/** Full-viewport blocker while a form action is in progress (API + navigation). */
export function FormSavingOverlay({
  message = "Please wait…",
  detail,
}: {
  message?: string;
  detail?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-zinc-900/40 p-4 backdrop-blur-[1px]"
      role="alertdialog"
      aria-modal="true"
      aria-busy="true"
      aria-label={message}
    >
      <div className="w-full max-w-sm rounded-xl border border-zinc-200 bg-white px-6 py-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div
            className="mt-0.5 h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900"
            aria-hidden
          />
          <div>
            <p className="text-sm font-medium text-zinc-900">{message}</p>
            {detail ? <p className="mt-1 text-sm text-zinc-600">{detail}</p> : null}
          </div>
        </div>
      </div>
    </div>
  );
}