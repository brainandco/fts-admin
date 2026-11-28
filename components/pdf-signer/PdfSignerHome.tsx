"use client";

import { useEffect, useState } from "react";
import { PDF_SIGNER_URL } from "@/lib/pdf-signer";
import { PdfSignerMark } from "./PdfSignerMark";

const steps = [
  {
    title: "Start a batch",
    detail: "Add the PDFs for this job. A new batch opens empty, and you choose the saved signature or a new one.",
  },
  {
    title: "Place the signature",
    detail: "Drop the signature on the page. That placement stays on this batch, and a signed-in account can reuse it later.",
  },
  {
    title: "Watch the count",
    detail: "While the files are signing, the desk shows how many are done and the percentage, not a fake bar.",
  },
  {
    title: "Download the originals",
    detail: "Each file keeps its own name. The whole batch downloads as a compressed 7z, or as a ZIP when you want one.",
  },
] as const;

const abilities = [
  {
    title: "One signature, many files",
    detail: "The same signature and placement can cover every PDF in the batch.",
  },
  {
    title: "Preview that stays put",
    detail: "Next, previous, the page number, and the file list stay fixed. Only the PDF moves.",
  },
  {
    title: "Saved on the account",
    detail: "A signed-in person keeps their signature, placements, and earlier batches in History.",
  },
  {
    title: "A fresh batch stays fresh",
    detail: "The next batch can reuse what was saved, or start with a new signature and new placements.",
  },
  {
    title: "Company documents",
    detail: "Build a letter with a header, footer, logo, notes, and a signature, then download the PDF.",
  },
  {
    title: "Merge and compress",
    detail: "Join PDFs in the order you pick them, or make one PDF smaller.",
  },
  {
    title: "Images, Excel, and Word",
    detail: "Turn images into a PDF, convert CSV and Excel either way, and pull text from a digital PDF into Word.",
  },
  {
    title: "Guest or account",
    detail: "A guest desk signs up to 3 PDFs. An account keeps the work for the next visit.",
  },
];

const soon = ["Word to PDF", "Excel to PDF"];

export function PdfSignerHome() {
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) {
      setPaused(true);
      return;
    }
    if (paused) return;
    const timer = window.setInterval(() => {
      setStep((current) => (current + 1) % steps.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [paused]);

  const active = steps[step];

  return (
    <div className="space-y-10">
      <section className="grid items-center gap-8 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="pdf-sign-stagger">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-800">Admin tools</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">PDF Signer</h1>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-600">
            The signing desk at pdfsigner.fts-ksa.com. Admins open it from here, sign a batch, and bring the files back with their original names.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <a
              href={PDF_SIGNER_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800"
            >
              Open PDF Signer
            </a>
            <a
              href="#what-it-does"
              className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:border-teal-300 hover:bg-teal-50"
            >
              See the tools
            </a>
          </div>
        </div>

        <div
          className="relative overflow-hidden rounded-3xl bg-slate-900 px-5 py-8 shadow-xl shadow-slate-900/20 sm:px-8"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
        >
          <div className="pointer-events-none absolute -left-10 top-8 h-36 w-36 rounded-full bg-teal-400/20 blur-3xl" />
          <div className="pointer-events-none absolute bottom-0 right-0 h-40 w-40 rounded-full bg-cyan-300/10 blur-3xl" />
          <p className="relative text-center text-xs font-semibold uppercase tracking-[0.16em] text-teal-200">How a batch moves</p>
          <div className="relative mt-5" key={step}>
            <PdfSignerMark
              showSignature={step >= 1}
              showMeter={step === 2}
              showFiles={step === 3}
              caption={step === 0 ? "Drop the PDFs for this job." : undefined}
            />
          </div>
          <p className="relative mt-5 text-center text-sm font-medium text-white" aria-live="polite">
            {active.title}
          </p>
          <p className="relative mx-auto mt-1 max-w-sm text-center text-xs leading-relaxed text-slate-300">{active.detail}</p>
        </div>
      </section>

      <section aria-label="Signing steps">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {steps.map((item, index) => {
            const on = index === step;
            return (
              <button
                key={item.title}
                type="button"
                onClick={() => setStep(index)}
                className={`rounded-2xl border p-4 text-left transition ${
                  on
                    ? "border-teal-300 bg-white shadow-md shadow-teal-100"
                    : "border-slate-200/90 bg-white/80 hover:border-teal-200 hover:bg-white"
                }`}
                aria-pressed={on}
              >
                <span className={`text-xs font-semibold ${on ? "text-teal-700" : "text-slate-400"}`}>0{index + 1}</span>
                <span className="mt-1 block text-sm font-semibold text-slate-900">{item.title}</span>
                <span className="mt-1 block text-xs leading-relaxed text-slate-600">{item.detail}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section id="what-it-does" className="space-y-4">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">What you can do</h2>
          <p className="mt-1 text-sm text-slate-600">These are live on the signing desk.</p>
        </div>
        <div className="pdf-sign-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {abilities.map((item) => (
            <article key={item.title} className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-teal-200 hover:shadow-md">
              <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Coming soon</h2>
            <p className="mt-1 text-sm text-slate-600">These two stay on the desk as labels until they open.</p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {soon.map((label) => (
              <li key={label} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
                {label}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
