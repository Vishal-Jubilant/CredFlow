import { useMemo } from "react";
import { ShieldCheck } from "lucide-react";
import {
  DashBarChart,
  DashCard,
  DashGauge,
  DashQueueCard,
  DashStatCard,
  DashViewHead,
  INCENTIVE_TYPE_LIST,
  formatDisplayDate,
  formatINR,
  getFirstName,
  matchesDashboardQuery,
  sumReward,
} from "@/components/dashboards/dashboard-shared";
import { APPROVAL_STAGES, getRequestsForUser } from "@/lib/workflow";

/**
 * Dedicated verification queue dashboard rendered exclusively for the Verifier role.
 */
export function VerifierDashboardView({
  q,
  incentives,
  currentUser,
  onGo,
  onOpenRequest,
}) {
  const verifierQueue = useMemo(
    () => getRequestsForUser(incentives, currentUser),
    [incentives, currentUser]
  );

  const metrics = useMemo(() => {
    const pendingVerification = verifierQueue.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.VERIFIER_PENDING
    );
    const declinedAtCheck = verifierQueue.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.VERIFIER_DECLINED
    );
    const verifiedAndSent = verifierQueue.filter((item) => {
      const s = item?.approval?.stage;
      return (
        s !== APPROVAL_STAGES.VERIFIER_PENDING &&
        s !== APPROVAL_STAGES.VERIFIER_DECLINED
      );
    });
    const clearancePct =
      verifierQueue.length > 0
        ? (verifiedAndSent.length / verifierQueue.length) * 100
        : 0;

    return {
      pendingVerification,
      declinedAtCheck,
      verifiedAndSent,
      clearancePct,
      pendingRewardTotal: sumReward(pendingVerification),
    };
  }, [verifierQueue]);

  const queueFiltered = useMemo(
    () =>
      metrics.pendingVerification.filter((item) =>
        matchesDashboardQuery(item, q)
      ),
    [metrics.pendingVerification, q]
  );

  const typeCountBars = useMemo(
    () =>
      INCENTIVE_TYPE_LIST.map((typeName, i) => ({
        key: typeName,
        label: typeName,
        shortLabel: typeName.replace("Fresh - ", "F·"),
        value: verifierQueue.filter((item) => item.incentiveType === typeName).length,
        tone: i % 2 === 0 ? "dark" : "light",
      })),
    [verifierQueue]
  );

  const firstName = getFirstName(currentUser);

  return (
    <>
      <DashViewHead
        title={`${firstName}'s Dashboard`}
        sub="Review submitted incentive requests and track verified claims."
        headingId="fy-h-dashboard"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
        <DashStatCard
          hero
          title="Pending Verification"
          value={metrics.pendingVerification.length}
          pill={formatINR(metrics.pendingRewardTotal)}
          note="Submissions waiting for your check"
          actionLabel="Open verification queue"
          onOpen={() => onGo("request")}
        />
        <DashStatCard
          title="Verified & Forwarded"
          value={metrics.verifiedAndSent.length}
          pill="Cleared"
          note="Sent to Partner & downstream desk"
          actionLabel="Inspect verified requests"
          onOpen={() => onGo("request")}
        />
        <DashStatCard
          title="Declined at Check"
          value={metrics.declinedAtCheck.length}
          note="Rejected during verification"
          actionLabel="Inspect declined requests"
          onOpen={() => onGo("request")}
        />
        <DashStatCard
          title="Total Submissions"
          value={verifierQueue.length}
          pill={`${Math.round(metrics.clearancePct)}% cleared`}
          note="All verification workflow claims"
          actionLabel="View all requests"
          onOpen={() => onGo("request")}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-7">
          <DashQueueCard
            title="Incoming Verification Queue"
            subtitle="Open any pending submission in My Requests to verify allocations and forward to Partner."
            badgeText={`${queueFiltered.length} pending`}
            items={queueFiltered.slice(0, 6)}
            q={q}
            emptyTitle="Verification queue is clear"
            emptyDesc="New incentive submissions created by Admin will appear here first."
            getBadge={() => ({
              text: "Pending",
              cls: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
            })}
            renderMeta={(item) =>
              `Recipient: ${item.recipient || "—"} · Partner: ${item.partner || "—"} · Submitted by ${item.approval?.createdBy?.name || "Admin"}`
            }
            onSelectItem={(item) => onOpenRequest(item)}
            actionLabel="Verify request"
          />
        </div>

        <div className="md:col-span-5">
          <DashGauge
            title="Verification Clearance Rate"
            subtitle="Verified submissions vs awaiting review and declined."
            primaryPercent={metrics.clearancePct}
            centerLabel="Verified"
            segments={[
              {
                key: "verified",
                label: "Verified",
                value: metrics.verifiedAndSent.length,
                stroke: "var(--fy-700)",
              },
              {
                key: "pending",
                label: "Pending",
                value: metrics.pendingVerification.length,
                stroke: "var(--fy-400)",
              },
              {
                key: "declined",
                label: "Declined",
                value: metrics.declinedAtCheck.length,
                hatch: true,
              },
            ]}
          />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-7">
          <DashBarChart
            title="Submissions by Incentive Tier"
            subtitle="Request volume broken down across incentive categories."
            items={typeCountBars}
            valueFormatter={(v) => `${v} ${v === 1 ? "request" : "requests"}`}
            emptyHint="Verified and pending claim volumes appear here once submitted."
          />
        </div>

        <DashCard
          label="Verification desk summary"
          className="fy-swirl flex flex-col justify-between md:col-span-5"
        >
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#dff5e7]">
              <ShieldCheck className="size-3.5" />
              Verification Desk Summary
            </span>
            <h2 className="mt-3 text-[20px] font-semibold tracking-[-0.025em] text-white">
              {metrics.pendingVerification.length} Pending{" "}
              {metrics.pendingVerification.length === 1 ? "Review" : "Reviews"}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#cbead6]">
              Total net reward value under review: {formatINR(metrics.pendingRewardTotal)}
            </p>
          </div>

          <div className="my-4 grid gap-2 rounded-2xl bg-black/20 p-3.5 text-[13px] text-[#e6f6ec]">
            <div className="flex items-center justify-between">
              <span>Latest Submitted Date</span>
              <span className="font-semibold">
                {metrics.pendingVerification[0]
                  ? formatDisplayDate(metrics.pendingVerification[0].disbursedDate)
                  : "No pending items"}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span>Forwarded to Partner</span>
              <span className="font-semibold tabular-nums">{metrics.verifiedAndSent.length}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onGo("request")}
            className="fy-focus inline-flex h-11 w-full items-center justify-center rounded-full bg-[#f1f8f3] text-[13.5px] font-semibold text-[var(--fy-950)] transition-colors hover:bg-white"
          >
            Review Queue in My Requests
          </button>
        </DashCard>
      </div>
    </>
  );
}
