import Link from "next/link";
import { FTS_EMPLOYEE_APP_STORE } from "@/lib/mobile-app-links";
import { PDF_SIGNER_URL } from "@/lib/pdf-signer";

type Tone = "teal" | "indigo" | "violet" | "cyan" | "amber" | "rose" | "emerald";

export type DashStat = {
  title: string;
  value: number;
  href: string;
  tone: Tone;
  mark: "people" | "employee" | "admin" | "asset" | "tool" | "stack" | "vehicle" | "sim" | "service" | "leave" | "done" | "task" | "alert";
};

const toneClass: Record<Tone, { wash: string; icon: string; edge: string }> = {
  teal: { wash: "bg-teal-400/15", icon: "bg-teal-50 text-teal-700", edge: "hover:border-teal-300" },
  indigo: { wash: "bg-indigo-400/15", icon: "bg-indigo-50 text-indigo-700", edge: "hover:border-indigo-300" },
  violet: { wash: "bg-violet-400/15", icon: "bg-violet-50 text-violet-700", edge: "hover:border-violet-300" },
  cyan: { wash: "bg-cyan-400/15", icon: "bg-cyan-50 text-cyan-700", edge: "hover:border-cyan-300" },
  amber: { wash: "bg-amber-400/20", icon: "bg-amber-50 text-amber-700", edge: "hover:border-amber-300" },
  rose: { wash: "bg-rose-400/15", icon: "bg-rose-50 text-rose-700", edge: "hover:border-rose-300" },
  emerald: { wash: "bg-emerald-400/15", icon: "bg-emerald-50 text-emerald-700", edge: "hover:border-emerald-300" },
};

function Mark({ name }: { name: DashStat["mark"] }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 1.75, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-5 w-5" {...common}>
      {name === "people" || name === "employee" || name === "admin" ? (
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
      ) : null}
      {name === "asset" || name === "tool" || name === "stack" ? (
        <path d="M21 8 12 3 3 8l9 5 9-5Zm-18 4 9 5 9-5M3 16l9 5 9-5" />
      ) : null}
      {name === "vehicle" || name === "service" ? (
        <path d="M3 13h18l-1.5-4.5a2 2 0 0 0-1.9-1.5H6.4a2 2 0 0 0-1.9 1.5L3 13Zm2 0v4m14-4v4M6 19h.01M18 19h.01" />
      ) : null}
      {name === "sim" ? <path d="M8 3h6l4 4v14H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 8h4m-4 4h4" /> : null}
      {name === "leave" || name === "done" ? <path d="M8 4h8M7 8h10M6 12h12M8 16h8M9 20h6" /> : null}
      {name === "task" ? <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /> : null}
      {name === "alert" ? <path d="M12 9v4m0 4h.01M10.3 4.3 2.8 18a2 2 0 0 0 1.7 3h15a2 2 0 0 0 1.7-3L13.7 4.3a2 2 0 0 0-3.4 0Z" /> : null}
    </svg>
  );
}

function StatCard({ card }: { card: DashStat }) {
  const tone = toneClass[card.tone];
  const urgent = card.mark === "alert" && card.value > 0;
  return (
    <Link
      href={card.href}
      className={`group relative flex min-h-[148px] flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_12px_30px_-20px_rgba(15,23,42,0.45)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_18px_36px_-18px_rgba(15,23,42,0.35)] ${tone.edge}`}
    >
      <span className={`pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full ${tone.wash}`} aria-hidden />
      <span className={`relative flex h-10 w-10 items-center justify-center rounded-xl ${tone.icon}`}>
        <Mark name={card.mark} />
      </span>
      <p className={`relative mt-4 text-3xl font-semibold tabular-nums tracking-tight ${urgent ? "text-rose-600" : "text-slate-900"}`}>
        {card.value}
      </p>
      <span className="relative mt-1 flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-slate-500">{card.title}</span>
        <span className="text-xs font-semibold text-teal-700 opacity-70 transition group-hover:translate-x-0.5 group-hover:opacity-100">
          Open
        </span>
      </span>
    </Link>
  );
}

function riyadhNow() {
  const now = new Date();
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: "Asia/Riyadh" }).format(now)
  );
  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Asia/Riyadh",
  }).format(now);
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return { hello, dateLabel };
}

export function WorkspaceHome({
  fullName,
  showCompanyDocuments,
  people,
  fleet,
  operations,
}: {
  fullName: string | null;
  showCompanyDocuments: boolean;
  people: DashStat[];
  fleet: DashStat[];
  operations: DashStat[];
}) {
  const { hello, dateLabel } = riyadhNow();
  const first = fullName?.trim().split(/\s+/)[0];
  const glance = [
    people.find((card) => card.title === "Total FTS people"),
    fleet.find((card) => card.title === "All assets (EHS + fleet)"),
    fleet.find((card) => card.title === "Total vehicles"),
    operations.find((card) => card.title === "Overdue tasks"),
  ].filter((card): card is DashStat => Boolean(card));

  return (
    <div className="space-y-8">
      <section className="fts-animate-in relative overflow-hidden rounded-3xl bg-slate-900 px-5 py-6 text-white shadow-xl shadow-slate-900/20 sm:px-8 sm:py-8">
        <div className="pointer-events-none absolute -left-10 top-0 h-40 w-40 rounded-full bg-teal-400/20 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 right-0 h-48 w-48 rounded-full bg-indigo-400/20 blur-3xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-200">{dateLabel}</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
              {hello}
              {first ? `, ${first}` : ""}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              People, fleet, and the work that is open today. Every number opens its list.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:min-w-[28rem]">
            {glance.map((card) => (
              <Link
                key={card.title}
                href={card.href}
                className="rounded-2xl bg-white/10 px-3 py-3 ring-1 ring-white/10 transition hover:bg-white/15"
              >
                <p className="text-2xl font-semibold tabular-nums">{card.value}</p>
                <p className="mt-1 text-[11px] font-medium leading-snug text-slate-300">{card.title}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <StatGroup label="People and access" cards={people} columns="xl:grid-cols-3" />
      <StatGroup label="Fleet and assets" cards={fleet} columns="xl:grid-cols-4" />
      <StatGroup label="Operations" cards={operations} columns="xl:grid-cols-4" />
      <AdminAccess showCompanyDocuments={showCompanyDocuments} />
    </div>
  );
}

function AdminAccess({ showCompanyDocuments }: { showCompanyDocuments: boolean }) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">Admin shortcuts</h2>
      <div className={`grid gap-3 ${showCompanyDocuments ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
        <article className="rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-sm">
          <p className="text-sm font-semibold text-slate-900">Employee app</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">Same login as the employee portal, for field staff.</p>
          <div className="mt-2 flex gap-3 text-xs font-semibold">
            <a href={FTS_EMPLOYEE_APP_STORE.ios.href} target="_blank" rel="noopener noreferrer" className="text-teal-700 hover:underline">App Store</a>
            <a href={FTS_EMPLOYEE_APP_STORE.android.href} target="_blank" rel="noopener noreferrer" className="text-teal-700 hover:underline">Google Play</a>
          </div>
        </article>
        {showCompanyDocuments ? (
          <article className="rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-sm">
            <p className="text-sm font-semibold text-slate-900">Company documents</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">Internal files and the leave performa template.</p>
            <Link href="/company-documents" className="mt-2 inline-flex text-xs font-semibold text-teal-700 hover:underline">Open documents</Link>
          </article>
        ) : null}
        <article className="rounded-2xl border border-slate-200/90 bg-white px-4 py-3 shadow-sm">
          <p className="text-sm font-semibold text-slate-900">PDF Signer</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">Sign a batch and download the files with their original names.</p>
          <div className="mt-2 flex gap-3 text-xs font-semibold">
            <Link href="/pdf-signer" className="text-teal-700 hover:underline">How it works</Link>
            <a href={PDF_SIGNER_URL} target="_blank" rel="noopener noreferrer" className="text-teal-700 hover:underline">Open the desk</a>
          </div>
        </article>
      </div>
    </section>
  );
}

function StatGroup({ label, cards, columns }: { label: string; cards: DashStat[]; columns: string }) {
  return (
    <section className="space-y-4">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-500">{label}</h2>
      <div className={`grid gap-4 sm:grid-cols-2 ${columns}`}>
        {cards.map((card) => (
          <StatCard key={card.title} card={card} />
        ))}
      </div>
    </section>
  );
}
