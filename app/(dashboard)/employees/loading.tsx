export default function EmployeesLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-8" aria-busy="true" aria-label="Loading employees">
      <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
        <div className="mb-6 h-8 w-40 animate-pulse rounded-lg bg-zinc-200/80" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl bg-zinc-100" />
          ))}
        </div>
      </div>
      <div className="h-96 animate-pulse rounded-xl border border-zinc-200 bg-zinc-50" />
    </div>
  );
}