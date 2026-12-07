import { useMemo } from "react";
import { Shield, Users } from "lucide-react";
import { RoleBadge } from "@/components/role-badge";
import {
  DashBarChart,
  DashCard,
  DashGauge,
  DashQueueCard,
  DashStatCard,
  DashViewHead,
  formatDisplayDate,
  formatINR,
  getFirstName,
  isDeclinedStage,
  isPaidStage,
  matchesDashboardQuery,
  sumPrincipal,
  sumReward,
} from "@/components/dashboards/dashboard-shared";
import { USER_ROLES } from "@/lib/auth";
import { APPROVAL_STAGES, getStageMeta } from "@/lib/workflow";

/**
 * Dedicated full-governance workspace dashboard rendered exclusively for the Admin role.
 */
export function AdminDashboardView({
  q,
  incentives,
  workspaceUsers,
  currentUser,
  onGo,
  onDialog,
  onOpenIncentive,
}) {
  const filteredIncentives = useMemo(
    () => incentives.filter((item) => matchesDashboardQuery(item, q)),
    [incentives, q]
  );

  const metrics = useMemo(() => {
    const scheduled = incentives.filter(
      (i) => i?.approval?.stage === APPROVAL_STAGES.VERIFIER_SCHEDULED
    );
    const verifier = incentives.filter(
      (i) => i?.approval?.stage === APPROVAL_STAGES.VERIFIER_PENDING
    );
    const partner = incentives.filter(
      (i) => i?.approval?.stage === APPROVAL_STAGES.PARTNER_PENDING
    );
    const md = incentives.filter(
      (i) => i?.approval?.stage === APPROVAL_STAGES.MD_PENDING
    );
    const accounts = incentives.filter(
      (i) => i?.approval?.stage === APPROVAL_STAGES.ACCOUNTS_PENDING
    );
    const paid = incentives.filter(isPaidStage);
    const declined = incentives.filter(isDeclinedStage);
    const activePipelineCount =
      scheduled.length + verifier.length + partner.length + md.length + accounts.length;
    const settledPct =
      incentives.length > 0 ? (paid.length / incentives.length) * 100 : 0;

    return {
      scheduled,
      verifier,
      partner,
      md,
      accounts,
      paid,
      declined,
      activePipelineCount,
      settledPct,
      totalPrincipal: sumPrincipal(incentives),
      totalReward: sumReward(incentives),
      paidReward: sumReward(paid),
      pipelineReward: sumReward([...scheduled, ...verifier, ...partner, ...md, ...accounts]),
    };
  }, [incentives]);

  const pipelineBars = useMemo(
    () => [
      { key: "verifier", label: "Verifier", value: metrics.verifier.length, tone: "light" },
      { key: "partner", label: "Partner", value: metrics.partner.length, tone: "dark" },
      { key: "md", label: "MD", value: metrics.md.length, tone: "light" },
      { key: "accounts", label: "Accounts", value: metrics.accounts.length, tone: "amber" },
      { key: "paid", label: "Paid", value: metrics.paid.length, tone: "dark" },
      { key: "declined", label: "Declined", value: metrics.declined.length, tone: "rose" },
    ],
    [metrics]
  );

  const roleBreakdown = useMemo(
    () =>
      USER_ROLES.map((roleName) => ({
        role: roleName,
        count: workspaceUsers.filter((u) => u?.role === roleName).length,
      })),
    [workspaceUsers]
  );

  const getAdminStagePill = (item) => {
    const meta = getStageMeta(item);
    if (meta.state === "paid") {
      return { text: "Paid", cls: "bg-[var(--fy-soft)] text-[var(--fy-text)]" };
    }
    if (meta.state === "scheduled") {
      return { text: meta.label, cls: "bg-[#e0f2fe] text-[#0369a1] dark:bg-[#102d40] dark:text-[#7dd3fc]" };
    }
    if (meta.state === "declined") {
      return { text: meta.shortLabel, cls: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]" };
    }
    return { text: meta.label, cls: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]" };
  };

  const firstName = getFirstName(currentUser);

  return (
    <>
      <DashViewHead
        title={`${firstName}'s Dashboard`}
        sub="Overview of incentives, approval requests, payouts, and users."
        headingId="fy-h-dashboard"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
        <DashStatCard
          hero
          title="Total Incentives"
          value={incentives.length}
          pill={formatINR(metrics.totalReward)}
          note="Total net commission across workspace"
          actionLabel="Open Incentive ledger"
          onOpen={() => onGo("incentive")}
        />
        <DashStatCard
          title="Active Pipeline"
          value={metrics.activePipelineCount}
          pill={formatINR(metrics.pipelineReward)}
          note="Across Verifier, Partner, MD & Accounts"
          actionLabel="Open My Requests"
          onOpen={() => onGo("request")}
        />
        <DashStatCard
          title="Paid Disbursals"
          value={metrics.paidReward}
          currency
          pill={`${metrics.paid.length} settled`}
          note={`${metrics.declined.length} declined across stages`}
          actionLabel="View settled payouts"
          onOpen={() => onGo("incentive")}
        />
        <DashStatCard
          title="Workspace Users"
          value={workspaceUsers.length}
          pill={`${roleBreakdown.filter((r) => r.count > 0).length} active roles`}
          note="Role-based portal accounts"
          actionLabel="Manage Users"
          onOpen={() => onGo("users")}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-7">
          <DashBarChart
            title="Live Approval Pipeline"
            subtitle="Submission volume grouped by current approval or payout stage."
            items={pipelineBars}
            valueFormatter={(v) => `${v} ${v === 1 ? "record" : "records"}`}
            emptyHint="Create an incentive record to start tracking pipeline throughput."
          />
        </div>

        <div className="md:col-span-5">
          <DashGauge
            title="End-to-End Payout Rate"
            subtitle="Completed Paid payouts vs active pipeline and declined."
            primaryPercent={metrics.settledPct}
            centerLabel="Settled"
            segments={[
              {
                key: "paid",
                label: "Paid",
                value: metrics.paid.length,
                stroke: "var(--fy-700)",
              },
              {
                key: "active",
                label: "In Review",
                value: metrics.activePipelineCount,
                stroke: "var(--fy-400)",
              },
              {
                key: "declined",
                label: "Declined",
                value: metrics.declined.length,
                hatch: true,
              },
            ]}
          />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-12 xl:col-span-6">
          <DashQueueCard
            title="Recent Incentive Submissions"
            subtitle="Click any incentive to inspect share allocations and approval timestamps."
            badgeText={`${filteredIncentives.length} total`}
            items={filteredIncentives.slice(0, 6)}
            q={q}
            emptyTitle="No incentive records yet"
            emptyDesc="Click New Incentive above to create and submit an allocation for verification."
            getBadge={getAdminStagePill}
            renderMeta={(item) =>
              `Recipient: ${item.recipient || "—"} · Partner: ${item.partner || "—"} · ${formatDisplayDate(item.disbursedDate)}`
            }
            onSelectItem={(item) => onOpenIncentive(item)}
            actionLabel="Open detail"
          />
        </div>

        <DashCard label="Role directory breakdown" className="flex flex-col justify-between md:col-span-6 xl:col-span-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[18px] font-medium tracking-[-0.02em]">Role Directory</h2>
              <button
                type="button"
                onClick={() => onGo("users")}
                className="fy-focus inline-flex items-center gap-1 rounded-full bg-[var(--fy-soft)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--fy-text)] transition-colors hover:brightness-95"
              >
                <Users className="size-3.5" />
                Manage
              </button>
            </div>
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">
              Active accounts per RBAC role.
            </p>

            <ul className="mt-4 grid gap-2">
              {roleBreakdown.map((item) => (
                <li
                  key={item.role}
                  className="flex items-center justify-between rounded-xl border border-border/75 bg-muted/40 px-3 py-2"
                >
                  <RoleBadge role={item.role} />
                  <span className="font-mono text-[13px] font-semibold tabular-nums text-foreground">
                    {item.count}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={() => onGo("users")}
            className="fy-ghost fy-focus mt-4 inline-flex h-10 w-full items-center justify-center rounded-full text-[13px] font-semibold"
          >
            Open User Management
          </button>
        </DashCard>

        <DashCard
          label="Admin quick controls"
          className="fy-swirl flex flex-col justify-between md:col-span-6 xl:col-span-3"
        >
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#dff5e7]">
              <Shield className="size-3.5" />
              Admin Governance
            </span>
            <h2 className="mt-3 text-[20px] font-semibold tracking-[-0.025em] text-white">
              {formatINR(metrics.totalPrincipal)}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#cbead6]">
              Total principal tracked across workspace loans
            </p>
          </div>

          <div className="my-4 grid gap-2 rounded-2xl bg-black/20 p-3.5 text-[12.5px] text-[#e6f6ec]">
            <div className="flex items-center justify-between">
              <span>Pending Requests</span>
              <span className="font-semibold tabular-nums">{metrics.activePipelineCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Settled Payouts</span>
              <span className="font-semibold tabular-nums">{metrics.paid.length}</span>
            </div>
          </div>

          <div className="grid gap-2">
            <button
              type="button"
              onClick={() => onDialog("incentive")}
              className="fy-focus inline-flex h-10 w-full items-center justify-center rounded-full bg-[#f1f8f3] text-[13px] font-semibold text-[var(--fy-950)] transition-colors hover:bg-white"
            >
              + Create Incentive
            </button>
            <button
              type="button"
              onClick={() => onGo("request")}
              className="fy-focus inline-flex h-10 w-full items-center justify-center rounded-full bg-white/15 text-[13px] font-semibold text-white transition-colors hover:bg-white/25"
            >
              Inspect All Requests
            </button>
          </div>
        </DashCard>
      </div>
    </>
  );
}
