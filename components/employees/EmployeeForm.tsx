"use client";

import { useState, useTransition } from "react";
import { FormSavingOverlay } from "@/components/ui/FormSavingOverlay";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { FormActions, FormCard, FormCardSection, FormSection } from "@/components/ui/FormSection";
import {
  EMPLOYEE_ROLE_GROUPS,
  EMPLOYEE_ROLE_OTHER,
  REPORTING_TEAM_ROLE,
} from "@/lib/employees/employee-role-options";
import { DRIVER_RIGGER_ROLE } from "@/lib/employees/driver-iqama";

type Employee = {
  id: string;
  full_name: string;
  passport_number: string | null;
  country: string | null;
  email: string | null;
  phone: string | null;
  iqama_number: string | null;
  region_id: string | null;
  project_id: string | null;
  project_name_other?: string | null;
  accommodations?: string | null;
  status: string;
  roles?: string[];
  role_custom?: string | null;
} | null;

/** Profile only — region and project are set on Employees → Region & project assignments. */
export function EmployeeForm({
  existing,
  canDeleteEmployee = false,
}: {
  existing: Employee;
  /** Super User only; API also requires Super for DELETE. */
  canDeleteEmployee?: boolean;
}) {
  const router = useRouter();
  const [isNavigating, startTransition] = useTransition();
  const [fullName, setFullName] = useState(existing?.full_name ?? "");
  const [passportNumber, setPassportNumber] = useState(existing?.passport_number ?? "");
  const [country, setCountry] = useState(existing?.country ?? "");
  const [email, setEmail] = useState(existing?.email ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [iqamaNumber, setIqamaNumber] = useState(existing?.iqama_number ?? "");
  const [roles, setRoles] = useState<string[]>(existing?.roles ?? []);
  const [otherRoleText, setOtherRoleText] = useState(() => {
    const r0 = existing?.roles?.[0];
    if (r0 === EMPLOYEE_ROLE_OTHER && existing?.role_custom?.trim()) {
      return existing.role_custom.trim();
    }
    return "";
  });
  const [onboardingDate, setOnboardingDate] = useState(
    (existing as { onboarding_date?: string } | null)?.onboarding_date?.toString().slice(0, 10) ?? ""
  );
  const [status, setStatus] = useState(existing?.status ?? "ACTIVE");
  const [accommodations, setAccommodations] = useState(existing?.accommodations ?? "");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [createdLogin, setCreatedLogin] = useState<{
    employeeId?: string;
    password: string;
    iqama: string;
    portalUrl?: string;
    name: string;
  } | null>(null);
  const isDriverRigger = roles[0] === DRIVER_RIGGER_ROLE;
  const isReportingTeam = roles[0] === REPORTING_TEAM_ROLE;
  const busy = saving || isNavigating;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const required = [
      { val: fullName.trim(), name: "Full name" },
      { val: country.trim(), name: "Country" },
      ...(!isDriverRigger ? [{ val: email.trim(), name: "Email" }] : []),
      { val: phone.trim(), name: "Phone number" },
      ...(!isReportingTeam ? [{ val: iqamaNumber.trim(), name: "Iqama number" }] : []),
      { val: onboardingDate.trim(), name: "Onboarding date" },
    ];
    const missing = required.find((r) => !r.val);
    if (missing) {
      setError(`${missing.name} is required.`);
      return;
    }
    if (roles.length !== 1) {
      setError("Select exactly one role.");
      return;
    }
    setSaving(true);
    const res = await fetch(existing ? `/api/employees/${existing.id}` : "/api/employees", {
      method: existing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: fullName.trim(),
        passport_number: passportNumber.trim() || null,
        country: country.trim(),
        email: email.trim(),
        phone: phone.trim(),
        iqama_number: iqamaNumber.trim() || "",
        roles,
        role_custom: roles[0] === EMPLOYEE_ROLE_OTHER ? otherRoleText.trim() : undefined,
        onboarding_date: onboardingDate.trim() || null,
        status,
        accommodations: accommodations.trim() || null,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSaving(false);
      setError(data.message || "Failed to save");
      return;
    }
    setError("");
    if (
      !existing &&
      !data.credentialsEmailPending &&
      data.credentialsSent === false &&
      typeof data.credentialsError === "string"
    ) {
      setError(
        `Employee created, but credentials email failed: ${data.credentialsError}` +
          (typeof data.temporaryPassword === "string" && data.temporaryPassword
            ? ` Temporary password: ${data.temporaryPassword}`
            : "")
      );
    }
    if (typeof data.temporaryPassword === "string" && data.temporaryPassword && (data.shareManually === true || isDriverRigger)) {
      setSaving(false);
      setCreatedLogin({
        employeeId: typeof data.id === "string" ? data.id : existing?.id,
        password: data.temporaryPassword,
        iqama: typeof data.iqamaLogin === "string" ? data.iqamaLogin : iqamaNumber.trim(),
        portalUrl: typeof data.portalUrl === "string" ? data.portalUrl : undefined,
        name: fullName.trim(),
      });
      return;
    }
    if (data.credentialsSent === false && typeof data.temporaryPassword === "string" && data.temporaryPassword) {
      setSaving(false);
      router.refresh();
      return;
    }
    const destination = existing
      ? `/employees/${existing.id}`
      : typeof data.id === "string"
        ? `/employees/${data.id}`
        : "/employees";
    startTransition(() => {
      router.push(destination);
      router.refresh();
    });
  }

  async function remove() {
    if (!existing) return;
    setShowDeleteConfirm(false);
    setDeleting(true);
    setError("");
    const res = await fetch(`/api/employees/${existing.id}`, { method: "DELETE" });
    const data = await res.json().catch(() => ({}));
    setDeleting(false);
    if (!res.ok) {
      setError(data.message || "Failed to delete");
      return;
    }
    router.push("/employees");
    router.refresh();
  }

  const fieldClass =
    "w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500";

  if (createdLogin) {
    return (
      <div className="max-w-xl rounded-xl border border-emerald-200 bg-emerald-50 p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-emerald-950">Driver/Rigger login ready</h2>
        <p className="mt-1 text-sm text-emerald-900">
          Share Iqama + this password with {createdLogin.name} one by one. This password is shown once.
        </p>
        <dl className="mt-4 space-y-2 text-sm text-emerald-950">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-emerald-800">Iqama</dt>
            <dd>
              <code className="rounded bg-white px-2 py-1 font-mono text-sm">{createdLogin.iqama}</code>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-emerald-800">Password</dt>
            <dd className="mt-1 flex flex-wrap items-center gap-2">
              <code className="rounded bg-white px-2 py-1 font-mono text-sm">{createdLogin.password}</code>
              <button
                type="button"
                onClick={() => navigator.clipboard.writeText(createdLogin.password)}
                className="rounded border border-emerald-300 bg-white px-2 py-0.5 text-xs font-medium hover:bg-emerald-100"
              >
                Copy
              </button>
            </dd>
          </div>
          {createdLogin.portalUrl ? (
            <div>
              <dt className="text-xs font-medium uppercase tracking-wide text-emerald-800">Portal</dt>
              <dd className="text-xs">{createdLogin.portalUrl}</dd>
            </div>
          ) : null}
        </dl>
        <button
          type="button"
          onClick={() => {
            const next = createdLogin.employeeId ? `/employees/${createdLogin.employeeId}` : "/employees";
            router.push(next);
            router.refresh();
          }}
          className="mt-5 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800"
        >
          Done
        </button>
      </div>
    );
  }

  return (
    <>
      {busy ? (
        <FormSavingOverlay
          message={existing ? "Updating employee…" : "Creating employee…"}
          detail={
            !existing && !isDriverRigger
              ? "Saving record and portal login. Opening the list next."
              : !existing
                ? "Preparing portal login details."
                : undefined
          }
        />
      ) : null}
      <form onSubmit={submit} className="max-w-4xl">
        <FormCard>
          <FormCardSection>
            <FormSection
              title="Personal & contact"
              description={
                <>
                  Region and formal project are managed on{" "}
                  <Link href="/employees/region-project-assignments" className="font-medium text-indigo-700 underline">
                    Employee region &amp; project assignments
                  </Link>
                  , not on this form.
                </>
              }
            >
              <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">
              Full name <span className="text-red-600">*</span>
            </label>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required className={fieldClass} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">
              Passport number <span className="font-normal text-zinc-500">(optional)</span>
            </label>
            <input
              value={passportNumber}
              onChange={(e) => setPassportNumber(e.target.value)}
              placeholder="Leave blank or use N/A if not applicable"
              className={fieldClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">
              Country <span className="text-red-600">*</span>
            </label>
            <input value={country} onChange={(e) => setCountry(e.target.value)} required className={fieldClass} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">
              Email {isDriverRigger ? <span className="font-normal text-zinc-500">(optional)</span> : <span className="text-red-600">*</span>}
            </label>
            <input
              type={isDriverRigger ? "text" : "email"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required={!isDriverRigger}
              placeholder={isDriverRigger ? "Leave blank — they log in with Iqama" : ""}
              className={fieldClass}
            />
            {isDriverRigger ? (
              <p className="mt-1 text-xs text-zinc-500">
                Driver/Rigger portal login is Iqama + a password shown after save. No email needed.
              </p>
            ) : null}
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">
              Phone number <span className="text-red-600">*</span>
            </label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} required className={fieldClass} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">
              Iqama number{" "}
              {isReportingTeam ? (
                <span className="font-normal text-zinc-500">(optional)</span>
              ) : (
                <span className="text-red-600">*</span>
              )}
            </label>
            <input
              value={iqamaNumber}
              onChange={(e) => setIqamaNumber(e.target.value)}
              required={!isReportingTeam}
              placeholder={isReportingTeam ? "Leave blank — Reporting Team is based in Pakistan" : ""}
              className={fieldClass}
            />
          </div>
              </div>
            </FormSection>
          </FormCardSection>

          <FormCardSection>
            <FormSection title="Role" description="Exactly one role per employee. This drives team eligibility and portal behavior.">
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700" htmlFor="employee_role_select">
              Role <span className="text-red-600">*</span>
            </label>
            <select
              id="employee_role_select"
              value={roles[0] ?? ""}
              onChange={(e) => {
                const v = e.target.value;
                setRoles(v ? [v] : []);
                if (v !== EMPLOYEE_ROLE_OTHER) setOtherRoleText("");
              }}
              required
              className="w-full max-w-xl rounded-lg border border-zinc-300 bg-white px-3 py-2.5 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">— Select a role —</option>
              {EMPLOYEE_ROLE_GROUPS.map((group) => (
                <optgroup key={group.heading} label={group.heading}>
                  {group.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </optgroup>
              ))}
              <option value={EMPLOYEE_ROLE_OTHER}>Other (describe below)</option>
            </select>
            {roles[0] === EMPLOYEE_ROLE_OTHER ? (
              <div className="mt-3 max-w-xl">
                <label className="mb-1 block text-sm font-medium text-zinc-700" htmlFor="employee_role_custom">
                  Custom role <span className="text-red-600">*</span>
                </label>
                <input
                  id="employee_role_custom"
                  value={otherRoleText}
                  onChange={(e) => setOtherRoleText(e.target.value)}
                  maxLength={120}
                  required
                  placeholder="e.g. Senior rigger, HSE officer, warehouse lead"
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <p className="mt-1 text-xs text-zinc-500">1–120 characters. Shown everywhere the role appears.</p>
              </div>
            ) : null}
            <details className="mt-3 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-700">
              <summary className="cursor-pointer font-medium text-slate-800">Role group reference</summary>
              <div className="mt-2 space-y-1.5 border-t border-slate-200 pt-2">
                {EMPLOYEE_ROLE_GROUPS.map((g) => (
                  <p key={g.heading}>
                    <span className="font-medium text-slate-800">{g.heading}:</span> {g.description ?? ""}
                  </p>
                ))}
                <p>
                  <span className="font-medium text-slate-800">Other:</span> any title not listed — not used on DT/Driver team
                  rows.
                </p>
                <p>Self DT covers both DT and Driver/Rigger on a team.</p>
              </div>
            </details>
          </div>
            </FormSection>
          </FormCardSection>

          <FormCardSection>
            <FormSection title="Employment" description="Onboarding date and active status.">
              <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">
              Onboarding date <span className="text-red-600">*</span>
            </label>
            <input type="date" value={onboardingDate} onChange={(e) => setOnboardingDate(e.target.value)} required className={fieldClass} />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={fieldClass}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>
          </div>
              </div>
            </FormSection>
          </FormCardSection>

          <FormCardSection>
            <FormSection title="Notes" description="Optional free text.">
          <div>
            <label className="mb-1 block text-sm font-medium text-zinc-700">Accommodations</label>
            <textarea
              value={accommodations}
              onChange={(e) => setAccommodations(e.target.value)}
              rows={3}
              className={fieldClass}
              placeholder="Accommodation details (free text)"
            />
          </div>
            </FormSection>
          </FormCardSection>

        {error && (
          <FormCardSection>
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
              <p>{error}</p>
            </div>
          </FormCardSection>
        )}

        <FormActions>
          <button type="submit" disabled={busy} className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50">
            {busy ? "Saving..." : existing ? "Update" : "Create"}
          </button>
          {existing && canDeleteEmployee && (
            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              disabled={deleting}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? "Deleting…" : "Delete"}
            </button>
          )}
          <button type="button" onClick={() => router.back()} className="rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50">
            Cancel
          </button>
        </FormActions>
        </FormCard>
      </form>
      {existing && canDeleteEmployee && (
        <ConfirmModal
          open={showDeleteConfirm}
          title="Delete employee"
          message="Are you sure you want to delete this employee? This cannot be undone."
          confirmLabel="Yes, delete"
          cancelLabel="Cancel"
          variant="danger"
          loading={deleting}
          onConfirm={remove}
          onCancel={() => setShowDeleteConfirm(false)}
        />
      )}
    </>
  );
}
