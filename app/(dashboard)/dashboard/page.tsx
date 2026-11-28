import { getDataClient } from "@/lib/supabase/server";
import { countActiveAdminPortalUsers, getTotalFtsPeopleCount } from "@/lib/admin-portal-user-counts";
import { can, getCurrentUserProfile } from "@/lib/rbac/permissions";
import { WorkspaceHome, type DashStat } from "@/components/dashboard/WorkspaceHome";

async function safeCount(
  fn: () => PromiseLike<{ count: number | null }> | Promise<{ count: number | null }>
): Promise<number> {
  try {
    const { count } = await fn();
    return count ?? 0;
  } catch {
    return 0;
  }
}

export default async function DashboardPage() {
  const supabase = await getDataClient();
  const { profile } = await getCurrentUserProfile();
  const regionId = profile?.region_id ?? null;
  const isSuper = profile?.is_super_user ?? false;
  const showCompanyDocuments = isSuper || (await can("approvals.approve"));

  const employeesCount = await safeCount(async () => {
    const q = supabase.from("employees").select("id", { count: "exact", head: true }).eq("status", "ACTIVE");
    return q.then((r) => ({ count: r.count }));
  });

  const regularAssetsCount = await safeCount(async () => {
    let q = supabase.from("assets").select("id", { count: "exact", head: true }).eq("is_ehs_tool", false);
    if (regionId && !isSuper) q = q.eq("assigned_region_id", regionId);
    return q.then((r) => ({ count: r.count }));
  });

  const ehsToolsCount = await safeCount(async () => {
    let q = supabase.from("assets").select("id", { count: "exact", head: true }).eq("is_ehs_tool", true);
    if (regionId && !isSuper) q = q.eq("assigned_region_id", regionId);
    return q.then((r) => ({ count: r.count }));
  });

  const totalFleetAssetsCount = regularAssetsCount + ehsToolsCount;

  const simsCount = await safeCount(async () => {
    const q = supabase.from("sim_cards").select("id", { count: "exact", head: true });
    return q.then((r) => ({ count: r.count }));
  });

  const totalVehiclesCount = await safeCount(async () => {
    let q = supabase.from("vehicles").select("id", { count: "exact", head: true });
    if (regionId && !isSuper) q = q.eq("assigned_region_id", regionId);
    return q.then((r) => ({ count: r.count }));
  });

  const assignedVehiclesCount = await safeCount(async () => {
    let q = supabase.from("vehicles").select("id", { count: "exact", head: true }).eq("status", "Assigned");
    if (regionId && !isSuper) q = q.eq("assigned_region_id", regionId);
    return q.then((r) => ({ count: r.count }));
  });

  const adminUsersCount = await countActiveAdminPortalUsers(supabase);
  const totalFtsPeople = await getTotalFtsPeopleCount(supabase);

  const tasksInProgress = await safeCount(async () => {
    let q = supabase.from("tasks").select("id", { count: "exact", head: true }).in("status", ["In_Progress", "Assigned_to_PM", "Assigned_to_User"]);
    if (regionId && !isSuper) q = q.eq("region_id", regionId);
    return q.then((r) => ({ count: r.count }));
  });

  const overdueTasks = await safeCount(async () => {
    let q = supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .lt("due_date", new Date().toISOString().slice(0, 10))
      .in("status", ["Draft", "Assigned_to_PM", "Assigned_to_User", "In_Progress", "Blocked"]);
    if (regionId && !isSuper) q = q.eq("region_id", regionId);
    return q.then((r) => ({ count: r.count }));
  });

  const showLeaveRequestStats =
    (await can("approvals.view")) || (await can("approvals.approve")) || (await can("approvals.reject"));
  const leavePendingCount = showLeaveRequestStats
    ? await safeCount(async () => {
        const q = supabase
          .from("approvals")
          .select("id", { count: "exact", head: true })
          .eq("approval_type", "leave_request")
          .in("status", ["Submitted", "Awaiting_Signed_Performa", "Performa_Submitted"]);
        return q.then((r) => ({ count: r.count }));
      })
    : 0;
  const leaveApprovedCount = showLeaveRequestStats
    ? await safeCount(async () => {
        const q = supabase
          .from("approvals")
          .select("id", { count: "exact", head: true })
          .eq("approval_type", "leave_request")
          .eq("status", "Completed");
        return q.then((r) => ({ count: r.count }));
      })
    : 0;

  const upcomingMaintenance = await safeCount(() =>
    supabase
      .from("vehicles")
      .select("id", { count: "exact", head: true })
      .not("next_service_due_date", "is", null)
      .lte("next_service_due_date", new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10))
      .then((r) => ({ count: r.count }))
  );

  const people: DashStat[] = [
    { title: "Total FTS people", value: totalFtsPeople, href: "/people", tone: "teal", mark: "people" },
    { title: "Active employees", value: employeesCount, href: "/employees", tone: "indigo", mark: "employee" },
    { title: "Admin users", value: adminUsersCount, href: "/users", tone: "violet", mark: "admin" },
  ];
  const fleet: DashStat[] = [
    { title: "Active assets", value: regularAssetsCount, href: "/assets", tone: "cyan", mark: "asset" },
    { title: "EHS tools", value: ehsToolsCount, href: "/ehs-tools", tone: "amber", mark: "tool" },
    { title: "All assets (EHS + fleet)", value: totalFleetAssetsCount, href: "/assets", tone: "rose", mark: "stack" },
    { title: "Total vehicles", value: totalVehiclesCount, href: "/vehicles", tone: "indigo", mark: "vehicle" },
    { title: "Assigned vehicles", value: assignedVehiclesCount, href: "/vehicles", tone: "violet", mark: "vehicle" },
    { title: "Total SIMs", value: simsCount, href: "/sims", tone: "emerald", mark: "sim" },
    { title: "Upcoming maintenance (30d)", value: upcomingMaintenance, href: "/vehicles", tone: "amber", mark: "service" },
  ];
  const operations: DashStat[] = [
    ...(showLeaveRequestStats
      ? [
          { title: "Leave requests (pending)", value: leavePendingCount, href: "/approvals", tone: "amber" as const, mark: "leave" as const },
          { title: "Leave requests (approved)", value: leaveApprovedCount, href: "/approvals", tone: "emerald" as const, mark: "done" as const },
        ]
      : []),
    { title: "Tasks in progress", value: tasksInProgress, href: "/tasks", tone: "indigo", mark: "task" },
    { title: "Overdue tasks", value: overdueTasks, href: "/tasks", tone: "rose", mark: "alert" },
  ];

  return (
    <WorkspaceHome
      fullName={profile?.full_name ?? null}
      showCompanyDocuments={showCompanyDocuments}
      people={people}
      fleet={fleet}
      operations={operations}
    />
  );
}
