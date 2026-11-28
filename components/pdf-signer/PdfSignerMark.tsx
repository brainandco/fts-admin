/** A small signed page used on the dashboard card and the guide stage. */
export function PdfSignerMark({
  showSignature = true,
  showMeter = false,
  showFiles = false,
  caption,
}: {
  showSignature?: boolean;
  showMeter?: boolean;
  showFiles?: boolean;
  caption?: string;
}) {
  return (
    <div className="pdf-sign-sheet mx-auto w-full max-w-[280px] rounded-xl bg-white p-5 shadow-2xl shadow-slate-900/30 ring-1 ring-white/70">
      <div className="flex items-center justify-between">
        <span className="h-2.5 w-16 rounded-full bg-slate-200" />
        <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-700">PDF</span>
      </div>
      <div className="mt-4 space-y-2">
        <span className="block h-2 rounded-full bg-slate-100" />
        <span className="block h-2 w-11/12 rounded-full bg-slate-100" />
        <span className="block h-2 w-8/12 rounded-full bg-slate-100" />
        <span className="block h-2 w-10/12 rounded-full bg-slate-100" />
      </div>
      {showSignature ? (
        <svg viewBox="0 0 160 42" className="mt-5 h-10 w-36 text-teal-700" aria-hidden>
          <path
            className="pdf-sign-stroke"
            d="M4 28c12-18 18-18 24-2 4 10 8 10 12-2 8-22 16-8 22 2 6 10 10 8 16-4 8-16 18 2 28 4 8 2 14-6 22-8"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      ) : null}
      {showMeter ? (
        <div className="pdf-sign-meter mt-4">
          <div className="mb-1 flex justify-between text-[11px] font-medium text-slate-500">
            <span>4 of 6 signed</span>
            <span>67%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
            <span className="pdf-sign-meter-bar block h-full rounded-full bg-teal-600" />
          </div>
        </div>
      ) : null}
      {showFiles ? (
        <ul className="pdf-sign-pop mt-4 space-y-1.5 text-xs text-slate-600">
          <li className="flex items-center justify-between rounded-md bg-teal-50 px-2 py-1.5">
            <span>contract.pdf</span>
            <span className="font-medium text-teal-700">Ready</span>
          </li>
          <li className="flex items-center justify-between rounded-md bg-slate-50 px-2 py-1.5">
            <span>Signing.7z</span>
            <span className="font-medium text-slate-500">Archive</span>
          </li>
        </ul>
      ) : null}
      {caption ? <p className="mt-3 text-xs text-slate-500">{caption}</p> : null}
    </div>
  );
}
