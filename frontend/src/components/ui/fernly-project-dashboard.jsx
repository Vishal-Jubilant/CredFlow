/**
 * Fernly — Project Management Dashboard with Kanban, a free piece by Code and Chill.
 * Full Fernly app, all 7 pages: https://codeandchill.store/templates/fernly?utm_source=21st&utm_medium=code
 */
import { useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, } from "react";
import { createPortal } from "react-dom";
import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TablePagination, TableRow, TABLE_PAGE_SIZE } from "@/components/ui/table";
import { AnimatePresence, MotionConfig, motion, useAnimate, useReducedMotion, } from "motion/react";
import { Award, BadgePlus, Bell, Building2, CalendarDays, Check, ClipboardList, Clock3, Download, Eye, EyeOff, FileSpreadsheet, IdCard, LayoutDashboard, Loader2, Lock, LogOut, Mail, Minus, Moon, Package, Pencil, Plus, Search, Send, Settings, ShieldCheck, Sun, Trash2, UserPlus, UserRound, Users, X, } from "lucide-react";
import { CredFlowLogo } from "@/components/credflow-logo";
import { RoleDashboardView } from "@/components/dashboards";
import { ProtectedRoute } from "@/components/protected-route";
import { RoleBadge } from "@/components/role-badge";
import { IncentiveDetailView } from "@/components/ui/incentive-detail-view";
import { COMPANIES, FySelect, INCENTIVE_TYPES, IncentiveFilterGroup, PortalContext, buildCompanyFilterOptions, buildIncentiveDropdownFilters, buildIncentiveTypeFilterOptions, buildMonthFilterOptions, buildUniqueTextFilterOptions, matchesIncentiveDropdownFilters, sortFilterOptionsAscending } from "@/components/ui/incentive-filters";
import { IncentiveRequestDetailsModal, MyRequestsView } from "@/components/ui/my-requests-view";
import { PushAlertsControl } from "@/components/ui/push-alerts-control";
import { Toaster, normalizeToastPayload } from "@/components/ui/toast";
import { E_INOUT, E_OUT, Highlight, Magnetic, RiseTitle, cardV, fileV, viewV } from "@/components/ui/view-motion";
import { USER_ROLES, USER_ROLE_OPTIONS } from "@/lib/auth";
import { createIncentiveRecord, createWorkspaceUser, deleteIncentiveRecord, deleteWorkspaceUser, dispatchScheduledIncentivesNow, exportIncentivesReportApi, fetchIncentivesList, fetchNotificationsList, fetchWorkspaceSettings, fetchWorkspaceUsers, markAllNotificationsReadApi, markNotificationReadApi, submitIncentiveDecision, updateIncentiveRecord, updateWorkspaceSettings, updateWorkspaceUser, verifierUpdateIncentiveAllocations } from "@/lib/api";
import { syncAppUnreadBadge } from "@/lib/push";
import { APP_SECTIONS, canAccessSection, evaluateRouteAccess, getDashboardRouteForUser, getPathForSection, getRoleNavGroups, getRolePermissions, normalizePathname } from "@/lib/rbac";
import { APPROVAL_STAGES, DAILY_INT_TYPE, DEFAULT_ADMIN_SETTINGS, PAYOUT_STATUS_ROLES, VERIFIER_DISPATCH_MODES, VERIFIER_DISPATCH_OPTIONS, computeDailyIntShareReward, computeVerifierReleaseAt, countPendingActionsForUser, formatApprovalDateTime, formatNumericDate, formatRatePctValue, formatScheduledReleaseDate, getDailyIntTierRate, getIncentivesForUser, getIncentiveTypeBadgeClass, getStageMeta, isApprovedForRole, isNotificationForUser, isNotificationUnreadForUser, markNotificationsReadForUser } from "@/lib/workflow";

/* ------------------------------------------------------------------- data */

const MONTHS = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
];

const TINTS = ["#f6c6c2", "#cdeccf", "#cfd6f7", "#f5dfb5", "#e5d3f5", "#c9ebf0"];

const NAV_GROUPS = [
    {
        id: "menu",
        label: "Menu",
        items: [
            { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
            { id: "incentive", label: "Incentive", icon: Award },
            { id: "request", label: "My Requests", icon: ClipboardList },
            { id: "users", label: "Users", icon: Users },
            { id: "settings", label: "Settings", icon: Settings },
        ],
    },
];
const NAV = NAV_GROUPS.flatMap((g) => g.items);
const INCENTIVE_DETAIL_HISTORY_KEY = "credflowIncentiveDetail";

/* ----------------------------------------------------------------- helpers */

const noon = () => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    return d;
};
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const parseIso = (k) => new Date(`${k}T12:00:00`);
const initials = (name) => name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "") || "credflow";

/* ------------------------------------------------------------------ atoms */

function Avatar({ name, tint, size = 44, ring }) {
    return (<span aria-hidden="true" className="grid flex-none place-items-center rounded-full font-semibold tracking-[0.02em] text-[rgb(19_26_21/0.78)]" style={{ width: size, height: size, background: tint, fontSize: Math.round(size * 0.31), boxShadow: ring ? `0 0 0 2px ${ring}` : undefined }}>
      {initials(name)}
    </span>);
}

function ViewHead({ title, sub, id, mobileAction, hideChildrenOnMobile = false, children }) {
    return (<div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1 sm:mb-5 sm:px-0">
      <div className="w-full min-w-0 sm:w-auto">
        <div className="flex items-center justify-between gap-3">
          <RiseTitle text={title} id={id}/>
          {mobileAction ? (<motion.div variants={fileV} className="shrink-0 sm:hidden">
              {mobileAction}
            </motion.div>) : null}
        </div>
        {sub ? (<motion.p variants={fileV} className="mt-1.5 hidden text-muted-foreground sm:block">
            {sub}
          </motion.p>) : null}
      </div>
      {children ? (<motion.div variants={fileV} className={`${hideChildrenOnMobile ? "hidden sm:flex" : "flex"} w-full min-w-0 max-w-full flex-wrap gap-3 sm:w-auto [&>*]:min-w-0 [&>*]:flex-1 sm:[&>*]:flex-none`}>
          {children}
        </motion.div>) : null}
    </div>);
}

function Card({ children, className = "", area, label, lift, as = "section" }) {
    const Comp = as === "article" ? motion.article : motion.section;
    return (<Comp variants={cardV} aria-label={label} whileHover={lift ? { y: -4, transition: { duration: 0.45, ease: E_OUT } } : undefined} style={area ? { gridArea: area } : undefined} className={`relative min-w-0 rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)] sm:p-[18px] 2xl:p-5 ${className}`}>
      {children}
    </Comp>);
}

/* ---------------------------------------------------------- incentive view */

const formatINR = (value) => `₹${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const formatDisplayDate = (dateStr) => {
    const d = parseIso(dateStr);
    return Number.isNaN(d.getTime()) ? dateStr : formatNumericDate(d);
};

const getIncentiveFilterStatusKey = (item, viewerRole = "Admin") => {
    const isAccounts = viewerRole === "Accounts";
    const isPayoutRole = PAYOUT_STATUS_ROLES.has(viewerRole);
    if (!item?.approval) {
        if (item?.state === "scheduled")
            return "scheduled";
        if (item?.state === "declined")
            return "declined";
        if (item?.state === "pending" || item?.state === "eligible")
            return isAccounts ? "unpaid" : "pending";
        return isPayoutRole ? "paid" : "approved";
    }
    const stageMeta = getStageMeta(item);
    if (stageMeta.state === "scheduled")
        return "scheduled";
    if (stageMeta.state === "declined")
        return "declined";
    if (isPayoutRole) {
        if (stageMeta.state === "paid")
            return "paid";
        if (stageMeta.stage === APPROVAL_STAGES.ACCOUNTS_PENDING)
            return "unpaid";
        return isAccounts ? "unpaid" : "pending";
    }
    if (isApprovedForRole(item, viewerRole) || stageMeta.state === "paid")
        return "approved";
    return "pending";
};

const isScheduledIncentive = (item) =>
    item?.approval
        ? item.approval.stage === APPROVAL_STAGES.VERIFIER_SCHEDULED
        : item?.state === "scheduled";

const FULL_FILTER_ROLES = new Set(["Admin", "MD", "User", "Verifier", "Accounts"]);

const getDefaultIncentiveStatusFilter = (viewerRole) =>
    viewerRole === "Accounts" ? ["unpaid"] : [];

function TableSelectionCheckbox({ checked = false, indeterminate = false, onClick, disabled = false, label, title }) {
    const active = checked || indeterminate;
    return (<button type="button" role="checkbox" disabled={disabled} aria-checked={checked ? true : indeterminate ? "mixed" : false} aria-label={label} title={title} onClick={onClick} className="fy-focus group grid size-7 cursor-pointer place-items-center rounded-lg transition-colors hover:bg-[var(--fy-soft)]/70 disabled:pointer-events-none disabled:opacity-40">
        <span aria-hidden="true" className={`grid size-[17px] place-items-center rounded-[5px] border transition-colors ${active ? "border-[var(--fy-600)] bg-[var(--fy-600)] text-white shadow-[0_1px_2px_rgb(19_26_21/0.14)]" : "border-muted-foreground/45 bg-card group-hover:border-[var(--fy-600)]"}`}>
          {checked ? <Check className="size-3" strokeWidth={2.8}/> : indeterminate ? <Minus className="size-3" strokeWidth={2.8}/> : null}
        </span>
      </button>);
}

function AdminExportPopover({ incentiveIds, selectedCount = 0, onExport }) {
    const portalRef = useContext(PortalContext);
    const [open, setOpen] = useState(false);
    const [busyType, setBusyType] = useState("");
    const isBusy = Boolean(busyType);

    const triggerOption = async (reportType) => {
        if (isBusy || !onExport)
            return;
        setBusyType(reportType);
        try {
            const ok = await onExport({ reportType, incentiveIds });
            if (ok) {
                setOpen(false);
            }
        }
        finally {
            setBusyType("");
        }
    };

    const buttonTitle = selectedCount > 0
        ? `Export ${selectedCount} selected ${selectedCount === 1 ? "row" : "rows"}`
        : "Export Excel Report";

    return (<Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger type="button" disabled={isBusy} title={buttonTitle} aria-label={buttonTitle} className="fy-focus relative grid size-10 cursor-pointer place-items-center rounded-full border border-[color-mix(in_srgb,var(--fy-600)_26%,var(--border))] bg-[var(--fy-soft)] text-[var(--fy-text)] shadow-[0_2px_6px_rgb(19_26_21/0.06)] transition-[transform,background-color,border-color,box-shadow] duration-150 hover:scale-[1.04] hover:border-[color-mix(in_srgb,var(--fy-600)_42%,var(--border))] hover:bg-[color-mix(in_srgb,var(--fy-soft)_76%,var(--card))] hover:shadow-[0_6px_14px_-7px_color-mix(in_srgb,var(--fy-950)_32%,transparent)] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-70">
          {isBusy ? (<Loader2 className="size-5 animate-spin"/>) : (<Download className="size-5" strokeWidth={2.1} aria-hidden="true"/>)}
          {selectedCount > 0 ? (<span className="pointer-events-none absolute -top-1.5 -right-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full border-2 border-card bg-[var(--fy-600)] px-1 text-[10px] font-bold leading-none tabular-nums text-white shadow-sm">
              {selectedCount}
            </span>) : null}
      </PopoverTrigger>
      <PopoverContent container={portalRef} side="bottom" align="end" sideOffset={8} className="w-56 gap-1 rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-[var(--fy-pop,0_16px_40px_-12px_rgb(19_26_21/0.25))]">
        <button type="button" disabled={isBusy} onClick={() => triggerOption("incentive_report")} className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-60">
          {busyType === "incentive_report" ? (<Loader2 className="h-4 w-4 shrink-0 animate-spin text-emerald-600 dark:text-emerald-400"/>) : (<FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"/>)}
          <span className="flex-1 truncate">Incentive Report</span>
        </button>
        <button type="button" disabled={isBusy} onClick={() => triggerOption("pending_report")} className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-60">
          {busyType === "pending_report" ? (<Loader2 className="h-4 w-4 shrink-0 animate-spin text-amber-600 dark:text-amber-400"/>) : (<FileSpreadsheet className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"/>)}
          <span className="flex-1 truncate">Pending Report</span>
        </button>
      </PopoverContent>
    </Popover>);
}

function AdminExportMenu({ incentiveIds, selectedCount = 0, onExport }) {
    return <AdminExportPopover incentiveIds={incentiveIds} selectedCount={selectedCount} onExport={onExport}/>;
}

function MobileAdminExportMenu({ incentiveIds, selectedCount = 0, onExport, accent, dark }) {
    const [open, setOpen] = useState(false);
    const [busyType, setBusyType] = useState("");
    const rootRef = useRef(null);
    const menuRef = useRef(null);
    useEffect(() => {
        if (!open)
            return undefined;
        const handlePointerDown = (event) => {
            if (
                !rootRef.current?.contains(event.target) &&
                !menuRef.current?.contains(event.target)
            )
                setOpen(false);
        };
        const handleKeyDown = (event) => {
            if (event.key === "Escape")
                setOpen(false);
        };
        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);
    if (typeof document === "undefined")
        return null;
    const isBusy = Boolean(busyType);
    const exportReport = async (reportType) => {
        if (isBusy || !onExport)
            return;
        setBusyType(reportType);
        try {
            if (await onExport({ reportType, incentiveIds }))
                setOpen(false);
        }
        finally {
            setBusyType("");
        }
    };
    const buttonTitle = selectedCount > 0
        ? `Export ${selectedCount} selected ${selectedCount === 1 ? "row" : "rows"}`
        : "Export Excel Report";
    return createPortal(
        <>
          {open ? (
            <div
              className={`fy-root fy-floating-root ${dark ? "fy-dark" : ""} fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom)+68px)] z-[46] bg-transparent sm:right-6 lg:hidden`}
              style={{ "--fy-a": accent, background: "transparent" }}
            >
              <div
                ref={menuRef}
                role="menu"
                aria-label="Export reports"
                className="flex max-h-[min(50dvh,12rem)] w-[min(14rem,calc(100vw-2rem))] flex-col gap-1 overflow-y-auto rounded-2xl border border-border bg-popover p-1.5 text-popover-foreground shadow-[var(--fy-pop,0_16px_40px_-12px_rgb(19_26_21/0.25))]"
              >
                <button type="button" role="menuitem" disabled={isBusy} onClick={() => exportReport("incentive_report")} className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-60">
                  {busyType === "incentive_report" ? <Loader2 className="size-4 shrink-0 animate-spin text-emerald-600 dark:text-emerald-400"/> : <FileSpreadsheet className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"/>}
                  <span>Incentive Report</span>
                </button>
                <button type="button" role="menuitem" disabled={isBusy} onClick={() => exportReport("pending_report")} className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-[13px] font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-60">
                  {busyType === "pending_report" ? <Loader2 className="size-4 shrink-0 animate-spin text-amber-600 dark:text-amber-400"/> : <FileSpreadsheet className="size-4 shrink-0 text-amber-600 dark:text-amber-400"/>}
                  <span>Pending Report</span>
                </button>
              </div>
            </div>
          ) : null}
          <motion.div
            ref={rootRef}
            initial={{ opacity: 0, y: 16, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.45, delay: 0.24, ease: E_OUT }}
            className={`fy-root fy-floating-root ${dark ? "fy-dark" : ""} fixed right-4 bottom-[calc(5.25rem+env(safe-area-inset-bottom))] z-[45] bg-transparent sm:right-6 lg:hidden`}
            style={{ "--fy-a": accent, background: "transparent" }}
          >
            <button type="button" disabled={isBusy} title={buttonTitle} aria-label={buttonTitle} aria-expanded={open} onClick={() => setOpen((prev) => !prev)} className="fy-primary relative grid size-[52px] cursor-pointer place-items-center overflow-visible rounded-[16px] text-[#f2f8f4] shadow-none transition-[transform,filter] duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--fy-600)] hover:scale-[1.03] hover:brightness-[1.06] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-70 sm:size-[56px] sm:rounded-[18px]">
              {isBusy ? <Loader2 className="size-6 animate-spin"/> : <Download className="size-6" strokeWidth={2.1} aria-hidden="true"/>}
              {selectedCount > 0 ? (
                <span className="pointer-events-none absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-background bg-foreground px-1 text-[10.5px] font-bold leading-none tabular-nums text-background shadow-sm">
                  {selectedCount}
                </span>
              ) : null}
            </button>
          </motion.div>
        </>,
        document.body
    );
}

function IncentiveView({ q, incentives, viewerRole = "Admin", canCreate = true, canEdit = true, canDelete = true, onDialog, onView, onEdit, onDelete, onDispatchNow, onExport, accent, dark, }) {
    const isAccountsView = viewerRole === "Accounts";
    const isPayoutRoleView = PAYOUT_STATUS_ROLES.has(viewerRole);
    const isPartnerView = viewerRole === "Partner";
    const isAdminView = viewerRole === "Admin";
    const isFullFilterView = FULL_FILTER_ROLES.has(viewerRole);
    const showPartnerColumn = !isPartnerView;
    const hasDropdownFilters = isPartnerView || isFullFilterView;
    const showAdminExport = canCreate && isAdminView;
    const hasActions = canEdit || canDelete;
    const emptyColSpan = 9 + (showPartnerColumn ? 1 : 0) + (hasActions ? 1 : 0) + (showAdminExport ? 1 : 0);
    const [companyFilter, setCompanyFilter] = useState([]);
    const [recipientFilter, setRecipientFilter] = useState([]);
    const [partnerFilter, setPartnerFilter] = useState([]);
    const [typeFilter, setTypeFilter] = useState([]);
    const [monthFilter, setMonthFilter] = useState([]);
    const [statusFilter, setStatusFilter] = useState(() =>
        getDefaultIncentiveStatusFilter(viewerRole)
    );
    const [selectedIds, setSelectedIds] = useState([]);
    const [prevViewerRole, setPrevViewerRole] = useState(viewerRole);
    if (prevViewerRole !== viewerRole) {
        setPrevViewerRole(viewerRole);
        setStatusFilter(getDefaultIncentiveStatusFilter(viewerRole));
        setSelectedIds([]);
    }
    const [page, setPage] = useState(1);
    const filterKey = `${q}:${companyFilter.join(",")}:${recipientFilter.join(",")}:${partnerFilter.join(",")}:${typeFilter.join(",")}:${monthFilter.join(",")}:${statusFilter.join(",")}:${viewerRole}`;
    const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
    if (prevFilterKey !== filterKey) {
        setPrevFilterKey(filterKey);
        setPage(1);
    }

    const stateCls = {
        paid: "bg-[var(--fy-soft)] text-[var(--fy-text)]",
        eligible: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
        pending: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
        scheduled: "bg-[#e0f2fe] text-[#0369a1] dark:bg-[#102d40] dark:text-[#7dd3fc]",
        declined: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
    };
    const getDisplayStatusMeta = (item) => {
        if (!item?.approval) {
            if (item?.state === "scheduled") {
                return { label: "Scheduled", cls: stateCls.scheduled };
            }
            if (item?.state === "declined") {
                return { label: "Declined", cls: stateCls.declined };
            }
            if (item?.state === "pending" || item?.state === "eligible") {
                return {
                    label: isAccountsView ? "Unpaid" : "Pending",
                    cls: stateCls[item?.state] ?? stateCls.pending,
                };
            }
            return {
                label: isPayoutRoleView ? "Paid" : "Approved",
                cls: stateCls.paid,
            };
        }
        const stageMeta = getStageMeta(item);
        if (stageMeta.state === "scheduled") {
            return { label: "Scheduled", cls: stateCls.scheduled };
        }
        if (stageMeta.state === "declined") {
            return { label: "Declined", cls: stateCls.declined };
        }
        if (isPayoutRoleView) {
            if (stageMeta.state === "paid") {
                return { label: "Paid", cls: stateCls.paid };
            }
            if (stageMeta.stage === APPROVAL_STAGES.ACCOUNTS_PENDING) {
                return { label: "Unpaid", cls: stateCls.eligible };
            }
            return {
                label: isAccountsView ? "Unpaid" : "Pending",
                cls: stateCls[stageMeta.state] ?? stateCls.pending,
            };
        }
        if (isApprovedForRole(item, viewerRole) || stageMeta.state === "paid") {
            return { label: "Approved", cls: stateCls.paid };
        }
        return {
            label: "Pending",
            cls: stateCls[stageMeta.state] ?? stateCls.pending,
        };
    };

    const rows = useMemo(
        () => (incentives.every((x) => Array.isArray(x.allocations)) ? incentives : []),
        [incentives]
    );
    const companyOptions = useMemo(() => buildCompanyFilterOptions(rows), [rows]);
    const recipientOptions = useMemo(
        () => buildUniqueTextFilterOptions(rows, (item) => item?.recipient, "All Recipients"),
        [rows]
    );
    const partnerOptions = useMemo(
        () => buildUniqueTextFilterOptions(rows, (item) => item?.partner, "All Partners"),
        [rows]
    );
    const incentiveTypeOptions = useMemo(() => buildIncentiveTypeFilterOptions(rows), [rows]);
    const monthOptions = useMemo(() => buildMonthFilterOptions(rows), [rows]);
    const statusOptions = useMemo(() => {
        const opts = isAccountsView
            ? [
                { value: "unpaid", label: "Unpaid", dot: "bg-[var(--fy-amber)]" },
                { value: "paid", label: "Paid", dot: "bg-[var(--fy-600)]" },
                { value: "declined", label: "Declined", dot: "bg-[var(--fy-rose)]" },
            ]
            : isPayoutRoleView
                ? [
                    { value: "pending", label: "Pending", dot: "bg-[var(--fy-amber)]" },
                    { value: "unpaid", label: "Unpaid", dot: "bg-[var(--fy-amber)]" },
                    { value: "paid", label: "Paid", dot: "bg-[var(--fy-600)]" },
                    { value: "declined", label: "Declined", dot: "bg-[var(--fy-rose)]" },
                ]
                : [
                    { value: "pending", label: "Pending", dot: "bg-[var(--fy-amber)]" },
                    { value: "approved", label: "Approved", dot: "bg-[var(--fy-600)]" },
                    { value: "declined", label: "Declined", dot: "bg-[var(--fy-rose)]" },
                ];
        if (isAdminView || rows.some((item) => getIncentiveFilterStatusKey(item, viewerRole) === "scheduled")) {
            opts.push({
                value: "scheduled",
                label: "Scheduled",
                dot: "bg-[#0284c7] dark:bg-[#7dd3fc]",
            });
        }
        return sortFilterOptionsAscending("All Statuses", opts);
    }, [isAccountsView, isAdminView, isPayoutRoleView, rows, viewerRole]);
    const hasActiveDropdownFilters =
        hasDropdownFilters &&
        (companyFilter.length > 0 ||
            recipientFilter.length > 0 ||
            typeFilter.length > 0 ||
            (isAdminView && monthFilter.length > 0) ||
            statusFilter.length > 0 ||
            (isFullFilterView && partnerFilter.length > 0));
    const resetDropdownFilters = () => {
        setCompanyFilter([]);
        setRecipientFilter([]);
        setPartnerFilter([]);
        setTypeFilter([]);
        setMonthFilter([]);
        setStatusFilter([]);
    };

    const shown = rows.filter((item) => {
        if (hasDropdownFilters) {
            if (!matchesIncentiveDropdownFilters(item, {
                companyFilter,
                recipientFilter,
                partnerFilter,
                typeFilter,
                monthFilter: isAdminView ? monthFilter : [],
                includePartner: isFullFilterView,
            })) {
                return false;
            }
            if (statusFilter.length > 0 && !statusFilter.includes(getIncentiveFilterStatusKey(item, viewerRole))) {
                return false;
            }
        }
        if (q) {
            const companies = (item.allocations ?? []).map((a) => a.company).join(" ");
            const hay = `${item.recipient ?? ""} ${item.clientName ?? ""} ${item.partner ?? ""} ${item.incentiveType ?? ""} ${companies} ${getDisplayStatusMeta(item).label}`.toLowerCase();
            if (!hay.includes(q))
                return false;
        }
        return true;
    });
    const totalPages = Math.max(1, Math.ceil(shown.length / TABLE_PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * TABLE_PAGE_SIZE;
    const paged = shown.slice(startIdx, startIdx + TABLE_PAGE_SIZE);

    const [dispatchingNow, setDispatchingNow] = useState(false);
    const longPressTimerRef = useRef(null);
    const longPressStartRef = useRef(null);
    const suppressClickIdRef = useRef(null);
    const suppressClickResetRef = useRef(null);

    const clearLongPress = useCallback(() => {
        if (longPressTimerRef.current !== null) {
            window.clearTimeout(longPressTimerRef.current);
            longPressTimerRef.current = null;
        }
        longPressStartRef.current = null;
    }, []);

    useEffect(() => () => {
        clearLongPress();
        if (suppressClickResetRef.current !== null) {
            window.clearTimeout(suppressClickResetRef.current);
            suppressClickResetRef.current = null;
        }
    }, [clearLongPress]);

    const scheduledShown = shown.filter((item) => isScheduledIncentive(item));
    const validSelectedIds = useMemo(() => {
        const selectableRows = showAdminExport ? rows : rows.filter(isScheduledIncentive);
        const selectableSet = new Set(selectableRows.map((item) => item.id));
        return selectedIds.filter((id) => selectableSet.has(id));
    }, [selectedIds, rows, showAdminExport]);
    const selectedIdSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);
    const selectedScheduledIds = rows
        .filter((item) => selectedIdSet.has(item.id) && isScheduledIncentive(item))
        .map((item) => item.id);
    const isSelectMode = (showAdminExport || canCreate) && validSelectedIds.length > 0;

    const shownIncentiveIds = shown.map((item) => item.id);
    const shownIdSet = new Set(shownIncentiveIds);
    const shownSelectedCount = shown.reduce((count, item) => count + (selectedIdSet.has(item.id) ? 1 : 0), 0);
    const allShownSelected = shown.length > 0 && shownSelectedCount === shown.length;
    const someShownSelected = shownSelectedCount > 0 && !allShownSelected;
    const orderedSelectedIds = (() => {
        if (validSelectedIds.length === 0)
            return [];
        const shownSelected = shown
            .filter((item) => selectedIdSet.has(item.id))
            .map((item) => item.id);
        const shownSelectedSet = new Set(shownSelected);
        const extraSelected = rows
            .filter((item) => selectedIdSet.has(item.id) && !shownSelectedSet.has(item.id))
            .map((item) => item.id);
        return [...shownSelected, ...extraSelected];
    })();
    const exportIncentiveIds = validSelectedIds.length > 0 ? orderedSelectedIds : shownIncentiveIds;
    const exportSelectedCount = validSelectedIds.length;

    const toggleSelectedId = (id) => {
        setSelectedIds((prev) =>
            prev.includes(id) ? prev.filter((itemId) => itemId !== id) : [...prev, id]
        );
    };

    const selectAllShown = () => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            shownIncentiveIds.forEach((id) => next.add(id));
            return Array.from(next);
        });
    };

    const toggleAllShown = () => {
        if (shown.length === 0)
            return;
        if (allShownSelected) {
            setSelectedIds((prev) => prev.filter((id) => !shownIdSet.has(id)));
            return;
        }
        selectAllShown();
    };

    const getMobileLongPressProps = (item, isRowScheduled) => {
        const allowHold = showAdminExport || (canCreate && isRowScheduled);
        if (!allowHold)
            return {};
        return {
            onPointerDown: (e) => {
                if (e.target?.closest?.("button, input, a"))
                    return;
                if (e.pointerType === "mouse" && e.button !== 0)
                    return;
                clearLongPress();
                longPressStartRef.current = { x: e.clientX, y: e.clientY };
                longPressTimerRef.current = window.setTimeout(() => {
                    longPressTimerRef.current = null;
                    longPressStartRef.current = null;
                    suppressClickIdRef.current = item.id;
                    if (suppressClickResetRef.current !== null) {
                        window.clearTimeout(suppressClickResetRef.current);
                    }
                    suppressClickResetRef.current = window.setTimeout(() => {
                        suppressClickIdRef.current = null;
                        suppressClickResetRef.current = null;
                    }, 800);
                    setSelectedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
                    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
                        navigator.vibrate(16);
                    }
                }, 450);
            },
            onPointerMove: (e) => {
                if (!longPressStartRef.current || longPressTimerRef.current === null)
                    return;
                if (Math.hypot(e.clientX - longPressStartRef.current.x, e.clientY - longPressStartRef.current.y) > 10) {
                    clearLongPress();
                }
            },
            onPointerUp: clearLongPress,
            onPointerCancel: clearLongPress,
            onContextMenu: (e) => {
                e.preventDefault();
            },
        };
    };

    const handleMobileRowActivate = (item, isRowScheduled) => {
        if (suppressClickIdRef.current === item.id) {
            suppressClickIdRef.current = null;
            if (suppressClickResetRef.current !== null) {
                window.clearTimeout(suppressClickResetRef.current);
                suppressClickResetRef.current = null;
            }
            return;
        }
        suppressClickIdRef.current = null;
        if (isSelectMode) {
            if (showAdminExport || isRowScheduled) {
                toggleSelectedId(item.id);
            }
            return;
        }
        onView(item);
    };

    const handleDesktopRowActivate = (item) => {
        onView(item);
    };

    const handleBulkSendImmediately = async () => {
        if (!selectedScheduledIds.length || dispatchingNow || !onDispatchNow)
            return;
        setDispatchingNow(true);
        try {
            const ok = await onDispatchNow(selectedScheduledIds);
            if (ok) {
                const dispatchedSet = new Set(selectedScheduledIds);
                setSelectedIds((prev) => prev.filter((id) => !dispatchedSet.has(id)));
            }
        }
        finally {
            setDispatchingNow(false);
        }
    };

    const filterPrefix = isPartnerView ? "fy-partner-filter" : `fy-${String(viewerRole || "admin").toLowerCase()}-filter`;
    const dropdownFilters = hasDropdownFilters ? buildIncentiveDropdownFilters({
        prefix: filterPrefix,
        includePartner: isFullFilterView,
        showReset: hasActiveDropdownFilters,
        recipientFilter,
        onRecipientChange: setRecipientFilter,
        recipientOptions,
        partnerFilter,
        onPartnerChange: setPartnerFilter,
        partnerOptions,
        typeFilter,
        onTypeChange: setTypeFilter,
        typeOptions: incentiveTypeOptions,
        companyFilter,
        onCompanyChange: setCompanyFilter,
        companyOptions,
        statusFilter,
        onStatusChange: setStatusFilter,
        statusOptions,
        monthFilter,
        onMonthChange: setMonthFilter,
        monthOptions: isAdminView ? monthOptions : undefined,
    }) : [];

    const inlineHeaderFilters = hasDropdownFilters && !canCreate;
    const filterGroupAriaLabel = `Filter ${String(viewerRole || "admin").toLowerCase()} incentives`;

    const mobileCreateAction = canCreate ? (<Magnetic size="sm" className="fy-primary !px-3.5 !text-[12.5px]" onClick={() => onDialog("incentive")}>
        <Plus className="h-4 w-4"/>
        New Incentive
      </Magnetic>) : null;

    return (<>
      <ViewHead title="Incentive" sub="Disbursed loan allocations, commission rates and staff rewards." id="fy-h-incentive" mobileAction={mobileCreateAction} hideChildrenOnMobile={canCreate && !inlineHeaderFilters}>
        {inlineHeaderFilters || canCreate ? (<>
          {inlineHeaderFilters ? (<IncentiveFilterGroup ariaLabel={filterGroupAriaLabel} filters={dropdownFilters} showReset={hasActiveDropdownFilters} onReset={resetDropdownFilters} className="w-full 2xl:w-auto"/>) : null}
          {canCreate ? (<div className="flex w-full items-center gap-2.5 sm:w-auto">
              <Magnetic className="fy-primary w-full sm:w-auto" onClick={() => onDialog("incentive")}>
                <Plus className="h-5 w-5"/>
                New Incentive
              </Magnetic>
              {showAdminExport ? <div className="hidden lg:block"><AdminExportMenu incentiveIds={exportIncentiveIds} selectedCount={exportSelectedCount} onExport={onExport}/></div> : null}
            </div>) : null}
        </>) : null}
      </ViewHead>

      {showAdminExport ? <MobileAdminExportMenu incentiveIds={exportIncentiveIds} selectedCount={exportSelectedCount} onExport={onExport} accent={accent} dark={dark}/> : null}

      {hasDropdownFilters && !inlineHeaderFilters ? (<motion.div variants={fileV} className="mb-3.5 px-1 sm:px-0">
          <IncentiveFilterGroup ariaLabel={filterGroupAriaLabel} filters={dropdownFilters} showReset={hasActiveDropdownFilters} onReset={resetDropdownFilters} align="start"/>
        </motion.div>) : null}

      {isSelectMode ? (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: E_OUT }} role="region" aria-label="Selected incentives" className="sticky top-2 z-20 mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-[16px] border border-[color-mix(in_srgb,var(--fy-600)_32%,transparent)] bg-[var(--fy-soft)] px-3.5 py-2.5 shadow-[var(--fy-shadow)] sm:px-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[var(--fy-text)]">
              <Check className="size-4" strokeWidth={2.4}/>
              {validSelectedIds.length} selected
            </span>
            {showAdminExport ? (
              !allShownSelected && shown.length > 0 ? (
                <button type="button" onClick={selectAllShown} className="fy-focus rounded-md bg-card/85 px-2.5 py-1 text-[11.5px] font-medium text-foreground transition-colors hover:bg-card">
                  Select all ({shown.length})
                </button>
              ) : null
            ) : scheduledShown.length > validSelectedIds.length ? (
              <button type="button" onClick={() => setSelectedIds(scheduledShown.map((item) => item.id))} className="fy-focus rounded-md bg-card/85 px-2.5 py-1 text-[11.5px] font-medium text-foreground transition-colors hover:bg-card">
                Select all ({scheduledShown.length})
              </button>
            ) : null}
            <button type="button" onClick={() => setSelectedIds([])} className="fy-focus inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11.5px] font-medium text-muted-foreground transition-colors hover:bg-card/70 hover:text-foreground">
              <X className="size-3.5"/>
              Cancel
            </button>
          </div>
          {selectedScheduledIds.length > 0 ? (
            <button type="button" disabled={dispatchingNow} onClick={handleBulkSendImmediately} className="fy-primary fy-focus inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[12.5px] font-semibold shadow-sm transition-opacity disabled:opacity-60">
              <Send className="size-3.5" strokeWidth={2.1}/>
              {dispatchingNow ? "Sending…" : `Send Immediately (${selectedScheduledIds.length})`}
            </button>
          ) : null}
        </motion.div>
      ) : null}

      <Card label="Incentive payouts" className="!p-0 flex flex-col overflow-hidden border border-border/80">
        {/* Mobile card list */}
        <div className="divide-y divide-border/70 md:hidden">
          {paged.map((item, idx) => {
            const rowNum = startIdx + idx + 1;
            const recipientName = item.recipient || "Member";
            const isRowScheduled = isScheduledIncentive(item);
            const isRowSelectableMobile = showAdminExport || (canCreate && isRowScheduled);
            const isRowSelected = selectedIdSet.has(item.id);
            const statusMeta = getDisplayStatusMeta(item);
            return (<div key={item.id} role="button" tabIndex={0} aria-label={`Open details for ${recipientName}, ${item.clientName || "client"}`} aria-pressed={isSelectMode && isRowSelectableMobile ? isRowSelected : undefined} {...getMobileLongPressProps(item, isRowScheduled)} onClick={() => handleMobileRowActivate(item, isRowScheduled)} onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleMobileRowActivate(item, isRowScheduled);
                }
            }} className={`cursor-pointer space-y-2 p-3.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--fy-600)] ${isRowSelectableMobile ? "select-none [-webkit-touch-callout:none]" : ""} ${isRowSelected ? "bg-[var(--fy-soft)]/55 ring-1 ring-inset ring-[var(--fy-600)]/45" : isSelectMode && !isRowSelectableMobile ? "opacity-50" : "active:bg-muted/60 hover:bg-muted/40 focus-visible:bg-muted/50"}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    {isSelectMode && isRowSelectableMobile ? (
                      <span aria-hidden="true" className={`grid size-4.5 flex-none place-items-center rounded-full border transition-colors ${isRowSelected ? "border-[var(--fy-600)] bg-[var(--fy-600)] text-white" : "border-muted-foreground/45 bg-card"}`}>
                        {isRowSelected ? <Check className="size-3" strokeWidth={2.8}/> : null}
                      </span>
                    ) : null}
                    <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                      #{String(rowNum).padStart(2, "0")}
                    </span>
                    <span className="truncate text-[14.5px] font-semibold text-foreground">
                      <Highlight text={item.clientName || recipientName} q={q}/>
                    </span>
                  </div>
                  <span className={`inline-flex flex-none items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.cls}`}>
                    {statusMeta.label}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="min-w-0 truncate text-[12px] font-medium text-foreground/90">
                      <Highlight text={recipientName} q={q}/>
                    </span>
                    <span className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium ${getIncentiveTypeBadgeClass(item.incentiveType || "Fresh - Own")}`}>
                      <Highlight text={item.incentiveType || "Fresh - Own"} q={q}/>
                    </span>
                  </div>
                  <span className="shrink-0 tabular-nums">{formatDisplayDate(item.disbursedDate || "")}</span>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl bg-muted/45 px-3 py-2">
                  <div className={hasActions ? "grid min-w-0 flex-1 grid-cols-2 gap-3" : "flex min-w-0 flex-1 items-center justify-between gap-3"}>
                    <div className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-[0.04em] text-muted-foreground">Principal</span>
                      <span className="block truncate text-[13px] font-medium tabular-nums text-foreground">{formatINR(item.disbursedAmount ?? 0)}</span>
                    </div>
                    <div className={hasActions ? "min-w-0" : "min-w-0 text-right"}>
                      <span className="block text-[10px] uppercase tracking-[0.04em] text-[var(--fy-text)]">Net Reward</span>
                      <span className="block truncate text-[13.5px] font-semibold tabular-nums text-[var(--fy-text)]">{formatINR(item.rewardAmount ?? 0)}</span>
                    </div>
                  </div>
                  {hasActions ? (<div className="flex flex-none items-center gap-1">
                      {canEdit && isRowScheduled ? (<button type="button" onClick={(e) => {
                            e.stopPropagation();
                            onEdit?.(item);
                        }} onKeyDown={(e) => e.stopPropagation()} aria-label={`Edit scheduled incentive for ${item.clientName || recipientName}`} className="fy-focus grid size-9 place-items-center rounded-lg border border-border/70 bg-card text-muted-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)]">
                          <Pencil className="size-3.5" strokeWidth={1.9}/>
                        </button>) : null}
                      {canDelete ? (<button type="button" onClick={(e) => {
                            e.stopPropagation();
                            onDelete?.(item);
                        }} onKeyDown={(e) => e.stopPropagation()} aria-label={`Delete incentive for ${item.clientName || recipientName}`} className="fy-focus grid size-9 place-items-center rounded-lg border border-border/70 bg-card text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]">
                          <Trash2 className="size-3.5" strokeWidth={1.9}/>
                        </button>) : null}
                    </div>) : null}
                </div>
              </div>);
        })}
          {shown.length === 0 ? (<div className="px-4 py-14 text-center">
              <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                  <Search className="size-4"/>
                </span>
                <p className="text-sm font-medium text-foreground">
                  {q
                    ? "No incentives match your search"
                    : hasActiveDropdownFilters
                      ? "No incentives match selected filters"
                      : "No incentives available"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {q
                    ? "Try clearing or updating the search query above."
                    : hasActiveDropdownFilters
                      ? "Try changing or resetting the filters above."
                      : "Incentives assigned to your account will appear here."}
                </p>
              </div>
            </div>) : null}
        </div>

        {/* Tablet & Monitor table */}
        <div className="hidden md:flex md:flex-1 md:flex-col">
        <Table stable className={`${showPartnerColumn ? (showAdminExport ? "min-w-[1112px]" : "min-w-[1080px]") : (showAdminExport ? "min-w-[992px]" : "min-w-[960px]")} text-left`}>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {showAdminExport ? (<TableHead className="w-11 pl-6 pr-2">
                  <TableSelectionCheckbox disabled={shown.length === 0} checked={allShownSelected} indeterminate={someShownSelected} onClick={toggleAllShown} label={allShownSelected ? "Deselect all incentives across all pages" : `Select all ${shown.length} incentives across all pages`} title={allShownSelected ? "Deselect all pages" : `Select all (${shown.length}) across all pages`}/>
                </TableHead>) : null}
              <TableHead className={showAdminExport ? "w-14 pl-2 pr-4" : "w-16 pl-6 pr-4"}>#</TableHead>
              <TableHead>Recipient</TableHead>
              <TableHead>Client Name</TableHead>
              {showPartnerColumn ? <TableHead>Partner</TableHead> : null}
              <TableHead>Disbursed Date</TableHead>
              <TableHead>Incentive Type</TableHead>
              <TableHead>Company</TableHead>
              <TableHead className="text-right">Principal (₹)</TableHead>
              <TableHead className="text-right">Net Reward</TableHead>
              <TableHead className={hasActions ? "text-center" : "pr-6 text-center"}>Status</TableHead>
              {hasActions ? <TableHead className="w-24 pr-6 text-right">Actions</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.map((item, idx) => {
            const rowNum = startIdx + idx + 1;
            const allocs = item.allocations ?? [];
            const primaryCompany = allocs[0]?.company ?? "—";
            const extraShares = Math.max(0, allocs.length - 1);
            const recipientName = item.recipient || "Member";
            const isRowScheduled = isScheduledIncentive(item);
            const isRowSelected = selectedIdSet.has(item.id);
            const statusMeta = getDisplayStatusMeta(item);
            return (<TableRow key={item.id} tabIndex={0} role="button" aria-label={`Open details for ${recipientName}, ${item.clientName || "client"}`} aria-selected={showAdminExport ? isRowSelected : undefined} onClick={() => handleDesktopRowActivate(item)} onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleDesktopRowActivate(item);
                }
            }} className={`cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--fy-600)] ${isRowSelected ? "bg-[var(--fy-soft)]/55 hover:bg-[var(--fy-soft)]/70" : "hover:bg-muted/55 focus-visible:bg-muted/60"}`}>
                  {showAdminExport ? (<TableCell className="w-11 pl-6 pr-2" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                      <TableSelectionCheckbox checked={isRowSelected} onClick={() => toggleSelectedId(item.id)} label={`${isRowSelected ? "Deselect" : "Select"} row ${String(rowNum).padStart(2, "0")}, ${item.clientName || recipientName}`}/>
                    </TableCell>) : null}
                  <TableCell className={showAdminExport ? "pl-2 pr-4 text-[13px] tabular-nums text-muted-foreground" : "pl-6 pr-4 text-[13px] tabular-nums text-muted-foreground"}>
                    <span>{String(rowNum).padStart(2, "0")}</span>
                  </TableCell>
                  <TableCell className="font-semibold text-foreground">
                    <Highlight text={recipientName} q={q}/>
                  </TableCell>
                  <TableCell className="text-foreground/90">
                    <Highlight text={item.clientName || "—"} q={q}/>
                  </TableCell>
                  {showPartnerColumn ? (<TableCell className="text-foreground/90">
                    <Highlight text={item.partner || "—"} q={q}/>
                  </TableCell>) : null}
                  <TableCell className="text-muted-foreground">
                    {formatDisplayDate(item.disbursedDate || "")}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <span className="text-foreground/90">
                        <Highlight text={item.incentiveType || "Fresh - Own"} q={q}/>
                      </span>
                      {item.dailyIntMonth ? (<span className="text-[12px] text-muted-foreground">
                          {item.dailyIntMonth}
                        </span>) : null}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="truncate text-foreground/90">
                        <Highlight text={primaryCompany} q={q}/>
                      </span>
                      {extraShares > 0 ? (<span title={allocs.map((a) => `${a.company}: ${formatINR(a.principal ?? 0)}`).join(", ")} className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          +{extraShares}
                        </span>) : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums text-foreground">{formatINR(item.disbursedAmount ?? 0)}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums text-[var(--fy-text)]">{formatINR(item.rewardAmount ?? 0)}</TableCell>
                  <TableCell className={hasActions ? "text-center" : "pr-6 text-center"}>
                    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-0.5 text-[11.5px] font-medium ${statusMeta.cls}`}>
                      {statusMeta.label}
                    </span>
                  </TableCell>
                  {hasActions ? (<TableCell className="pr-6 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        {canEdit && isRowScheduled ? (<button type="button" onClick={(e) => {
                            e.stopPropagation();
                            onEdit?.(item);
                        }} onKeyDown={(e) => e.stopPropagation()} aria-label={`Edit scheduled incentive for ${item.clientName || recipientName}`} title="Edit scheduled incentive" className="fy-focus grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)]">
                            <Pencil className="size-3.5" strokeWidth={1.9}/>
                          </button>) : null}
                        {canDelete ? (<button type="button" onClick={(e) => {
                            e.stopPropagation();
                            onDelete?.(item);
                        }} onKeyDown={(e) => e.stopPropagation()} aria-label={`Delete incentive for ${item.clientName || recipientName}`} title="Delete incentive" className="fy-focus grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]">
                            <Trash2 className="size-3.5" strokeWidth={1.9}/>
                          </button>) : null}
                      </div>
                    </TableCell>) : null}
                </TableRow>);
        })}
            {shown.length === 0 ? (<TableRow data-empty="true" className="h-[560px] hover:bg-transparent">
                <TableCell colSpan={emptyColSpan} className="h-[560px] py-12 text-center align-middle whitespace-normal">
                  <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                    <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                      <Search className="size-4"/>
                    </span>
                    <p className="text-sm font-medium text-foreground">
                      {q
                        ? "No incentives match your search"
                        : hasActiveDropdownFilters
                          ? "No incentives match selected filters"
                          : "No incentives available"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {q
                        ? "Try clearing or updating the search query above."
                        : hasActiveDropdownFilters
                          ? "Try changing or resetting the filters above."
                          : "Incentives assigned to your account will appear here."}
                    </p>
                  </div>
                </TableCell>
              </TableRow>) : null}
          </TableBody>
        </Table>
        </div>
        <TablePagination page={safePage} totalItems={shown.length} onPageChange={setPage}/>
      </Card>
    </>);
}

/* --------------------------------------------------------------- users view */

function UsersView({ q, users, currentUserId, onDialog, onView, onEdit, onDelete, }) {
    const [page, setPage] = useState(1);
    const [prevQ, setPrevQ] = useState(q);
    if (prevQ !== q) {
        setPrevQ(q);
        setPage(1);
    }

    const shown = users.filter((m) => {
        if (q && !`${m.name} ${m.empCode ?? ""} ${m.email ?? ""} ${m.role ?? ""} ${m.task}`.toLowerCase().includes(q))
            return false;
        return true;
    }).sort((a, b) =>
        formatLeadingCaps(a.name).localeCompare(formatLeadingCaps(b.name), undefined, {
            sensitivity: "base",
        })
    );
    const totalPages = Math.max(1, Math.ceil(shown.length / TABLE_PAGE_SIZE));
    const safePage = Math.min(page, totalPages);
    const startIdx = (safePage - 1) * TABLE_PAGE_SIZE;
    const paged = shown.slice(startIdx, startIdx + TABLE_PAGE_SIZE);

    const mobileAddUserAction = (<Magnetic size="sm" className="fy-primary !px-3.5 !text-[12.5px]" onClick={() => onDialog("user")}>
        <UserPlus className="h-4 w-4"/>
        Add User
      </Magnetic>);

    return (<>
      <ViewHead title="Users" sub="Workspace members and added teammates." id="fy-h-users" mobileAction={mobileAddUserAction} hideChildrenOnMobile>
        <Magnetic className="fy-primary w-full sm:w-auto" onClick={() => onDialog("user")}>
          <UserPlus className="h-5 w-5"/>
          Add User
        </Magnetic>
      </ViewHead>

      <Card label="Workspace users" className="!p-0 flex flex-col overflow-hidden border border-border/80">
        {/* Mobile card list */}
        <div className="divide-y divide-border/70 sm:hidden">
          {paged.map((m, idx) => {
            const rowNum = startIdx + idx + 1;
            const isSelf = Boolean(currentUserId && m.id === currentUserId);
            return (<div key={m.id} role="button" tabIndex={0} aria-label={`View details for ${formatLeadingCaps(m.name)}`} onClick={() => onView?.(m)} onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onView?.(m);
                }
            }} className="flex cursor-pointer items-start justify-between gap-3 p-3.5 transition-colors hover:bg-muted/40 active:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--fy-600)] focus-visible:bg-muted/50">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                      #{String(rowNum).padStart(2, "0")}
                    </span>
                    <span className="truncate text-[14.5px] font-semibold text-foreground">
                      <Highlight text={formatLeadingCaps(m.name)} q={q}/>
                    </span>
                    {isSelf ? (<span className="rounded-full bg-[var(--fy-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--fy-text)]">
                        You
                      </span>) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {m.role ? (<RoleBadge role={m.role}>
                        <Highlight text={m.role} q={q}/>
                      </RoleBadge>) : null}
                    <span className="font-mono text-[12px] font-medium tabular-nums text-foreground/85">
                      {m.empCode ? <Highlight text={m.empCode} q={q}/> : "—"}
                    </span>
                  </div>
                  <p className="truncate text-[12px] text-muted-foreground">
                    {m.email ? <Highlight text={m.email} q={q}/> : "—"}
                  </p>
                </div>
                <div className="flex flex-none items-center gap-1">
                  <button type="button" onClick={(e) => {
                e.stopPropagation();
                onEdit(m);
            }} onKeyDown={(e) => e.stopPropagation()} aria-label={`Edit ${m.name}`} className="fy-focus grid size-9 place-items-center rounded-lg border border-border/70 bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                    <Pencil className="size-3.5" strokeWidth={1.9}/>
                  </button>
                  <button type="button" disabled={isSelf} onClick={(e) => {
                e.stopPropagation();
                onDelete(m);
            }} onKeyDown={(e) => e.stopPropagation()} aria-label={isSelf ? `Cannot delete active user ${m.name}` : `Delete ${m.name}`} className="fy-focus grid size-9 place-items-center rounded-lg border border-border/70 bg-card text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)] disabled:pointer-events-none disabled:opacity-35">
                    <Trash2 className="size-3.5" strokeWidth={1.9}/>
                  </button>
                </div>
              </div>);
        })}
          {shown.length === 0 ? (<div className="px-4 py-14 text-center">
              <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                  <Users className="size-4"/>
                </span>
                <p className="text-sm font-medium text-foreground">
                  {q ? "No users match your search" : "No users added yet"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {q ? "Try adjusting your search query above." : "Click Add User to create a workspace account."}
                </p>
              </div>
            </div>) : null}
        </div>

        {/* Tablet & Monitor table */}
        <div className="hidden sm:flex sm:flex-1 sm:flex-col">
        <Table stable className="min-w-[740px] text-left">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-16 pl-6 pr-4">#</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Emp Code</TableHead>
              <TableHead>Email ID</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="w-24 pr-6 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {paged.map((m, idx) => {
            const rowNum = startIdx + idx + 1;
            const isSelf = Boolean(currentUserId && m.id === currentUserId);
            return (<TableRow key={m.id} tabIndex={0} role="button" aria-label={`View details for ${formatLeadingCaps(m.name)}`} onClick={() => onView?.(m)} onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onView?.(m);
                }
            }} className="cursor-pointer transition-colors hover:bg-muted/55 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--fy-600)] focus-visible:bg-muted/60">
                <TableCell className="pl-6 pr-4 text-[13px] tabular-nums text-muted-foreground">
                  {String(rowNum).padStart(2, "0")}
                </TableCell>
                <TableCell className="font-semibold text-foreground">
                  <div className="flex items-center gap-2">
                    <Highlight text={formatLeadingCaps(m.name)} q={q}/>
                    {isSelf ? (<span className="rounded-full bg-[var(--fy-soft)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--fy-text)]">
                        You
                      </span>) : null}
                  </div>
                </TableCell>
                <TableCell className="font-mono text-[13px] font-medium tabular-nums text-foreground">
                  {m.empCode ? <Highlight text={m.empCode} q={q}/> : <span className="font-sans text-muted-foreground">—</span>}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {m.email ? <Highlight text={m.email} q={q}/> : "—"}
                </TableCell>
                <TableCell>
                  {m.role ? (<RoleBadge role={m.role}>
                      <Highlight text={m.role} q={q}/>
                    </RoleBadge>) : (<span className="text-muted-foreground">—</span>)}
                </TableCell>
                <TableCell className="pr-6 text-right">
                  <div className="inline-flex items-center justify-end gap-1">
                    <button type="button" onClick={(e) => {
                e.stopPropagation();
                onEdit(m);
            }} onKeyDown={(e) => e.stopPropagation()} aria-label={`Edit ${m.name}`} title="Edit user" className="fy-focus grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">
                      <Pencil className="size-3.5" strokeWidth={1.9}/>
                    </button>
                    <button type="button" disabled={isSelf} onClick={(e) => {
                e.stopPropagation();
                onDelete(m);
            }} onKeyDown={(e) => e.stopPropagation()} aria-label={isSelf ? `Cannot delete active user ${m.name}` : `Delete ${m.name}`} title={isSelf ? "Active signed-in user" : "Delete user"} className="fy-focus grid size-8 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)] disabled:pointer-events-none disabled:opacity-35">
                      <Trash2 className="size-3.5" strokeWidth={1.9}/>
                    </button>
                  </div>
                </TableCell>
              </TableRow>);
        })}
            {shown.length === 0 ? (<TableRow data-empty="true" className="h-[560px] hover:bg-transparent">
                <TableCell colSpan={6} className="h-[560px] py-12 text-center align-middle whitespace-normal">
                  <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                    <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                      <Users className="size-4"/>
                    </span>
                    <p className="text-sm font-medium text-foreground">
                      {q ? "No users match your search" : "No users added yet"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {q ? "Try adjusting your search query above." : "Click Add User to create a workspace account."}
                    </p>
                  </div>
                </TableCell>
              </TableRow>) : null}
          </TableBody>
        </Table>
        </div>
        <TablePagination page={safePage} totalItems={shown.length} onPageChange={setPage}/>
      </Card>
    </>);
}

/* ----------------------------------------------------------- settings view */

function AdminSettingsView({ workspaceName, settings, onUpdateSettings }) {
    const id = useId();
    const rawMode = settings?.verifierDispatchMode ?? VERIFIER_DISPATCH_MODES.IMMEDIATELY;
    const mode = VERIFIER_DISPATCH_OPTIONS.some((opt) => opt.value === rawMode)
        ? rawMode
        : VERIFIER_DISPATCH_MODES.IMMEDIATELY;
    const dispatchDay = settings?.verifierDispatchDate
        ? Number(settings.verifierDispatchDate.slice(-2))
        : settings?.verifierDispatchDay ?? 1;
    const activeOption = VERIFIER_DISPATCH_OPTIONS.find((opt) => opt.value === mode) ?? VERIFIER_DISPATCH_OPTIONS[0];

    const dispatchOptionVisuals = {
        [VERIFIER_DISPATCH_MODES.IMMEDIATELY]: {
            dot: "bg-[var(--fy-600)]",
        },
        [VERIFIER_DISPATCH_MODES.AFTER_20_DAYS]: {
            dot: "bg-[var(--fy-amber)]",
        },
        [VERIFIER_DISPATCH_MODES.MONTHWISE]: {
            dot: "bg-[#0f766e] dark:bg-[#5eead4]",
        },
    };

    return (<>
      <ViewHead title="Settings" sub={`Configure workflow automation and dispatch rules for ${workspaceName}.`} id="fy-h-settings"/>

      <div className="grid gap-4">
        <Card label="Verifier request dispatch" className="border border-border/80">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border/70 pb-4">
            <div className="flex items-start gap-3.5">
              <span className="grid size-10 flex-none place-items-center rounded-xl border border-[color-mix(in_srgb,var(--fy-600)_24%,transparent)] bg-[var(--fy-soft)] text-[var(--fy-text)]">
                <Clock3 className="size-4.5" strokeWidth={1.9}/>
              </span>
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-foreground">
                  Verifier Request Dispatch
                </h2>
                <p className="mt-0.5 text-[13px] text-muted-foreground">
                  Choose when incentives created via <span className="font-medium text-foreground">Save</span> are sent to the Verifier.
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--fy-600)_28%,transparent)] bg-[var(--fy-soft)] px-3 py-1 text-[11.5px] font-semibold text-[var(--fy-text)]">
              <span aria-hidden="true" className={`size-1.5 rounded-full ${dispatchOptionVisuals[mode]?.dot ?? "bg-[var(--fy-600)]"}`}/>
              Active: {activeOption.label}
            </span>
          </div>

          <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] lg:items-start">
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-dispatch-mode`} className="text-[12.5px] font-medium text-foreground/85">
                Send Request to Verifier
              </Label>
              <FySelect id={`${id}-dispatch-mode`} variant="modern" value={mode} onValueChange={(nextMode) => {
            if (nextMode && nextMode !== mode) {
                onUpdateSettings({ verifierDispatchMode: nextMode });
            }
        }} leading={<Clock3 className="size-4 flex-none text-muted-foreground/75" strokeWidth={1.8}/>} options={VERIFIER_DISPATCH_OPTIONS.map((opt) => ({
            value: opt.value,
            label: opt.label,
            dot: dispatchOptionVisuals[opt.value]?.dot,
        }))}/>
              <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">
                {activeOption.desc}
              </p>
            </div>

            {mode === VERIFIER_DISPATCH_MODES.MONTHWISE ? (<div className="grid gap-1.5 lg:max-w-[380px]">
                <Label htmlFor={`${id}-dispatch-day`} className="text-[12.5px] font-medium text-foreground/85">
                  Select monthly dispatch day
                </Label>
                <FySelect
                  id={`${id}-dispatch-day`}
                  variant="modern"
                  popupClassName="fy-scroll max-h-56 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[color-mix(in_srgb,var(--fy-hatch)_65%,transparent)] [&::-webkit-scrollbar-track]:bg-transparent"
                  value={String(dispatchDay)}
                  onValueChange={(nextDay) => {
                      const parsedDay = Number(nextDay);
                      if (Number.isInteger(parsedDay) && parsedDay >= 1 && parsedDay <= 31) {
                          onUpdateSettings({
                              verifierDispatchDay: parsedDay,
                              verifierDispatchDate: "",
                          });
                      }
                  }}
                  options={Array.from({ length: 31 }, (_, index) => {
                      const day = index + 1;
                      const suffix = day % 100 >= 11 && day % 100 <= 13
                          ? "th"
                          : ({ 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th");
                      return { value: String(day), label: `${day}${suffix}` };
                  })}
                />
              </div>) : null}
          </div>
        </Card>
      </div>
    </>);
}

/* ------------------------------------------------------------------ dialog */

function FyDatePicker({ id, value, onChange, min, placeholder = "Pick a date", open: controlledOpen, onOpenChange, }) {
    const portalRef = useContext(PortalContext);
    const [internalOpen, setInternalOpen] = useState(false);
    const open = controlledOpen ?? internalOpen;
    const setOpen = (nextOpen) => {
        if (controlledOpen === undefined)
            setInternalOpen(nextOpen);
        onOpenChange?.(nextOpen);
    };
    const selected = useMemo(() => {
        if (!value)
            return undefined;
        const d = parseIso(value);
        return Number.isNaN(d.getTime()) ? undefined : d;
    }, [value]);
    const minDate = useMemo(() => {
        if (!min)
            return undefined;
        const d = new Date(`${min}T00:00:00`);
        return Number.isNaN(d.getTime()) ? undefined : d;
    }, [min]);

    return (<Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger id={id} type="button" className="flex h-10 w-full items-center justify-between gap-2 rounded-lg border border-input bg-card px-3 text-left text-[13.5px] font-medium text-foreground shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] outline-none transition-[border-color,box-shadow] hover:border-[color-mix(in_srgb,var(--foreground)_20%,var(--border))] focus-visible:border-[var(--fy-600)] focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)]">
        <span className="flex min-w-0 items-center gap-2">
          <CalendarDays className="size-4 flex-none text-muted-foreground/75" strokeWidth={1.75}/>
          <span className={selected ? "truncate tabular-nums text-foreground" : "truncate font-normal text-muted-foreground/75"}>
            {selected ? format(selected, "dd-MM-yyyy") : placeholder}
          </span>
        </span>
      </PopoverTrigger>
      <PopoverContent container={portalRef} align="start" sideOffset={4} className="w-auto gap-1.5 rounded-xl p-2">
        <Calendar mode="single" selected={selected} defaultMonth={selected} disabled={minDate ? { before: minDate } : undefined} onSelect={(date) => {
            if (!date)
                return;
            onChange(iso(date));
            setOpen(false);
        }} className="bg-transparent p-0 [--cell-radius:8px] [--cell-size:--spacing(7)]" classNames={{
            caption_label: "text-[13px] font-semibold select-none",
            today: "rounded-(--cell-radius) bg-[var(--fy-soft)] text-[var(--fy-text)] font-semibold",
            weekday: "flex-1 text-[10.5px] font-semibold uppercase tracking-[0.04em] text-[var(--fy-faint)] select-none",
        }}/>
        <div className="flex items-center justify-between border-t border-border pt-1.5">
          <button type="button" onClick={() => {
            onChange(iso(noon()));
            setOpen(false);
        }} className="fy-focus rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--fy-text)] hover:bg-[var(--fy-soft)]">
            Today
          </button>
          <button type="button" onClick={() => setOpen(false)} className="fy-focus rounded-full px-2.5 py-0.5 text-[11.5px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground">
            Close
          </button>
        </div>
      </PopoverContent>
    </Popover>);
}

const formatIndianNumberInput = (raw) => {
    const cleaned = String(raw ?? "").replace(/[^\d.]/g, "");
    if (!cleaned)
        return "";
    const dotIdx = cleaned.indexOf(".");
    const hasDot = dotIdx >= 0;
    let intPart = hasDot ? cleaned.slice(0, dotIdx) : cleaned;
    const decPart = hasDot ? cleaned.slice(dotIdx + 1).replace(/\./g, "").slice(0, 2) : "";
    if (intPart.length > 1) {
        intPart = intPart.replace(/^0+(?=\d)/, "");
    }
    const formattedInt = intPart.length > 3
        ? `${intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",")},${intPart.slice(-3)}`
        : intPart;
    if (!hasDot)
        return formattedInt;
    return `${formattedInt || "0"}.${decPart}`;
};

const parseIndianNumber = (val) => {
    const clean = String(val ?? "").replace(/,/g, "");
    const num = Number.parseFloat(clean);
    return Number.isFinite(num) ? num : NaN;
};

/** Capitalizes the first character and every space-separated word or single-letter initial. */
const formatLeadingCaps = (value) => String(value ?? "").replace(/(^|\s)(\S)/g, (_, lead, ch) => `${lead}${ch.toUpperCase()}`);

/** Applies leading-caps formatting to a controlled text input while preserving caret position. */
const handleLeadingCapsChange = (event, setter) => {
    const el = event.currentTarget;
    const raw = el.value;
    const formatted = formatLeadingCaps(raw);
    const selStart = el.selectionStart;
    const selEnd = el.selectionEnd;
    setter(formatted);
    if (formatted !== raw && selStart !== null && selEnd !== null) {
        window.requestAnimationFrame(() => {
            if (document.activeElement === el) {
                el.setSelectionRange(selStart, selEnd);
            }
        });
    }
};

function IndianCurrencyInput({ value, onValueChange, ...props }) {
    const inputRef = useRef(null);
    const nextCaretDigitsRef = useRef(null);

    useLayoutEffect(() => {
        const digitsTarget = nextCaretDigitsRef.current;
        if (digitsTarget === null || !inputRef.current)
            return;
        nextCaretDigitsRef.current = null;
        const str = String(value ?? "");
        let pos = str.length;
        let seen = 0;
        for (let i = 0; i < str.length; i += 1) {
            if (seen >= digitsTarget) {
                pos = i;
                break;
            }
            if (str[i] !== ",")
                seen += 1;
            if (seen >= digitsTarget) {
                pos = i + 1;
                break;
            }
        }
        if (digitsTarget === 0)
            pos = 0;
        inputRef.current.setSelectionRange(pos, pos);
    }, [value]);

    const countSignificantChars = (text) => (text.match(/[\d.]/g) ?? []).length;

    const handleKeyDown = (e) => {
        if (e.key !== "Backspace")
            return;
        const el = e.currentTarget;
        const pos = el.selectionStart;
        const end = el.selectionEnd;
        const str = String(value ?? "");
        if (pos !== null && pos === end && pos > 1 && str[pos - 1] === ",") {
            e.preventDefault();
            const beforeRemoved = str.slice(0, pos - 2);
            const nextRaw = beforeRemoved + str.slice(pos - 1);
            nextCaretDigitsRef.current = countSignificantChars(beforeRemoved);
            onValueChange(formatIndianNumberInput(nextRaw));
        }
    };

    const handleChange = (e) => {
        const raw = e.target.value;
        const sel = e.target.selectionStart ?? raw.length;
        nextCaretDigitsRef.current = countSignificantChars(raw.slice(0, sel));
        onValueChange(formatIndianNumberInput(raw));
    };

    return (<Input ref={inputRef} type="text" inputMode="decimal" value={value} onKeyDown={handleKeyDown} onChange={handleChange} {...props}/>);
}

const LEGACY_RECIPIENT_PREFIX = "__legacy_recipient__:";
const LEGACY_PARTNER_PREFIX = "__legacy_partner__:";
const OTHER_COMPANY_OPTION = "__other__";

function findMatchedUserOptionValue(options, explicitId, fallbackName) {
    if (explicitId && options.some((opt) => (typeof opt === "string" ? opt === explicitId : opt.id === explicitId)))
        return explicitId;
    const cleanName = String(fallbackName ?? "").trim().toLowerCase();
    if (!cleanName)
        return "";
    const match = options.find((opt) =>
        (typeof opt === "string" ? opt : opt.name ?? "").trim().toLowerCase() === cleanName
    );
    return match ? (typeof match === "string" ? match : match.id) : "";
}

const ALLOCATION_INPUT_CLASS = "w-full min-w-0 bg-transparent text-[13.5px] font-medium text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground/70";

function useModalFocusTrap(boxRef, onClose) {
    useEffect(() => {
        const prev = document.activeElement;
        boxRef.current?.querySelector("input,select,button:not([tabindex='-1'])")?.focus();
        const key = (e) => {
            if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[data-slot=select-content],[data-slot=popover-content]"))
                onClose();
            if (e.key === "Tab" && boxRef.current) {
                const els = [...boxRef.current.querySelectorAll("input:not([disabled]),select:not([disabled]),button:not([disabled]):not([tabindex='-1'])")];
                const first = els[0];
                const last = els[els.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last?.focus();
                }
                else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first?.focus();
                }
            }
        };
        document.addEventListener("keydown", key);
        return () => {
            document.removeEventListener("keydown", key);
            prev?.focus?.();
        };
    }, [boxRef, onClose]);
}

function mapRecordAllocationsToForm(initialRecord) {
    if (Array.isArray(initialRecord?.allocations) && initialRecord.allocations.length > 0) {
        return initialRecord.allocations.map((allocation, index) => {
            const savedCompany = String(allocation.company ?? "").trim();
            const isLockedInitialArdent = initialRecord?.incentiveType === "Ardent" && savedCompany === "ARDENT";
            return {
                id: allocation.id ?? `alloc-${index + 1}`,
                company: savedCompany,
                isOtherCompany: Boolean(savedCompany && !COMPANIES.includes(savedCompany) && !isLockedInitialArdent),
                principal: formatIndianNumberInput(String(allocation.principal ?? "")),
                dailyInterest: allocation.dailyInterest == null ? "" : formatIndianNumberInput(String(allocation.dailyInterest)),
                noOfDays: allocation.noOfDays == null ? "" : String(allocation.noOfDays),
            };
        });
    }
    return [{ id: "alloc-1", company: "", isOtherCompany: false, principal: "", dailyInterest: "", noOfDays: "" }];
}

function evaluateAllocationRows(allocations, incentiveType, baseRatePct) {
    const isDailyInt = incentiveType === DAILY_INT_TYPE;
    const parsedAllocations = allocations.map((a) => {
        const cleanCompany = String(a.company ?? "").trim().replace(/\s+/g, " ");
        const val = parseIndianNumber(a.principal);
        const principal = Number.isFinite(val) && val > 0 ? val : 0;
        const dailyVal = parseIndianNumber(a.dailyInterest);
        const dailyIntNum = Number.isFinite(dailyVal) && dailyVal > 0 ? dailyVal : 0;
        const daysVal = Number.parseInt(a.noOfDays, 10);
        const daysNum = Number.isFinite(daysVal) && daysVal > 0 ? daysVal : 0;
        const tierRate = isDailyInt ? getDailyIntTierRate(dailyIntNum) : baseRatePct;
        const interestTotal = dailyIntNum * daysNum;
        const reward = isDailyInt
            ? computeDailyIntShareReward(dailyIntNum, daysNum)
            : principal * (baseRatePct / 100);
        return { ...a, cleanCompany, principalNum: principal, dailyIntNum, daysNum, tierRate, interestTotal, reward };
    });

    const totalDisbursed = parsedAllocations.reduce((sum, a) => sum + a.principalNum, 0);
    const netReward = Math.round(parsedAllocations.reduce((sum, a) => sum + a.reward, 0) * 100) / 100;
    const totalInterest = parsedAllocations.reduce((sum, a) => sum + (a.dailyIntNum >= 300 && a.daysNum > 0 ? a.interestTotal : 0), 0);
    const activeDailyRates = parsedAllocations
        .filter((a) => a.dailyIntNum >= 300)
        .map((a) => a.tierRate);
    const footerRateLabel = isDailyInt
        ? activeDailyRates.length === 0
            ? "2.5% - 7.5% Int"
            : Math.min(...activeDailyRates) === Math.max(...activeDailyRates)
                ? `${activeDailyRates[0].toFixed(1)}% Int`
                : `${Math.min(...activeDailyRates).toFixed(1)}% - ${Math.max(...activeDailyRates).toFixed(1)}% Int`
        : `${formatRatePctValue(baseRatePct)}%`;
    const effectiveRatePct = isDailyInt
        ? totalInterest > 0
            ? Math.round((netReward / totalInterest) * 10000) / 100
            : 2.5
        : baseRatePct;

    return { parsedAllocations, totalDisbursed, netReward, totalInterest, footerRateLabel, effectiveRatePct };
}

function validateAllocationRows(parsedAllocations, { isDailyInt, id }) {
    const invalidAlloc = parsedAllocations.find((a) => !a.cleanCompany || a.principalNum <= 0);
    if (invalidAlloc) {
        return {
            error: "Select or enter a company name and enter a principal amount greater than ₹0 for every allocation.",
            focusTargetId: !invalidAlloc.cleanCompany && invalidAlloc.isOtherCompany ? `${id}-co-other-${invalidAlloc.id}` : null,
            allocations: null,
        };
    }
    const chosenCompanies = parsedAllocations.map((a) => a.cleanCompany.toLowerCase()).filter(Boolean);
    if (new Set(chosenCompanies).size !== chosenCompanies.length) {
        return { error: "Each share must use a different company.", focusTargetId: null, allocations: null };
    }
    if (isDailyInt) {
        const invalidDailyInt = parsedAllocations.find((a) => a.dailyIntNum < 300 || a.daysNum < 1);
        if (invalidDailyInt) {
            return {
                error: "Enter Daily Interest (min ₹300) and No. of Days (1 or more) for every allocation.",
                focusTargetId: null,
                allocations: null,
            };
        }
    }
    return {
        error: null,
        focusTargetId: null,
        allocations: parsedAllocations.map((a) => ({
            id: a.id,
            company: a.cleanCompany.slice(0, 60),
            principal: a.principalNum,
            ...(isDailyInt ? { dailyInterest: a.dailyIntNum, noOfDays: a.daysNum } : {}),
        })),
    };
}

function CompanyAllocationsSection({ id, allocationsCount, parsedAllocations, isDailyInt, isLockedArdentAlloc, showReward = true, sectionNumber = "02", onAdd, onRemove, onUpdate, onCompanySelectChange }) {
    return (<section aria-labelledby={`${id}-s2`}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:gap-2.5">
        <div className="flex min-w-0 items-center gap-1.5 sm:flex-1 sm:gap-2.5">
          {sectionNumber ? (<span className="inline-flex h-5 shrink-0 items-center rounded-md bg-[var(--fy-soft)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
              {sectionNumber}
            </span>) : (<span className="grid size-6 shrink-0 place-items-center rounded-md bg-[var(--fy-soft)] text-[var(--fy-text)]">
              <Building2 className="size-3.5" strokeWidth={1.9}/>
            </span>)}
          <h3 id={`${id}-s2`} className="whitespace-nowrap text-[12.5px] font-semibold tracking-[-0.01em] text-foreground sm:text-[13px]">
            Company Allocations
          </h3>
          <span className="shrink-0 whitespace-nowrap rounded-md bg-muted px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground sm:px-2">
            {allocationsCount} {allocationsCount === 1 ? "share" : "shares"}
          </span>
          <div aria-hidden="true" className="hidden h-px flex-1 bg-border/80 sm:block"/>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={onAdd} className="h-7.5 shrink-0 gap-1 rounded-lg border-border bg-card px-2 text-[11.5px] font-medium whitespace-nowrap shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] hover:bg-muted/70 sm:h-8 sm:gap-1.5 sm:px-2.5 sm:text-xs">
          <Plus className="size-3.5"/>
          Add share
        </Button>
      </div>

      <div className="grid gap-2.5">
        <AnimatePresence initial={false}>
          {parsedAllocations.map((alloc, idx) => (<motion.div key={alloc.id} layout="position" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8, transition: { duration: 0.16 } }} transition={{ duration: 0.25, ease: E_OUT }} className="rounded-xl border border-border bg-muted/30 p-3.5 transition-colors hover:border-[color-mix(in_srgb,var(--fy-600)_25%,var(--border))]">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-semibold tabular-nums text-muted-foreground">
                    Share {String(idx + 1).padStart(2, "0")}
                  </span>
                  {alloc.company ? (<span className="rounded-md bg-card px-2 py-0.5 text-[11.5px] font-medium text-foreground shadow-[0_0_0_1px_var(--border)]">
                      {alloc.company}
                    </span>) : null}
                </div>
                <div className="flex items-center gap-1.5">
                  {showReward && isDailyInt && alloc.dailyIntNum >= 300 ? (<span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground">
                      {alloc.tierRate.toFixed(1)}% tier
                    </span>) : isDailyInt && alloc.dailyIntNum > 0 && alloc.dailyIntNum < 300 ? (<span className="rounded-md bg-[var(--fy-amber-bg)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--fy-amber)]">
                      Min ₹300
                    </span>) : null}
                  {showReward ? (<span className={`rounded-md px-2 py-0.5 text-[11.5px] font-semibold tabular-nums ${alloc.reward > 0
                  ? "bg-[var(--fy-soft)] text-[var(--fy-text)]"
                  : "bg-muted text-muted-foreground"}`}>
                      +{formatINR(Math.round(alloc.reward * 100) / 100)}
                    </span>) : null}
                  <button type="button" disabled={allocationsCount <= 1 || isLockedArdentAlloc(alloc)} onClick={() => onRemove(alloc.id)} aria-label={`Remove allocation ${idx + 1}`} className="fy-focus inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-card hover:text-[var(--fy-rose)] disabled:cursor-not-allowed disabled:opacity-30">
                    <Trash2 className="size-3.5" strokeWidth={1.85}/>
                  </button>
                </div>
              </div>

              <div className="grid items-start gap-3 sm:grid-cols-[1.2fr_1fr]">
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-co-${alloc.id}`} className="gap-1 text-[12px] font-medium text-muted-foreground">
                    Company Name <span className="text-[var(--fy-rose)]">*</span>
                  </Label>
                  <FySelect id={`${id}-co-${alloc.id}`} value={alloc.isOtherCompany ? OTHER_COMPANY_OPTION : alloc.company} disabled={isLockedArdentAlloc(alloc)} title={isLockedArdentAlloc(alloc) ? "Company is locked to ARDENT for Ardent incentives" : undefined} placeholder="Select Company..." onValueChange={(selected) => onCompanySelectChange(alloc.id, selected)} leading={<Building2 className="size-4 flex-none text-muted-foreground/70" strokeWidth={1.75}/>} options={[
                      ...(isLockedArdentAlloc(alloc) ? [{ value: "ARDENT", label: "ARDENT" }] : []),
                      ...COMPANIES.map((c) => {
                          const isUsedElsewhere = parsedAllocations.some((other) => other.id !== alloc.id && other.cleanCompany.toUpperCase() === c);
                          return {
                              value: c,
                              label: c,
                              disabled: isUsedElsewhere,
                              disabledReason: isUsedElsewhere ? "Already selected" : undefined,
                          };
                      }),
                      { value: OTHER_COMPANY_OPTION, label: "Others" },
                  ]}/>
                  {alloc.isOtherCompany && !isLockedArdentAlloc(alloc) ? (<div className="relative flex h-10 items-center rounded-lg border border-input bg-card px-3 shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] transition-[border-color,box-shadow] hover:border-[color-mix(in_srgb,var(--foreground)_20%,var(--border))] focus-within:border-[var(--fy-600)] focus-within:ring-[3px] focus-within:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)]">
                      <Building2 className="mr-2 size-4 flex-none text-muted-foreground/70" strokeWidth={1.75}/>
                      <input id={`${id}-co-other-${alloc.id}`} type="text" value={alloc.company} maxLength={60} aria-label={`Custom company name for Share ${idx + 1}`} placeholder="Enter company name..." onChange={(e) => onUpdate(alloc.id, { company: e.target.value })} className={ALLOCATION_INPUT_CLASS}/>
                    </div>) : null}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-amt-${alloc.id}`} className="gap-1 text-[12px] font-medium text-muted-foreground">
                    Principal Amount <span className="text-[var(--fy-rose)]">*</span>
                  </Label>
                  <div className="relative flex h-10 items-stretch overflow-hidden rounded-lg border border-input bg-card shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] transition-[border-color,box-shadow] hover:border-[color-mix(in_srgb,var(--foreground)_20%,var(--border))] focus-within:border-[var(--fy-600)] focus-within:ring-[3px] focus-within:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)]">
                    <span aria-hidden="true" className="flex select-none items-center border-r border-border bg-muted/45 px-3 text-[13px] font-semibold text-muted-foreground">
                      ₹
                    </span>
                    <IndianCurrencyInput id={`${id}-amt-${alloc.id}`} placeholder="0" value={alloc.principal} onValueChange={(nextPrincipal) => onUpdate(alloc.id, { principal: nextPrincipal })} className="h-full border-0 bg-transparent px-3 text-[13.5px] font-semibold tabular-nums shadow-none focus-visible:ring-0 dark:bg-transparent"/>
                  </div>
                </div>
              </div>

              <AnimatePresence initial={false}>
                {isDailyInt ? (<motion.div key={`${alloc.id}-daily`} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.22, ease: E_OUT }} className="overflow-hidden">
                    <div className="mt-3 rounded-lg border border-[color-mix(in_srgb,var(--fy-600)_28%,var(--border))] bg-[color-mix(in_srgb,var(--fy-soft)_42%,transparent)] p-3">
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="grid gap-1.5">
                          <Label htmlFor={`${id}-daily-int-${alloc.id}`} className="gap-1 text-[12px] font-medium text-foreground/85">
                            Daily Interest (₹) <span className="text-[var(--fy-rose)]">*</span>
                          </Label>
                          <div className="relative flex h-10 items-stretch overflow-hidden rounded-lg border border-input bg-card shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] transition-[border-color,box-shadow] hover:border-[color-mix(in_srgb,var(--foreground)_20%,var(--border))] focus-within:border-[var(--fy-600)] focus-within:ring-[3px] focus-within:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)]">
                            <span aria-hidden="true" className="flex select-none items-center border-r border-border bg-muted/45 px-3 text-[13px] font-semibold text-muted-foreground">
                              ₹
                            </span>
                            <IndianCurrencyInput id={`${id}-daily-int-${alloc.id}`} placeholder="Min ₹300" value={alloc.dailyInterest} onValueChange={(nextDaily) => onUpdate(alloc.id, { dailyInterest: nextDaily })} className="h-full border-0 bg-transparent px-3 text-[13.5px] font-semibold tabular-nums shadow-none focus-visible:ring-0 dark:bg-transparent"/>
                          </div>
                        </div>

                        <div className="grid gap-1.5">
                          <Label htmlFor={`${id}-days-${alloc.id}`} className="gap-1 text-[12px] font-medium text-foreground/85">
                            No. of Days <span className="text-[var(--fy-rose)]">*</span>
                          </Label>
                          <Input id={`${id}-days-${alloc.id}`} type="number" min="1" step="1" placeholder="e.g. 15, 30" value={alloc.noOfDays} onChange={(e) => onUpdate(alloc.id, { noOfDays: e.target.value })} className="h-10 rounded-lg border border-input bg-card px-3 text-[13.5px] font-medium tabular-nums shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] hover:border-[color-mix(in_srgb,var(--foreground)_20%,var(--border))] focus-visible:border-[var(--fy-600)] focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)] dark:bg-card"/>
                        </div>
                      </div>
                      <p className="mt-2 text-[11px] text-muted-foreground">
                        Price range (min ₹300): ₹300–₹399 → 2.5% · ₹400–₹499 → 5% · ₹500+ → 7.5%
                      </p>
                    </div>
                  </motion.div>) : null}
              </AnimatePresence>
            </motion.div>))}
        </AnimatePresence>
      </div>
    </section>);
}

function VerifierEditDialog({ record, onClose, onSave }) {
    const incentiveType = record?.incentiveType || INCENTIVE_TYPES[0].label;
    const isDailyInt = incentiveType === DAILY_INT_TYPE;
    const isArdent = incentiveType === "Ardent";
    const baseRatePct = record?.ratePct ?? (INCENTIVE_TYPES.find((t) => t.label === incentiveType)?.rate ?? 0.05);

    const [allocations, setAllocations] = useState(() => mapRecordAllocationsToForm(record));
    const [error, setError] = useState(null);
    const [saving, setSaving] = useState(false);
    const boxRef = useRef(null);
    const nextAllocId = useRef(allocations.length + 1);
    const id = useId();

    useModalFocusTrap(boxRef, onClose);

    const { parsedAllocations, totalDisbursed, netReward } = evaluateAllocationRows(allocations, incentiveType, baseRatePct);
    const isLockedArdentAlloc = (alloc) => isArdent && alloc?.company === "ARDENT";

    const addAllocation = () => {
        const num = nextAllocId.current++;
        setAllocations((prev) => [
            ...prev,
            { id: `alloc-${Date.now()}-${num}`, company: "", isOtherCompany: false, principal: "", dailyInterest: "", noOfDays: "" },
        ]);
        setError(null);
    };

    const removeAllocation = (allocId) => {
        if (allocations.length <= 1 || allocations.some((a) => a.id === allocId && isLockedArdentAlloc(a)))
            return;
        setAllocations((prev) => prev.filter((a) => a.id !== allocId));
        setError(null);
    };

    const updateAllocation = (allocId, patch) => {
        const hasCompanyPatch = Object.prototype.hasOwnProperty.call(patch, "company");
        if (hasCompanyPatch && allocations.some((a) => a.id === allocId && isLockedArdentAlloc(a)))
            return;
        setAllocations((prev) => {
            if (hasCompanyPatch && prev.some((a) => a.id === allocId && isLockedArdentAlloc(a)))
                return prev;
            if (patch.isOtherCompany === false && patch.company && prev.some((a) => a.id !== allocId && a.company === patch.company))
                return prev;
            return prev.map((a) => (a.id === allocId ? { ...a, ...patch } : a));
        });
        setError(null);
    };

    const handleCompanySelectChange = (allocId, selectedValue) => {
        if (selectedValue === OTHER_COMPANY_OPTION) {
            updateAllocation(allocId, { isOtherCompany: true, company: "" });
            window.requestAnimationFrame(() => {
                document.getElementById(`${id}-co-other-${allocId}`)?.focus();
            });
            return;
        }
        updateAllocation(allocId, { isOtherCompany: false, company: selectedValue });
    };

    const submitSave = async () => {
        if (saving)
            return;
        const result = validateAllocationRows(parsedAllocations, { isDailyInt, id });
        if (result.error) {
            setError(result.error);
            if (result.focusTargetId) {
                document.getElementById(result.focusTargetId)?.focus();
            }
            return;
        }
        setSaving(true);
        try {
            await onSave(record, { allocations: result.allocations });
        }
        catch (err) {
            setError(err?.message || "Unable to save company allocations.");
        }
        finally {
            setSaving(false);
        }
    };

    const formattedDate = (() => {
        if (!record?.disbursedDate)
            return "—";
        const d = parseIso(record.disbursedDate);
        return Number.isNaN(d.getTime()) ? record.disbursedDate : formatNumericDate(d);
    })();

    return (<motion.div className="fixed inset-0 z-[60] grid place-items-center p-3 sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button type="button" tabIndex={-1} aria-label="Close dialog" className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-[5px]" onClick={onClose}/>
      <motion.form ref={boxRef} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} noValidate onSubmit={(e) => {
            e.preventDefault();
            submitSave();
        }} initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.16 } }} transition={{ duration: 0.28, ease: E_OUT }} className="relative flex max-h-[92dvh] w-full max-w-[700px] xl:max-w-[740px] flex-col overflow-hidden rounded-[22px] border border-border/90 bg-card text-foreground shadow-[0_28px_80px_-20px_rgb(10_18_13/0.42)]">
        <div className="relative border-b border-border px-4 py-4 sm:px-6">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(85%_85%_at_18%_0%,color-mix(in_srgb,var(--fy-400)_16%,transparent),transparent_72%)]"/>
          <div className="relative flex items-center justify-between gap-3 sm:items-start sm:gap-4">
            <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
              <span className="grid size-10.5 flex-none place-items-center rounded-xl border border-[color-mix(in_srgb,var(--fy-600)_24%,transparent)] bg-[var(--fy-soft)] text-[var(--fy-text)]">
                <Pencil className="size-5" strokeWidth={1.85}/>
              </span>
              <div className="min-w-0">
                <h2 id={`${id}-title`} className="truncate text-[17px] font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-[18px] sm:leading-snug">
                  Edit Company Allocations
                </h2>
                <p className="mt-0.5 truncate text-[12px] text-muted-foreground sm:text-[12.5px]">
                  {record?.clientName || "Client"} · {record?.recipient || "Recipient"} · Partner {record?.partner || "—"}
                </p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="fy-focus inline-flex size-8 flex-none items-center justify-center rounded-full bg-muted/65 text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]">
              <X className="size-4" strokeWidth={1.95}/>
            </button>
          </div>
        </div>

        <div className="fy-scroll flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="min-w-0 rounded-xl border border-border/80 bg-muted/40 px-3 py-2.5 sm:px-3.5">
              <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted-foreground sm:text-[11px]">Total Principal</span>
              <span className="mt-0.5 block truncate text-[15px] font-semibold tabular-nums tracking-[-0.02em] text-foreground sm:text-[16px]">
                {formatINR(totalDisbursed)}
              </span>
            </div>
            <div className="min-w-0 rounded-xl border border-border/80 bg-muted/40 px-3 py-2.5 sm:px-3.5">
              <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted-foreground sm:text-[11px]">Disbursed Date</span>
              <span className="mt-0.5 block truncate text-[14px] font-semibold tabular-nums text-foreground sm:text-[15px]">
                {formattedDate}
              </span>
            </div>
            <div className="min-w-0 rounded-xl border border-border/80 bg-muted/40 px-3 py-2.5 sm:px-3.5">
              <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted-foreground sm:text-[11px]">Incentive Type</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[13.5px] font-semibold text-foreground sm:text-[14.5px]">
                <span className={`inline-flex items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-semibold ${getIncentiveTypeBadgeClass(incentiveType)}`}>
                  {incentiveType}
                </span>
                {isDailyInt && record?.dailyIntMonth ? (<span className="text-[11.5px] font-medium text-muted-foreground">{record.dailyIntMonth}</span>) : null}
              </span>
            </div>
            <div className="min-w-0 rounded-xl border border-[color-mix(in_srgb,var(--fy-600)_26%,transparent)] bg-[color-mix(in_srgb,var(--fy-soft)_72%,var(--card))] px-3 py-2.5 sm:px-3.5">
              <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-[var(--fy-text)] sm:text-[11px]">Net Reward</span>
              <span className="mt-0.5 block truncate text-[15px] font-semibold tabular-nums tracking-[-0.02em] text-[var(--fy-text)] sm:text-[16px]">
                {formatINR(netReward)}
              </span>
            </div>
          </div>

          <CompanyAllocationsSection id={id} allocationsCount={allocations.length} parsedAllocations={parsedAllocations} isDailyInt={isDailyInt} isLockedArdentAlloc={isLockedArdentAlloc} showReward={false} sectionNumber={null} onAdd={addAllocation} onRemove={removeAllocation} onUpdate={updateAllocation} onCompanySelectChange={handleCompanySelectChange}/>

          {error ? (<p role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--fy-rose)_28%,transparent)] bg-[var(--fy-rose-bg)] px-3 py-2 text-[12.5px] font-medium text-[var(--fy-rose)]">
              {error}
            </p>) : null}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border bg-muted/30 px-4 py-3.5 sm:px-6">
          <Button type="button" variant="outline" size="lg" disabled={saving} onClick={onClose} className="h-10 flex-1 rounded-lg border-border bg-card px-4 text-[13.5px] font-medium text-foreground hover:bg-muted sm:h-9 sm:flex-none">
            Cancel
          </Button>
          <button type="submit" disabled={saving} className="fy-primary fy-focus inline-flex h-10 flex-[1.3] items-center justify-center gap-1.5 rounded-lg px-4 text-[13.5px] font-medium shadow-[0_1px_2px_0_rgb(13_24_17/0.2)] transition-[filter,transform] active:translate-y-px disabled:opacity-60 sm:h-9 sm:flex-none">
            {saving ? <Loader2 className="size-3.5 animate-spin"/> : <Check className="size-3.5" strokeWidth={2.2}/>}
            Save Changes
          </button>
        </div>
      </motion.form>
    </motion.div>);
}

function IncentiveRecordDialog({ today, people, recipients = [], partners = [], initialRecord = null, dispatchMode = VERIFIER_DISPATCH_MODES.IMMEDIATELY, dispatchDay = 1, onClose, onSave, }) {
    const isEdit = Boolean(initialRecord);
    const isScheduledEdit = initialRecord?.approval?.stage === APPROVAL_STAGES.VERIFIER_SCHEDULED;
    const todayIso = iso(today);
    const defaultMonth = MONTHS[today.getMonth()] ?? "December";
    const legacyRecipient = useMemo(() => {
        if (!initialRecord?.recipient)
            return null;
        const matched = findMatchedUserOptionValue(
            recipients,
            initialRecord?.recipientId ?? initialRecord?.approval?.recipientTarget?.id,
            initialRecord.recipient
        );
        return matched ? null : { id: `${LEGACY_RECIPIENT_PREFIX}${initialRecord.recipient}`, name: initialRecord.recipient };
    }, [recipients, initialRecord]);
    const recipientOptions = useMemo(
        () => (legacyRecipient ? [legacyRecipient, ...recipients] : recipients),
        [legacyRecipient, recipients]
    );
    const legacyPartner = useMemo(() => {
        if (!initialRecord?.partner)
            return null;
        const matched = findMatchedUserOptionValue(
            partners,
            initialRecord?.partnerId ?? initialRecord?.approval?.partnerTarget?.id,
            initialRecord.partner
        );
        return matched ? null : { id: `${LEGACY_PARTNER_PREFIX}${initialRecord.partner}`, name: initialRecord.partner };
    }, [partners, initialRecord]);
    const partnerOptions = useMemo(
        () => (legacyPartner ? [legacyPartner, ...partners] : partners),
        [legacyPartner, partners]
    );
    const [recipientId, setRecipientId] = useState(() =>
        findMatchedUserOptionValue(
            recipients,
            initialRecord?.recipientId ?? initialRecord?.approval?.recipientTarget?.id,
            initialRecord?.recipient
        ) || legacyRecipient?.id || ""
    );
    const [clientName, setClientName] = useState(initialRecord?.clientName ?? "");
    const [disbursedDate, setDisbursedDate] = useState(initialRecord?.disbursedDate ?? todayIso);
    const [incentiveType, setIncentiveType] = useState(initialRecord?.incentiveType ?? INCENTIVE_TYPES[0].label);
    const [partnerId, setPartnerId] = useState(() =>
        findMatchedUserOptionValue(
            partners,
            initialRecord?.partnerId ?? initialRecord?.approval?.partnerTarget?.id,
            initialRecord?.partner
        ) || legacyPartner?.id || ""
    );
    const [dailyIntMonth, setDailyIntMonth] = useState(initialRecord?.dailyIntMonth ?? defaultMonth);
    const [allocations, setAllocations] = useState(() => mapRecordAllocationsToForm(initialRecord));
    const [error, setError] = useState(null);
    const boxRef = useRef(null);
    const nextAllocId = useRef(allocations.length + 1);
    const autoSelectedArdentAllocId = useRef(null);
    const id = useId();

    useModalFocusTrap(boxRef, onClose);

    const isDailyInt = incentiveType === DAILY_INT_TYPE;
    const isArdent = incentiveType === "Ardent";
    const baseRatePct = INCENTIVE_TYPES.find((t) => t.label === incentiveType)?.rate ?? 0.05;

    const { parsedAllocations, totalDisbursed, netReward, footerRateLabel, effectiveRatePct } = evaluateAllocationRows(
        allocations,
        incentiveType,
        baseRatePct
    );

    const addAllocation = () => {
        const num = nextAllocId.current++;
        setAllocations((prev) => [
            ...prev,
            { id: `alloc-${Date.now()}-${num}`, company: "", isOtherCompany: false, principal: "", dailyInterest: "", noOfDays: "" },
        ]);
        setError(null);
    };

    const isLockedArdentAlloc = (alloc) => isArdent && alloc?.company === "ARDENT";

    const removeAllocation = (allocId) => {
        if (allocations.length <= 1)
            return;
        if (allocations.some((a) => a.id === allocId && isLockedArdentAlloc(a)))
            return;
        if (autoSelectedArdentAllocId.current === allocId)
            autoSelectedArdentAllocId.current = null;
        setAllocations((prev) => prev.filter((a) => a.id !== allocId));
        setError(null);
    };

    const updateAllocation = (allocId, patch) => {
        const hasCompanyPatch = Object.prototype.hasOwnProperty.call(patch, "company");
        if (hasCompanyPatch && allocations.some((a) => a.id === allocId && isLockedArdentAlloc(a)))
            return;
        if (hasCompanyPatch && autoSelectedArdentAllocId.current === allocId)
            autoSelectedArdentAllocId.current = null;
        setAllocations((prev) => {
            if (hasCompanyPatch && prev.some((a) => a.id === allocId && isLockedArdentAlloc(a)))
                return prev;
            if (patch.isOtherCompany === false && patch.company && prev.some((a) => a.id !== allocId && a.company === patch.company))
                return prev;
            return prev.map((a) => (a.id === allocId ? { ...a, ...patch } : a));
        });
        setError(null);
    };

    const handleCompanySelectChange = (allocId, selectedValue) => {
        if (selectedValue === OTHER_COMPANY_OPTION) {
            updateAllocation(allocId, { isOtherCompany: true, company: "" });
            window.requestAnimationFrame(() => {
                document.getElementById(`${id}-co-other-${allocId}`)?.focus();
            });
            return;
        }
        updateAllocation(allocId, { isOtherCompany: false, company: selectedValue });
    };

    const handleIncentiveTypeChange = (nextType) => {
        setIncentiveType(nextType);
        if (nextType === "Ardent") {
            if (allocations.some((a) => a.company === "ARDENT")) {
                autoSelectedArdentAllocId.current = null;
            }
            else {
                const emptyIdx = allocations.findIndex((a) => !a.company);
                const targetIdx = allocations.length === 1 || emptyIdx === -1 ? 0 : emptyIdx;
                const targetAlloc = allocations[targetIdx];
                if (targetAlloc) {
                    autoSelectedArdentAllocId.current = targetAlloc.id;
                    setAllocations((prev) => prev.map((a, idx) => (idx === targetIdx ? { ...a, company: "ARDENT", isOtherCompany: false } : a)));
                }
            }
        }
        else if (incentiveType === "Ardent" && autoSelectedArdentAllocId.current) {
            const autoAllocId = autoSelectedArdentAllocId.current;
            autoSelectedArdentAllocId.current = null;
            setAllocations((prev) => prev.map((a) => (a.id === autoAllocId && a.company === "ARDENT" ? { ...a, company: "", isOtherCompany: false } : a)));
        }
        setError(null);
    };

    const submitForm = () => {
        const selectedRecipient = recipientOptions.find((u) => (typeof u === "string" ? u === recipientId : u.id === recipientId));
        const cleanRecipient = (typeof selectedRecipient === "string" ? selectedRecipient : selectedRecipient?.name || "").trim();
        const cleanClient = formatLeadingCaps(clientName.trim().replace(/\s+/g, " "));
        if (!cleanRecipient) {
            setError(recipients.length === 0 ? "No User accounts added yet. Add a user with the User role in Users first." : "Select a recipient.");
            return;
        }
        if (!cleanClient) {
            setError("Enter the client name.");
            boxRef.current?.querySelector("[name=fy-client]")?.focus();
            return;
        }
        if (!disbursedDate) {
            setError("Choose a disbursed date.");
            return;
        }
        const selectedPartner = partnerOptions.find((u) => (typeof u === "string" ? u === partnerId : u.id === partnerId));
        const cleanPartner = (typeof selectedPartner === "string" ? selectedPartner : selectedPartner?.name || "").trim();
        if (!cleanPartner) {
            setError(partners.length === 0 ? "No Partner users added yet. Add a user with the Partner role in Users first." : "Select a partner.");
            return;
        }
        if (isDailyInt && !dailyIntMonth) {
            setError("Select a month for Daily Int.");
            return;
        }
        const allocResult = validateAllocationRows(parsedAllocations, { isDailyInt, id });
        if (allocResult.error) {
            setError(allocResult.error);
            if (allocResult.focusTargetId) {
                document.getElementById(allocResult.focusTargetId)?.focus();
            }
            return;
        }

        const resolvedRecipientId =
            typeof selectedRecipient === "string" || selectedRecipient?.id?.startsWith(LEGACY_RECIPIENT_PREFIX)
                ? null
                : selectedRecipient?.id ?? null;
        const resolvedPartnerId =
            typeof selectedPartner === "string" || selectedPartner?.id?.startsWith(LEGACY_PARTNER_PREFIX)
                ? null
                : selectedPartner?.id ?? null;
        const matched = people.find((p) => (resolvedRecipientId && p.id === resolvedRecipientId) || p.name.toLowerCase() === cleanRecipient.toLowerCase());
        const tint = (typeof selectedRecipient === "object" ? selectedRecipient?.tint : null) ?? matched?.tint ?? TINTS[cleanRecipient.length % TINTS.length];

        onSave({
            ...(initialRecord ? { id: initialRecord.id } : {}),
            recipient: cleanRecipient.slice(0, 60),
            ...(resolvedRecipientId ? { recipientId: resolvedRecipientId } : {}),
            tint,
            clientName: cleanClient.slice(0, 60),
            partner: cleanPartner,
            ...(resolvedPartnerId ? { partnerId: resolvedPartnerId } : {}),
            disbursedDate,
            incentiveType,
            state: initialRecord?.state ?? "pending",
            ...(isDailyInt ? { dailyIntMonth } : {}),
            ratePct: effectiveRatePct,
            allocations: allocResult.allocations,
            disbursedAmount: totalDisbursed,
            rewardAmount: netReward,
        });
    };

    const fieldShell = "relative flex h-10 items-center rounded-xl border border-input bg-card px-3 shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] transition-[border-color,box-shadow] hover:border-[color-mix(in_srgb,var(--foreground)_20%,var(--border))] focus-within:border-[var(--fy-600)] focus-within:ring-[3px] focus-within:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)]";
    const innerInput = ALLOCATION_INPUT_CLASS;

    return (<motion.div className="fixed inset-0 z-[60] grid place-items-center p-3 sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button type="button" tabIndex={-1} aria-label="Close dialog" className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-[5px]" onClick={onClose}/>
      <motion.form ref={boxRef} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} noValidate onSubmit={(e) => {
            e.preventDefault();
            submitForm();
        }} initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.16 } }} transition={{ duration: 0.28, ease: E_OUT }} className="relative flex max-h-[92dvh] w-full max-w-[700px] xl:max-w-[740px] flex-col overflow-hidden rounded-[22px] border border-border/90 bg-card text-foreground shadow-[0_28px_80px_-20px_rgb(10_18_13/0.42)]">
        {/* Ambient Header */}
        <div className="relative border-b border-border px-4 py-4 sm:px-6">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(85%_85%_at_18%_0%,color-mix(in_srgb,var(--fy-400)_16%,transparent),transparent_72%)]"/>
          <div className="relative flex items-center justify-between gap-3 sm:items-start sm:gap-4">
            <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
              <span className="grid size-10.5 flex-none place-items-center rounded-xl border border-[color-mix(in_srgb,var(--fy-600)_24%,transparent)] bg-[var(--fy-soft)] text-[var(--fy-text)]">
                {isEdit ? <Pencil className="size-5" strokeWidth={1.85}/> : <BadgePlus className="size-5" strokeWidth={1.85}/>}
              </span>
              <div className="min-w-0">
                <h2 id={`${id}-title`} className="truncate text-[17px] font-semibold leading-tight tracking-[-0.025em] text-foreground sm:text-[18px] sm:leading-snug">
                  {isEdit ? (isScheduledEdit ? "Edit Scheduled Incentive" : "Edit Incentive Record") : "New Incentive Record"}
                </h2>
                <p className="mt-0.5 hidden text-[12.5px] text-muted-foreground sm:block sm:truncate">
                  {isEdit
                    ? "Update recipient, company allocations, and calculated staff incentive amounts."
                    : "Record disbursed amounts and automatically calculate staff incentives."}
                </p>
              </div>
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="fy-focus inline-flex size-8 flex-none items-center justify-center rounded-full bg-muted/65 text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]">
              <X className="size-4" strokeWidth={1.95}/>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="fy-scroll flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5">
          {/* Live Payout Summary Strip */}
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <div className="min-w-0 rounded-xl border border-border/80 bg-muted/40 px-3 py-2.5 sm:px-3.5">
              <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted-foreground sm:text-[11px]">Total Disbursed</span>
              <span className="mt-0.5 block truncate text-[15px] font-semibold tabular-nums tracking-[-0.02em] text-foreground sm:text-[17px]">
                {formatINR(totalDisbursed)}
              </span>
            </div>
            <div className="min-w-0 rounded-xl border border-border/80 bg-muted/40 px-3 py-2.5 sm:px-3.5">
              <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted-foreground sm:text-[11px]">Applied Tier</span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[14px] font-semibold tabular-nums text-foreground sm:text-[15px]">
                <span>{footerRateLabel}</span>
                <span className="text-[11.5px] font-normal text-muted-foreground sm:text-[12px]">
                  · {allocations.length} {allocations.length === 1 ? "share" : "shares"}
                </span>
              </span>
            </div>
            <div className="col-span-2 min-w-0 rounded-xl border border-[color-mix(in_srgb,var(--fy-600)_26%,transparent)] bg-[color-mix(in_srgb,var(--fy-soft)_72%,var(--card))] px-3.5 py-2.5 sm:col-span-1">
              <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-[var(--fy-text)] sm:text-[11px]">Net Reward</span>
              <span className="mt-0.5 block truncate text-[16px] font-semibold tabular-nums tracking-[-0.02em] text-[var(--fy-text)] sm:text-[17px]">
                {formatINR(netReward)}
              </span>
            </div>
          </div>

          {/* Section 1: Recipient Details */}
          <section aria-labelledby={`${id}-s1`}>
            <div className="mb-3.5 flex items-center gap-2.5">
              <span className="inline-flex h-5 items-center rounded-md bg-[var(--fy-soft)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                01
              </span>
              <h3 id={`${id}-s1`} className="text-[13px] font-semibold tracking-[-0.01em] text-foreground">
                Recipient &amp; Deal Details
              </h3>
              <div aria-hidden="true" className="h-px flex-1 bg-border/80"/>
            </div>

            <div className="grid gap-x-4 gap-y-3.5 sm:grid-cols-2">
              <div className="grid gap-1.5 sm:col-span-2">
                <div className="flex min-h-5 items-center">
                  <Label htmlFor={`${id}-recipient`} className="gap-1 text-[12.5px] font-medium text-foreground/85">
                    Recipient <span className="text-[var(--fy-rose)]">*</span>
                  </Label>
                </div>
                <FySelect id={`${id}-recipient`} value={recipientId} placeholder={recipients.length > 0 ? "Select Recipient..." : "No User accounts added"} emptyText="No User accounts added yet. Add a user with the User role in Users." onValueChange={(nextRecipient) => {
            setRecipientId(nextRecipient);
            setError(null);
        }} leading={<UserRound className="size-4 flex-none text-muted-foreground/70" strokeWidth={1.75}/>} options={recipientOptions.map((r) => typeof r === "string" ? ({ value: r, label: r }) : ({ value: r.id, label: r.name }))}/>
              </div>

              <div className="grid gap-1.5">
                <div className="flex min-h-5 items-center">
                  <Label htmlFor={`${id}-client`} className="gap-1 text-[12.5px] font-medium text-foreground/85">
                    Client Name <span className="text-[var(--fy-rose)]">*</span>
                  </Label>
                </div>
                <div className={fieldShell}>
                  <IdCard className="mr-2 size-4 flex-none text-muted-foreground/70" strokeWidth={1.75}/>
                  <input id={`${id}-client`} name="fy-client" type="text" value={clientName} maxLength={60} placeholder="Client name" onChange={(e) => {
            handleLeadingCapsChange(e, setClientName);
            setError(null);
        }} className={innerInput}/>
                </div>
              </div>

              <div className="grid gap-1.5">
                <div className="flex min-h-5 items-center justify-between gap-2">
                  <label htmlFor={`${id}-date`} className="text-[12.5px] font-medium text-foreground/85">
                    Disbursed Date <span className="text-[var(--fy-rose)]">*</span>
                  </label>
                  <button type="button" onClick={() => {
            setDisbursedDate(todayIso);
            setError(null);
        }} className="fy-focus inline-flex h-5 items-center rounded-md px-1.5 text-[11.5px] font-medium text-[var(--fy-text)] transition-colors hover:bg-[var(--fy-soft)]">
                    Set Today
                  </button>
                </div>
                <FyDatePicker id={`${id}-date`} value={disbursedDate} onChange={(nextDate) => {
            setDisbursedDate(nextDate);
            setError(null);
        }}/>
              </div>

              <div className="grid gap-1.5">
                <div className="flex min-h-5 items-center">
                  <Label htmlFor={`${id}-type`} className="gap-1 text-[12.5px] font-medium text-foreground/85">
                    Incentive Type <span className="text-[var(--fy-rose)]">*</span>
                  </Label>
                </div>
                <FySelect id={`${id}-type`} value={incentiveType} onValueChange={handleIncentiveTypeChange} options={INCENTIVE_TYPES.map((t) => ({
            value: t.label,
            label: t.label,
            dot: t.dot,
        }))}/>
              </div>

              <div className="grid gap-1.5">
                <div className="flex min-h-5 items-center">
                  <Label htmlFor={`${id}-partner`} className="gap-1 text-[12.5px] font-medium text-foreground/85">
                    Partner <span className="text-[var(--fy-rose)]">*</span>
                  </Label>
                </div>
                <FySelect id={`${id}-partner`} value={partnerId} placeholder={partnerOptions.length > 0 ? "Select Partner..." : "No partner users added"} emptyText="No Partner users added yet. Add a user with the Partner role in Users." onValueChange={(nextPartner) => {
            setPartnerId(nextPartner);
            setError(null);
        }} leading={<Users className="size-4 flex-none text-muted-foreground/70" strokeWidth={1.75}/>} options={partnerOptions.map((p) => typeof p === "string" ? ({ value: p, label: p }) : ({ value: p.id, label: p.name }))}/>
              </div>

              <AnimatePresence initial={false}>
                {isDailyInt ? (<motion.div key="daily-int-period" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18, ease: E_OUT }} className="grid gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor={`${id}-month`} className="gap-1 text-[12.5px] font-medium text-foreground/85">
                        Month <span className="text-[var(--fy-rose)]">*</span>
                      </Label>
                      <Badge className="h-5 rounded-md border border-[color-mix(in_srgb,var(--fy-600)_25%,transparent)] bg-[var(--fy-soft)] px-2 text-[11px] font-semibold text-[var(--fy-text)]">
                        Daily Int Period
                      </Badge>
                    </div>
                    <FySelect id={`${id}-month`} value={dailyIntMonth} onValueChange={(m) => {
                setDailyIntMonth(m);
                setError(null);
            }} leading={<CalendarDays className="size-4 flex-none text-[var(--fy-text)]" strokeWidth={1.85}/>} options={MONTHS.map((m) => ({ value: m, label: m }))}/>
                  </motion.div>) : null}
              </AnimatePresence>
            </div>
          </section>

          {/* Section 2: Company Allocations */}
          <CompanyAllocationsSection id={id} allocationsCount={allocations.length} parsedAllocations={parsedAllocations} isDailyInt={isDailyInt} isLockedArdentAlloc={isLockedArdentAlloc} showReward sectionNumber="02" onAdd={addAllocation} onRemove={removeAllocation} onUpdate={updateAllocation} onCompanySelectChange={handleCompanySelectChange}/>

          {error ? (<p role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--fy-rose)_28%,transparent)] bg-[var(--fy-rose-bg)] px-3 py-2 text-[12.5px] font-medium text-[var(--fy-rose)]">
              {error}
            </p>) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-3.5 sm:px-6">
          {(!isEdit || isScheduledEdit) && dispatchMode !== VERIFIER_DISPATCH_MODES.IMMEDIATELY ? (() => {
              const previewReleaseIso = computeVerifierReleaseAt(dispatchMode, disbursedDate || todayIso, dispatchDay);
              const previewIsFuture = Boolean(previewReleaseIso && new Date(previewReleaseIso).getTime() > today.getTime());
              return (<span className="inline-flex items-center gap-1 rounded-full bg-[#e0f2fe] px-2.5 py-0.5 text-[11px] font-medium text-[#0369a1] dark:bg-[#102d40] dark:text-[#7dd3fc]">
                  <Clock3 className="size-3" strokeWidth={2}/>
                  {previewIsFuture
                      ? `Sends to Verifier ${formatScheduledReleaseDate(previewReleaseIso)}`
                      : "Saved as Scheduled · Long press row to send immediately"}
                </span>);
          })() : null}

          <div className="flex w-full shrink-0 flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
            <Button type="button" variant="outline" size="lg" onClick={onClose} className="h-10 flex-1 rounded-lg border-border bg-card px-4 text-[13.5px] font-medium text-foreground hover:bg-muted sm:h-9 sm:flex-none">
              Cancel
            </Button>
            <button type="submit" className="fy-primary fy-focus inline-flex h-10 flex-[1.3] items-center justify-center gap-1.5 rounded-lg px-4 text-[13.5px] font-medium shadow-[0_1px_2px_0_rgb(13_24_17/0.2)] transition-[filter,transform] active:translate-y-px sm:h-9 sm:flex-none">
              <Check className="size-3.5" strokeWidth={2.2}/>
              {initialRecord ? "Save Changes" : "Save"}
            </button>
          </div>
        </div>
      </motion.form>
    </motion.div>);
}

function AddUserDialog({ existingUsers, initialUser = null, onClose, onSave, }) {
    const isEdit = Boolean(initialUser);
    const [name, setName] = useState(() => formatLeadingCaps(initialUser?.name ?? ""));
    const [empCode, setEmpCode] = useState(initialUser?.empCode ?? "");
    const [email, setEmail] = useState(() => (initialUser?.email ?? "").toLowerCase());
    const [role, setRole] = useState(initialUser?.role ?? "");
    const [password, setPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState(null);
    const [fieldErrors, setFieldErrors] = useState({});
    const boxRef = useRef(null);
    const id = useId();

    useEffect(() => {
        const prev = document.activeElement;
        boxRef.current?.querySelector("input,select")?.focus();
        const key = (e) => {
            if (e.key === "Escape" && !e.defaultPrevented && !document.querySelector("[data-slot=select-content],[data-slot=popover-content]"))
                onClose();
            if (e.key === "Tab" && boxRef.current) {
                const els = [...boxRef.current.querySelectorAll("input:not([disabled]),select:not([disabled]),button:not([disabled])")];
                const first = els[0];
                const last = els[els.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last?.focus();
                }
                else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first?.focus();
                }
            }
        };
        document.addEventListener("keydown", key);
        return () => {
            document.removeEventListener("keydown", key);
            prev?.focus?.();
        };
    }, [onClose]);

    const cleanName = name.trim();
    const cleanEmpCode = empCode.trim();
    const cleanEmail = email.trim().toLowerCase();
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
    const roleValid = USER_ROLES.includes(role);

    const clearFieldError = (field) => {
        setError(null);
        setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
    };

    const submitForm = () => {
        const finalName = formatLeadingCaps(cleanName.replace(/\s+/g, " ")).slice(0, 60);
        const finalEmpCode = cleanEmpCode.slice(0, 24);
        const finalEmail = cleanEmail.toLowerCase().slice(0, 80);
        const nextErrors = {};

        if (!finalName)
            nextErrors.name = "Full name is required.";
        if (!finalEmpCode)
            nextErrors.empCode = "Employee code is required.";
        else if (existingUsers.some((u) => u.id !== initialUser?.id && u.empCode?.toLowerCase() === finalEmpCode.toLowerCase()))
            nextErrors.empCode = "This employee code is already in use.";

        if (!finalEmail || !emailValid)
            nextErrors.email = "Enter a valid email ID.";
        else if (existingUsers.some((u) => u.id !== initialUser?.id && u.email?.toLowerCase() === finalEmail.toLowerCase()))
            nextErrors.email = "This email ID is already registered.";

        if (!roleValid)
            nextErrors.role = "Select a role (Admin, Verifier, Partner, MD, Accounts, or User).";
        if (!isEdit && !password.trim())
            nextErrors.password = "Create a password for portal login.";
        else if (!isEdit && password.length < 8)
            nextErrors.password = "Password must be at least 8 characters.";
        else if (isEdit && password.length > 0 && password.length < 8)
            nextErrors.password = "New password must be at least 8 characters.";

        if (Object.keys(nextErrors).length > 0) {
            setFieldErrors(nextErrors);
            const firstMsg = nextErrors.name || nextErrors.empCode || nextErrors.email || nextErrors.role || nextErrors.password;
            setError(firstMsg || "Please complete all required (*) fields.");
            if (nextErrors.name)
                boxRef.current?.querySelector("[name=fy-user-name]")?.focus();
            else if (nextErrors.empCode)
                boxRef.current?.querySelector("[name=fy-user-empcode]")?.focus();
            else if (nextErrors.email)
                boxRef.current?.querySelector("[name=fy-user-email]")?.focus();
            else if (nextErrors.role)
                document.getElementById(`${id}-role`)?.focus();
            else if (nextErrors.password)
                boxRef.current?.querySelector("[name=fy-user-password]")?.focus();
            return;
        }

        onSave({
            name: finalName,
            empCode: finalEmpCode,
            email: finalEmail,
            role: role,
            password,
        });
    };

    const fieldShell = (hasError) => `relative flex h-10 items-center overflow-hidden rounded-lg border bg-card px-3 shadow-[0_1px_2px_0_rgb(13_24_17/0.04)] transition-[border-color,box-shadow] ${hasError
        ? "border-[var(--fy-rose)] focus-within:border-[var(--fy-rose)] focus-within:ring-0"
        : "border-input hover:border-[color-mix(in_srgb,var(--foreground)_22%,var(--border))] focus-within:border-[var(--fy-600)] focus-within:ring-[3px] focus-within:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)]"}`;
    const innerInputCls = "h-full rounded-none border-0 bg-transparent px-0 text-[13.5px] font-medium text-foreground shadow-none outline-none ring-0 placeholder:font-normal placeholder:text-muted-foreground/65 focus-visible:border-0 focus-visible:ring-0 aria-invalid:border-0 aria-invalid:ring-0 dark:bg-transparent dark:aria-invalid:border-0 dark:aria-invalid:ring-0";

    return (<motion.div className="fixed inset-0 z-[60] grid place-items-center p-3 sm:p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button type="button" tabIndex={-1} aria-label="Close dialog" className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-[5px]" onClick={onClose}/>
      <motion.div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} onKeyDown={(e) => {
            if (e.key === "Enter" && e.target?.tagName === "INPUT") {
                e.preventDefault();
                submitForm();
            }
        }} initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.16 } }} transition={{ duration: 0.28, ease: E_OUT }} className="relative flex max-h-[92dvh] w-full max-w-[568px] flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-[0_24px_64px_-16px_rgb(13_24_17/0.35)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <span className="grid size-10 flex-none place-items-center rounded-xl border border-[color-mix(in_srgb,var(--fy-600)_24%,transparent)] bg-[var(--fy-soft)] text-[var(--fy-text)]">
              {isEdit ? <Pencil className="size-4.5" strokeWidth={1.9}/> : <UserPlus className="size-4.5" strokeWidth={1.9}/>}
            </span>
            <div className="min-w-0">
              <h2 id={`${id}-title`} className="text-[17px] font-semibold leading-snug tracking-[-0.02em] text-foreground">
                {isEdit ? "Edit User" : "Add User"}
              </h2>
              <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                {isEdit ? "Update member details, employee code, or access role." : "All fields marked * are required to create a login account."}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="fy-focus inline-flex size-8 flex-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]">
            <X className="size-4" strokeWidth={1.95}/>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="fy-scroll flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {/* Section 01: Identity & Contact */}
          <section aria-labelledby={`${id}-s1`}>
            <div className="mb-3.5 flex items-center gap-2.5">
              <span className="inline-flex h-5 items-center rounded-md bg-[var(--fy-soft)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                01
              </span>
              <h3 id={`${id}-s1`} className="text-[13px] font-semibold tracking-[-0.01em] text-foreground">
                Identity &amp; Contact
              </h3>
              <div aria-hidden="true" className="h-px flex-1 bg-border/80"/>
            </div>

            <div className="grid gap-3.5">
              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-name`} className="gap-1 text-[12.5px] font-medium text-foreground/85">
                  Full Name <span className="text-[var(--fy-rose)]">*</span>
                </Label>
                <div className={fieldShell(Boolean(fieldErrors.name))}>
                  <UserRound className="mr-2.5 size-4 flex-none text-muted-foreground/70" strokeWidth={1.8}/>
                  <Input id={`${id}-name`} name="fy-user-name" type="text" required aria-required="true" aria-invalid={Boolean(fieldErrors.name)} maxLength={60} autoComplete="off" placeholder="Enter full name" value={name} onChange={(e) => {
            handleLeadingCapsChange(e, setName);
            clearFieldError("name");
        }} className={innerInputCls}/>
                </div>
                {fieldErrors.name ? <p className="text-[11.5px] font-medium text-[var(--fy-rose)]">{fieldErrors.name}</p> : null}
              </div>

              <div className="grid items-start gap-3.5 sm:grid-cols-[0.78fr_1.22fr]">
                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-empcode`} className="gap-1 text-[12.5px] font-medium text-foreground/85">
                    Emp Code <span className="text-[var(--fy-rose)]">*</span>
                  </Label>
                  <div className={fieldShell(Boolean(fieldErrors.empCode))}>
                    <IdCard className="mr-2.5 size-4 flex-none text-muted-foreground/70" strokeWidth={1.8}/>
                    <Input id={`${id}-empcode`} name="fy-user-empcode" type="text" required aria-required="true" aria-invalid={Boolean(fieldErrors.empCode)} maxLength={24} autoComplete="off" placeholder="EMP002" value={empCode} onChange={(e) => {
            setEmpCode(e.target.value);
            clearFieldError("empCode");
        }} className={`${innerInputCls} font-mono uppercase tabular-nums`}/>
                  </div>
                  {fieldErrors.empCode ? <p className="text-[11.5px] font-medium text-[var(--fy-rose)]">{fieldErrors.empCode}</p> : null}
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor={`${id}-email`} className="gap-1 text-[12.5px] font-medium text-foreground/85">
                    Email ID <span className="text-[var(--fy-rose)]">*</span>
                  </Label>
                  <div className={fieldShell(Boolean(fieldErrors.email))}>
                    <Mail className="mr-2.5 size-4 flex-none text-muted-foreground/70" strokeWidth={1.8}/>
                    <Input id={`${id}-email`} name="fy-user-email" type="text" inputMode="email" aria-required="true" aria-invalid={Boolean(fieldErrors.email)} maxLength={80} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder="name@credflow.app" value={email} onChange={(e) => {
            setEmail(e.target.value.toLowerCase());
            clearFieldError("email");
        }} className={innerInputCls}/>
                  </div>
                  {fieldErrors.email ? <p className="text-[11.5px] font-medium text-[var(--fy-rose)]">{fieldErrors.email}</p> : null}
                </div>
              </div>
            </div>
          </section>

          {/* Section 02: Role & Access */}
          <section aria-labelledby={`${id}-s2`}>
            <div className="mb-3.5 flex items-center gap-2.5">
              <span className="inline-flex h-5 items-center rounded-md bg-[var(--fy-soft)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                02
              </span>
              <h3 id={`${id}-s2`} className="text-[13px] font-semibold tracking-[-0.01em] text-foreground">
                Role &amp; Portal Access
              </h3>
              <div aria-hidden="true" className="h-px flex-1 bg-border/80"/>
            </div>

            <div className="grid gap-4">
              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-role`} className="gap-1 text-[12.5px] font-medium text-foreground/85">
                  Workspace Role <span className="text-[var(--fy-rose)]">*</span>
                </Label>
                <FySelect
                  id={`${id}-role`}
                  ariaLabel="Workspace Role"
                  value={role}
                  placeholder="Select a role..."
                  onValueChange={(nextRole) => {
                      setRole(nextRole);
                      clearFieldError("role");
                  }}
                  className={fieldErrors.role ? "border-[var(--fy-rose)]" : ""}
                  options={USER_ROLE_OPTIONS.map(({ value, label, dot }) => ({
                      value,
                      label,
                      dot,
                  }))}
                />
                {fieldErrors.role ? <p className="text-[11.5px] font-medium text-[var(--fy-rose)]">{fieldErrors.role}</p> : null}
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor={`${id}-password`} className="gap-1 text-[12.5px] font-medium text-foreground/85">
                  {isEdit ? "New Password (optional)" : "Create Password"}
                  {!isEdit ? <span className="text-[var(--fy-rose)]">*</span> : null}
                </Label>
                <div className={fieldShell(Boolean(fieldErrors.password))}>
                  <Lock className="mr-2.5 size-4 flex-none text-muted-foreground/70" strokeWidth={1.8}/>
                  <Input id={`${id}-password`} name="fy-user-password" type="text" aria-required={!isEdit} aria-invalid={Boolean(fieldErrors.password)} maxLength={64} autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} data-lpignore="true" data-1p-ignore="true" data-bwignore="true" data-form-type="other" placeholder={isEdit ? "Leave blank to keep current password" : "Minimum 8 characters"} value={password} onCopy={(e) => {
            if (!showPassword)
                e.preventDefault();
        }} onCut={(e) => {
            if (!showPassword)
                e.preventDefault();
        }} onChange={(e) => {
            setPassword(e.target.value);
            clearFieldError("password");
        }} className={`${innerInputCls} pr-2 ${!showPassword ? "fy-masked-secret" : ""}`}/>
                  <button type="button" onClick={() => setShowPassword((s) => !s)} aria-label={showPassword ? "Hide password" : "Show password"} className="fy-focus ml-1 inline-flex size-8 flex-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted/80 hover:text-foreground">
                    {showPassword ? <EyeOff className="size-4" strokeWidth={1.85}/> : <Eye className="size-4" strokeWidth={1.85}/>}
                  </button>
                </div>
                {fieldErrors.password ? <p className="text-[11.5px] font-medium text-[var(--fy-rose)]">{fieldErrors.password}</p> : null}
              </div>
            </div>
          </section>

          {error ? (<p role="alert" className="rounded-lg border border-[color-mix(in_srgb,var(--fy-rose)_28%,transparent)] bg-[var(--fy-rose-bg)] px-3 py-2 text-[12.5px] font-medium text-[var(--fy-rose)]">
              {error}
            </p>) : null}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border bg-muted/30 px-4 py-3.5 sm:px-6">
          <div className="flex w-full shrink-0 items-center gap-2 sm:ml-auto sm:w-auto">
            <Button type="button" variant="outline" size="lg" onClick={onClose} className="h-10 flex-1 rounded-lg border-border bg-card px-4 text-[13.5px] font-medium text-foreground hover:bg-muted sm:h-9 sm:flex-none">
              Cancel
            </Button>
            <button type="button" onClick={submitForm} className="fy-primary fy-focus inline-flex h-10 flex-[1.3] items-center justify-center gap-1.5 rounded-lg px-4 text-[13.5px] font-medium shadow-[0_1px_2px_0_rgb(13_24_17/0.2)] transition-[filter,transform] active:translate-y-px sm:h-9 sm:flex-none">
              {isEdit ? <Check className="size-3.5" strokeWidth={2.2}/> : <UserPlus className="size-3.5" strokeWidth={2}/>}
              {isEdit ? "Save Changes" : "Create User"}
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>);
}

/** Modal card displaying a user's profile details. */
function UserDetailsDialog({ user, currentUserId, onClose, onEdit, onDelete }) {
    const id = useId();
    const boxRef = useRef(null);
    const rawName = String(user?.name || "").trim();
    const displayName = formatLeadingCaps(rawName || "Member");
    const isSelf = Boolean(currentUserId && user?.id === currentUserId);
    const roleOption = USER_ROLE_OPTIONS.find((opt) => opt.value === user?.role);
    const createdLabel = user?.createdAt ? formatApprovalDateTime(user.createdAt) : "—";

    useEffect(() => {
        const prev = document.activeElement;
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        boxRef.current?.querySelector("[data-close-user-details]")?.focus();
        const key = (e) => {
            if (e.key === "Escape") {
                onClose();
            }
            if (e.key === "Tab" && boxRef.current) {
                const els = [...boxRef.current.querySelectorAll("button:not([disabled])")];
                const first = els[0];
                const last = els[els.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last?.focus();
                }
                else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first?.focus();
                }
            }
        };
        document.addEventListener("keydown", key);
        return () => {
            document.body.style.overflow = previousOverflow;
            document.removeEventListener("keydown", key);
            prev?.focus?.();
        };
    }, [onClose]);

    const detailTiles = [
        {
            key: "name",
            label: "Full Name",
            value: displayName,
            icon: UserRound,
        },
        {
            key: "empCode",
            label: "Emp Code",
            value: user?.empCode || "—",
            icon: IdCard,
            valueClassName: "font-mono uppercase tabular-nums",
        },
        {
            key: "email",
            label: "Email ID",
            value: user?.email || "—",
            icon: Mail,
            spanClassName: "sm:col-span-2",
            valueClassName: "break-all",
        },
        {
            key: "role",
            label: "Workspace Role",
            value: roleOption?.label || user?.role || "User",
            icon: ShieldCheck,
        },
        {
            key: "createdAt",
            label: "Added On",
            value: createdLabel || "—",
            icon: CalendarDays,
            valueClassName: "tabular-nums",
        },
    ];

    return (<motion.div className="fixed inset-0 z-[60] grid place-items-center p-3 sm:p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button type="button" tabIndex={-1} aria-label="Close user details" className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-[5px]" onClick={onClose}/>
      <motion.div ref={boxRef} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} initial={{ opacity: 0, y: 14, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: 0.16 } }} transition={{ duration: 0.28, ease: E_OUT }} className="relative flex max-h-[92dvh] w-full max-w-[568px] flex-col overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-[0_24px_64px_-16px_rgb(13_24_17/0.35)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3.5">
            <Avatar name={displayName} tint={user?.tint || TINTS[0]} size={44}/>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 id={`${id}-title`} className="truncate text-[17px] font-semibold leading-snug tracking-[-0.02em] text-foreground">
                  {displayName}
                </h2>
                {isSelf ? (<span className="shrink-0 rounded-full bg-[var(--fy-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--fy-text)]">
                    You
                  </span>) : null}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <RoleBadge role={user?.role || "User"}/>
              </div>
            </div>
          </div>
          <button type="button" data-close-user-details="" onClick={onClose} aria-label="Close" className="fy-focus inline-flex size-8 flex-none items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]">
            <X className="size-4" strokeWidth={1.95}/>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="fy-scroll flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          <section aria-labelledby={`${id}-s1`}>
            <div className="mb-3 flex items-center gap-2.5">
              <span className="inline-flex h-5 items-center rounded-md bg-[var(--fy-soft)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                01
              </span>
              <h3 id={`${id}-s1`} className="text-[13px] font-semibold tracking-[-0.01em] text-foreground">
                Member Details
              </h3>
              <div aria-hidden="true" className="h-px flex-1 bg-border/80"/>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {detailTiles.map((tile) => {
                const Icon = tile.icon;
                return (<div key={tile.key} className={`rounded-xl border border-border/75 bg-muted/35 px-3.5 py-2.5 ${tile.spanClassName || ""}`}>
                    <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
                      <Icon className="size-3.5 flex-none text-muted-foreground/80" strokeWidth={1.8}/>
                      <span>{tile.label}</span>
                    </div>
                    <p className={`mt-1 text-[13.5px] font-medium text-foreground ${tile.valueClassName || ""}`}>
                      {tile.value}
                    </p>
                  </div>);
              })}
            </div>
          </section>

        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-border bg-muted/30 px-4 py-3.5 sm:px-6">
          {isSelf ? (<span className="text-[12px] font-medium text-muted-foreground">
              Active signed-in account
            </span>) : <span className="hidden sm:block"/>}
          <div className="grid w-full grid-cols-3 items-center gap-2 sm:flex sm:w-auto sm:justify-end">
            <Button type="button" variant="outline" size="lg" onClick={onClose} className="h-10 whitespace-nowrap rounded-lg border-border bg-card px-2.5 text-[13px] font-medium text-foreground hover:bg-muted sm:h-9 sm:px-4">
              Close
            </Button>
            <Button type="button" variant="outline" size="lg" disabled={isSelf} onClick={() => onDelete?.(user)} title={isSelf ? "Active signed-in user" : "Delete user"} className="h-10 whitespace-nowrap rounded-lg border-border bg-card px-2.5 text-[13px] font-medium text-muted-foreground hover:border-[color-mix(in_srgb,var(--fy-rose)_35%,transparent)] hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)] disabled:pointer-events-none disabled:opacity-40 sm:h-9 sm:px-3.5">
              <Trash2 className="size-3.5" strokeWidth={1.9}/>
              Delete
            </Button>
            <button type="button" onClick={() => onEdit?.(user)} className="fy-primary fy-focus inline-flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium shadow-[0_1px_2px_0_rgb(13_24_17/0.2)] transition-[filter,transform] active:translate-y-px sm:h-9 sm:px-4">
              <Pencil className="size-3.5" strokeWidth={1.9}/>
              Edit
            </button>
          </div>
        </div>
      </motion.div>
    </motion.div>);
}

function ConfirmDeleteDialog({ title, subtitle = "This action is permanent and cannot be undone.", subject, detail, confirmLabel = "Delete", onClose, onConfirm }) {
    const [deleting, setDeleting] = useState(false);
    const boxRef = useRef(null);
    const id = useId();
    useEffect(() => {
        const prev = document.activeElement;
        boxRef.current?.querySelector("[data-cancel-delete]")?.focus();
        const key = (e) => {
            if (e.key === "Escape" && !deleting)
                onClose();
            if (e.key === "Tab" && boxRef.current) {
                const els = [...boxRef.current.querySelectorAll("button:not([disabled]):not([tabindex='-1'])")];
                const first = els[0];
                const last = els[els.length - 1];
                if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last?.focus();
                }
                else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first?.focus();
                }
            }
        };
        document.addEventListener("keydown", key);
        return () => {
            document.removeEventListener("keydown", key);
            prev?.focus?.();
        };
    }, [deleting, onClose]);

    const handleConfirm = async () => {
        if (deleting)
            return;
        setDeleting(true);
        try {
            await onConfirm?.();
        }
        finally {
            setDeleting(false);
        }
    };

    return (<motion.div className="fixed inset-0 z-[60] grid place-items-center p-3.5 sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button type="button" tabIndex={-1} aria-label="Close dialog" className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-[5px]" onClick={() => { if (!deleting) onClose(); }}/>
      <motion.div ref={boxRef} role="alertdialog" aria-modal="true" aria-labelledby={`${id}-title`} initial={{ opacity: 0, y: 14, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.16 } }} transition={{ duration: 0.24, ease: E_OUT }} className="relative w-full max-w-[420px] overflow-hidden rounded-[24px] border border-border/90 bg-card text-foreground shadow-[0_32px_80px_-20px_rgb(10_18_13/0.46)]">
        <div className="relative px-5 pt-5 pb-3.5 sm:px-6 sm:pt-6">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-[radial-gradient(85%_90%_at_25%_0%,color-mix(in_srgb,var(--fy-rose)_15%,transparent),transparent_75%)]"/>
          <div className="relative flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="grid size-11 flex-none place-items-center rounded-2xl border border-[color-mix(in_srgb,var(--fy-rose)_28%,transparent)] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)] shadow-[0_0_0_4px_color-mix(in_srgb,var(--fy-rose-bg)_55%,transparent)]">
                <Trash2 className="size-5" strokeWidth={1.9}/>
              </span>
              <div className="min-w-0">
                <h2 id={`${id}-title`} className="truncate text-[17.5px] font-semibold leading-snug tracking-[-0.025em] text-foreground">
                  {title}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-muted-foreground">
                  {subtitle}
                </p>
              </div>
            </div>
            <button type="button" disabled={deleting} onClick={onClose} aria-label="Close" className="fy-focus inline-flex size-8 flex-none items-center justify-center rounded-full bg-muted/65 text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)] disabled:pointer-events-none disabled:opacity-40">
              <X className="size-4" strokeWidth={1.95}/>
            </button>
          </div>
        </div>

        <div className="px-5 pb-5 sm:px-6">
          <p className="text-[13.5px] leading-relaxed text-muted-foreground">
            Remove <span className="font-semibold text-foreground">{subject}</span> {detail} All associated details will be permanently deleted.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 border-t border-border/80 bg-muted/30 px-5 py-3.5 sm:px-6">
          <Button type="button" data-cancel-delete variant="outline" size="lg" disabled={deleting} onClick={onClose} className="h-10 rounded-xl border-border bg-card px-4 text-[13.5px] font-medium text-foreground shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] hover:bg-muted">
            Cancel
          </Button>
          <button type="button" disabled={deleting} onClick={handleConfirm} className="fy-focus inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[linear-gradient(180deg,#dc4545,#b42323)] px-4 text-[13.5px] font-semibold text-white shadow-[0_6px_16px_-6px_rgb(180_35_35/0.55)] transition-[filter,transform] hover:brightness-105 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-65">
            {deleting ? <Loader2 className="size-4 animate-spin"/> : <Trash2 className="size-3.5" strokeWidth={2.1}/>}
            {deleting ? "Deleting…" : confirmLabel}
          </button>
        </div>
      </motion.div>
    </motion.div>);
}

/* -------------------------------------------------------------------- shell */

function Sidebar({ view, onGo, workspaceName, onLogout, navGroups = NAV_GROUPS }) {
    const reduce = useReducedMotion();
    const [scope, run] = useAnimate();
    const refs = useRef({});
    const lastY = useRef(null);

    useLayoutEffect(() => {
        const el = refs.current[view];
        const rail = scope.current;
        if (!rail)
            return;
        if (!el) {
            run(rail, { opacity: 0 }, { duration: reduce ? 0 : 0.15 });
            return;
        }
        const y = el.offsetTop + (el.offsetHeight - 40) / 2;
        if (lastY.current === null || reduce) {
            run(rail, { y, opacity: 1 }, { duration: 0 });
            if (lastY.current === null && !reduce)
                run(rail, { scaleY: [0, 1] }, { duration: 0.6, delay: 0.45, ease: E_OUT });
        }
        else {
            run(rail, { y, opacity: 1 }, { duration: 0.5, ease: E_INOUT });
        }
        lastY.current = y;
    }, [view, reduce, run, scope]);

    return (<motion.aside aria-label="Primary" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.7, ease: E_OUT }} className="fy-scroll hidden h-full w-[216px] flex-none flex-col overflow-y-auto overscroll-contain rounded-[26px] bg-muted pb-[18px] pt-[22px] lg:flex xl:w-[236px] 2xl:w-[252px]">
      <div className="flex items-center gap-3 px-6">
        <CredFlowLogo className="size-10 flex-none drop-shadow-[0_6px_14px_color-mix(in_srgb,var(--fy-950)_32%,transparent)]"/>
        <div className="min-w-0 leading-none">
          <span className="block truncate text-[19px] font-bold tracking-[-0.03em] text-foreground">
            {workspaceName}
          </span>
          <span className="mt-1 block truncate text-[11px] font-medium tracking-[0.015em] text-[var(--fy-faint)]">
            Loan &amp; Incentive Portal
          </span>
        </div>
      </div>
      <div className="relative mt-8">
        <span ref={scope} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 z-[1] h-10 w-[5px] origin-center rounded-r-md bg-[var(--fy-700)] opacity-0"/>
        {navGroups.map((g, gi) => (<nav key={g.id} aria-labelledby={`fy-nav-${g.id}`} className={gi ? "mt-5" : ""}>
            <p id={`fy-nav-${g.id}`} className="px-7 pb-3 text-xs font-medium uppercase tracking-[0.06em] text-[var(--fy-faint)]">
              {g.label}
            </p>
            <ul className="grid gap-1 px-3">
              {g.items.map((n) => {
                const on = n.id === view;
                const Icon = n.icon;
                return (<li key={n.id}>
                    <button ref={(el) => {
                        refs.current[n.id] = el;
                    }} type="button" aria-current={on ? "page" : undefined} onClick={() => onGo(n.id)} className={`group fy-focus-in relative flex w-full items-center gap-3.5 rounded-xl px-4 py-2.5 text-left text-base transition-[background-color,color] duration-200 ${on
                        ? "bg-[color-mix(in_srgb,var(--fy-600)_10%,transparent)] font-semibold text-foreground hover:bg-[color-mix(in_srgb,var(--fy-600)_16%,transparent)]"
                        : "text-muted-foreground hover:bg-[color-mix(in_srgb,var(--fy-600)_14%,transparent)] hover:text-[var(--fy-text)]"}`}>
                      <Icon className={`h-[22px] w-[22px] flex-none transition-colors duration-200 ${on ? "text-[var(--fy-mark)]" : "group-hover:text-[var(--fy-mark)]"}`} strokeWidth={1.7}/>
                      {n.label}
                    </button>
                  </li>);
            })}
            </ul>
          </nav>))}
      </div>
      {onLogout ? (<div className="mt-auto px-3 pt-4">
          <div className="border-t border-border/70 pt-3">
            <button type="button" onClick={onLogout} className="group fy-focus-in flex w-full items-center gap-3.5 rounded-xl px-4 py-2.5 text-left text-[15px] font-medium text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]">
              <LogOut className="h-[20px] w-[20px] flex-none transition-colors" strokeWidth={1.75}/>
              Sign out
            </button>
          </div>
        </div>) : null}
    </motion.aside>);
}

function TabBar({ view, onGo, navItems = NAV }) {
    const cell = (on) => `fy-focus-in relative flex h-[52px] w-full flex-col items-center justify-center gap-0.5 rounded-full text-[10.5px] font-semibold leading-none tracking-[-0.01em] transition-colors sm:h-14 sm:gap-1 sm:text-[12px] sm:tracking-normal ${on ? "text-[#f2f8f4]" : "text-muted-foreground hover:text-foreground"}`;
    const pill = <motion.span layoutId="fy-tab-pill" className="fy-primary absolute inset-0 rounded-full" transition={{ type: "spring", bounce: 0, duration: 0.45 }}/>;
    const gridCls = navItems.length >= 5
        ? "max-w-[440px] sm:max-w-[520px] grid-cols-5"
        : navItems.length === 2
            ? "max-w-[260px] grid-cols-2"
            : navItems.length === 3
                ? "max-w-[340px] grid-cols-3"
                : "max-w-[420px] grid-cols-4";

    return (<div className="lg:hidden">
      <nav aria-label="Primary" className="fixed inset-x-0 bottom-3 z-40 flex justify-center px-2.5 pb-[env(safe-area-inset-bottom)] sm:px-4">
        <ul className={`grid w-full gap-0.5 rounded-full bg-card/95 p-1 backdrop-blur-md shadow-[0_0_0_1px_var(--border),0_18px_40px_-14px_rgb(19_26_21/0.35)] sm:gap-1 sm:p-1.5 ${gridCls}`}>
          {navItems.map((n) => {
            const on = n.id === view;
            const Icon = n.icon;
            return (<li key={n.id} className="min-w-0">
                <button type="button" aria-current={on ? "page" : undefined} onClick={() => onGo(n.id)} className={cell(on)}>
                  {on ? pill : null}
                  <span className="relative">
                    <Icon className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={1.85}/>
                  </span>
                  <span className="relative max-w-full truncate px-1 leading-[1.45]">{n.label}</span>
                </button>
              </li>);
        })}
        </ul>
      </nav>
    </div>);
}

function Tray({ notes, pendingCount, onOpen, onClose, onViewAll, bellRef, viewAllLabel = "View All Requests" }) {
    const ref = useRef(null);
    useEffect(() => {
        const away = (e) => {
            if (!ref.current?.contains(e.target) && !bellRef.current?.contains(e.target))
                onClose();
        };
        const key = (e) => {
            if (e.key === "Escape") {
                onClose();
                bellRef.current?.focus();
            }
        };
        document.addEventListener("pointerdown", away);
        document.addEventListener("keydown", key);
        return () => {
            document.removeEventListener("pointerdown", away);
            document.removeEventListener("keydown", key);
        };
    }, [onClose, bellRef]);
    const formatNotificationDate = (isoDate) => {
        const date = new Date(isoDate);
        return Number.isNaN(date.getTime()) ? "" : format(date, "dd-MM-yyyy | hh:mm a");
    };
    return (<motion.div ref={ref} role="dialog" aria-label="Notifications" initial={{ opacity: 0, scale: 0.96, y: -8 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: -4, transition: { duration: 0.15 } }} transition={{ type: "spring", bounce: 0, duration: 0.45 }} className="fixed inset-x-3 top-[76px] z-50 origin-top-right overflow-hidden rounded-[20px] border border-border/70 bg-card shadow-[var(--fy-pop)] sm:absolute sm:inset-x-auto sm:right-[-8px] sm:top-[calc(100%+12px)] sm:w-[340px]">
      <div className="flex items-center justify-between border-b border-border/70 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <p className="font-semibold text-foreground">Notifications</p>
          {pendingCount > 0 ? (
            <span className="rounded-full bg-[var(--fy-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--fy-text)]">
              {pendingCount} Pending
            </span>
          ) : null}
        </div>
        <button type="button" onClick={onClose} aria-label="Close notifications" className="fy-focus grid size-7 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]">
          <X className="size-4" strokeWidth={1.8}/>
        </button>
      </div>
      <PushAlertsControl />
      {notes.length > 0 ? (<ul className="fy-scroll max-h-[min(280px,45dvh)] min-w-0 divide-y divide-border/70 overflow-x-hidden overflow-y-auto overscroll-contain">
          {notes.map((n, i) => {
                const actorName = n.actor?.name || "System";
                return (<motion.li key={n.id} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.04 + Math.min(i, 6) * 0.04, duration: 0.3, ease: E_OUT }} className="min-w-0">
                <button type="button" onClick={() => onOpen(n)} className="fy-focus group flex min-w-0 w-full items-start gap-3 overflow-hidden bg-card px-5 py-3.5 text-left transition-colors hover:bg-[var(--fy-soft)]">
                  <span className="mt-0.5 grid size-8 flex-none place-items-center rounded-full bg-[var(--fy-soft)] text-[var(--fy-text)] transition-colors group-hover:bg-[var(--fy-600)] group-hover:text-white">
                    <Package className="size-4" strokeWidth={1.9}/>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[12.5px] tracking-[0.01em] text-muted-foreground">
                      <span className="mr-1">New Request from</span>
                      <span className="font-medium tracking-[0.015em] text-[var(--fy-text)]">{actorName}</span>
                    </span>
                    <time dateTime={n.createdAt} className="mt-1 block text-[11px] font-medium text-[var(--fy-faint)]">
                      {formatNotificationDate(n.createdAt)}
                    </time>
                  </span>
                </button>
              </motion.li>);
            })}
        </ul>) : (<div className="px-4 py-8 text-center">
          <p className="text-[13.5px] font-medium text-foreground">No notifications yet</p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Incoming approval requests appear here automatically.
          </p>
        </div>)}
      <button type="button" onClick={onViewAll} className="fy-focus flex h-11 w-full items-center justify-center border-t border-border/70 px-4 text-[12.5px] font-semibold text-[var(--fy-text)] transition-colors hover:bg-muted/45">
        {viewAllLabel}
      </button>
    </motion.div>);
}

/* --------------------------------------------------------------- component */

const collectUsersByRole = (usersList, targetRole) => {
    const seenIds = new Set();
    const list = [];
    for (const u of usersList) {
        if (u?.role !== targetRole)
            continue;
        const name = u.name?.trim();
        if (!name || !u.id || seenIds.has(u.id))
            continue;
        seenIds.add(u.id);
        list.push({
            id: u.id,
            name,
            empCode: u.empCode || "",
            tint: u.tint,
        });
    }
    return list;
};

const mailFor = (name, ws) => `${slug((name || "").split(" ")[0] || "user")}@${slug(ws)}.app`;

export default function FernlyDashboard({ accent: accentProp = "#1d7347", workspaceName = "CredFlow", userName = "Admin", theme: themeProp = "light", className = "", currentUser = null, users: usersProp, pathname: pathnameProp, onNavigate, onUsersChange, onCurrentUserUpdate, onSettingsMetaChange, onLogout, onThemeChange, }) {
    /* Props only set the starting look. Theme toggle still notifies parent. */
    const fallbackUser = useMemo(() => ({
        id: "workspace-user",
        name: userName || "Admin",
        email: mailFor(userName || "Admin", workspaceName),
        role: "Admin",
        empCode: "",
        tint: "#f4c9b4",
        state: "done",
        task: "",
    }), [userName, workspaceName]);
    const [internalUsers, setInternalUsers] = useState(() => (currentUser ? [currentUser] : [fallbackUser]));
    const workspaceUsers = usersProp ?? internalUsers;
    const updateWorkspaceUsers = useCallback((updater) => {
        if (onUsersChange) {
            onUsersChange(updater);
        }
        else {
            setInternalUsers(updater);
        }
    }, [onUsersChange]);
    const activeUser = useMemo(() => {
        if (currentUser) {
            return workspaceUsers.find((u) => u.id === currentUser.id) ?? currentUser;
        }
        return workspaceUsers[0] ?? fallbackUser;
    }, [currentUser, workspaceUsers, fallbackUser]);

    const [theme, setTheme] = useState(themeProp);
    const [profile, setProfile] = useState(() => ({
        id: activeUser.id,
        name: activeUser.name || userName,
        email: activeUser.email || mailFor(activeUser.name || userName, workspaceName),
        role: activeUser.role || "Admin",
        empCode: activeUser.empCode || "",
        tint: activeUser.tint || "#f4c9b4",
    }));
    const seen = useRef({ themeProp, activeUser });
    useEffect(() => {
        const p = seen.current;
        if (p.themeProp !== themeProp)
            setTheme(themeProp);
        if (p.activeUser !== activeUser) {
            setProfile((pr) => ({
                ...pr,
                id: activeUser.id,
                name: activeUser.name || userName,
                email: activeUser.email || mailFor(activeUser.name || userName, workspaceName),
                role: activeUser.role || pr.role || "Admin",
                empCode: activeUser.empCode || "",
                tint: activeUser.tint || "#f4c9b4",
            }));
        }
        seen.current = { themeProp, activeUser };
    }, [themeProp, activeUser, userName, workspaceName]);
    const me = profile.name;
    const [today] = useState(noon);
    const [internalPathname, setInternalPathname] = useState(() => getDashboardRouteForUser(activeUser));
    const currentPathname = pathnameProp ? normalizePathname(pathnameProp) : internalPathname;
    const navigateToPath = useCallback((nextPath, options) => {
        const target = normalizePathname(nextPath);
        if (onNavigate) {
            onNavigate(target, options);
        }
        else {
            setInternalPathname(target);
        }
    }, [onNavigate]);

    const [selectedIncentiveId, setSelectedIncentiveId] = useState(null);
    const [selectedIncentiveTab, setSelectedIncentiveTab] = useState("allocations");
    const [requestOpenTarget, setRequestOpenTarget] = useState(null);
    const nextRequestOpenKey = useRef(1);
    const [query, setQuery] = useState("");
    const [adminSettings, setAdminSettings] = useState(() => ({ ...DEFAULT_ADMIN_SETTINGS }));
    const [incentives, setIncentives] = useState([]);
    const [dialog, setDialog] = useState(null);
    const [scheduledEditRecord, setScheduledEditRecord] = useState(null);
    const [verifierEditRecord, setVerifierEditRecord] = useState(null);
    const [toasts, setToasts] = useState([]);
    const [notes, setNotes] = useState([]);
    const [tray, setTray] = useState(false);
    const [accountMenuOpen, setAccountMenuOpen] = useState(false);
    const nextToastId = useRef(1);
    const rootRef = useRef(null);
    const boardRef = useRef(null);
    const incentiveListScrollRef = useRef({ boardTop: 0, windowTop: 0 });
    const restoreIncentiveScrollRef = useRef(false);
    const bellRef = useRef(null);
    const accountRef = useRef(null);
    const accountButtonRef = useRef(null);
    const searchRef = useRef(null);

    useEffect(() => {
      if (!accountMenuOpen)
        return undefined;
      const closeOnOutsideClick = (event) => {
        if (!accountRef.current?.contains(event.target))
          setAccountMenuOpen(false);
      };
      const closeOnEscape = (event) => {
        if (event.key === "Escape") {
          setAccountMenuOpen(false);
          accountButtonRef.current?.focus();
        }
      };
      document.addEventListener("pointerdown", closeOnOutsideClick);
      document.addEventListener("keydown", closeOnEscape);
      return () => {
        document.removeEventListener("pointerdown", closeOnOutsideClick);
        document.removeEventListener("keydown", closeOnEscape);
      };
    }, [accountMenuOpen]);

    const people = useMemo(() => {
        const seenNames = new Set();
        const result = [];
        const pushPerson = (id, name, tint) => {
            const cleanName = String(name ?? "").trim();
            if (!cleanName)
                return;
            const key = cleanName.toLowerCase();
            if (seenNames.has(key))
                return;
            seenNames.add(key);
            result.push({ id, name: cleanName, tint: tint ?? TINTS[result.length % TINTS.length] });
        };
        for (const u of workspaceUsers) {
            if (u?.role === "User")
                pushPerson(u.id, u.name, u.tint);
        }
        for (const u of workspaceUsers) {
            pushPerson(u.id, u.name, u.tint);
        }
        return result;
    }, [workspaceUsers]);
    const sortUsersByName = (list) =>
        [...list].sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
        );
    const recipientUsers = useMemo(
        () => sortUsersByName(collectUsersByRole(workspaceUsers, "User")),
        [workspaceUsers]
    );
    const partners = useMemo(
        () => sortUsersByName(collectUsersByRole(workspaceUsers, "Partner")),
        [workspaceUsers]
    );
    const q = query.trim().toLowerCase();
    const permissions = useMemo(() => getRolePermissions(activeUser.role), [activeUser.role]);
    const isAdmin = permissions.isAdmin;
    const isAccounts = activeUser.role === "Accounts";
    const canCreateIncentive = permissions.canCreateIncentive;
    const canEditIncentive = permissions.canEditIncentive ?? permissions.canCreateIncentive;
    const canDeleteIncentive = permissions.canDeleteIncentive;
    const canManageUsers = permissions.canManageUsers;
    const canManageSettings = permissions.canManageSettings;
    const canViewIncentives = canAccessSection(activeUser.role, APP_SECTIONS.INCENTIVE);
    const canViewRequests = canAccessSection(activeUser.role, APP_SECTIONS.REQUEST);
    const navGroups = useMemo(() => getRoleNavGroups(NAV_GROUPS, activeUser.role), [activeUser.role]);
    const navItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);
    const routeEvaluation = useMemo(() => evaluateRouteAccess(activeUser, currentPathname), [activeUser, currentPathname]);
    const effectiveView = routeEvaluation.allowed ? routeEvaluation.route?.section ?? "dashboard" : null;
    const activeIncentives = useMemo(
        () => (incentives.every((x) => Array.isArray(x.allocations)) ? incentives : []),
        [incentives]
    );
    const visibleIncentives = useMemo(
        () => getIncentivesForUser(activeIncentives, activeUser),
        [activeIncentives, activeUser]
    );
    const selectedIncentive = selectedIncentiveId
        ? visibleIncentives.find((x) => x.id === selectedIncentiveId) ?? null
        : null;
    const dark = theme === "dark";
    const visibleNotes = useMemo(() => notes
        .filter((n) => isNotificationForUser(n, activeUser, activeIncentives))
        .map((n) => ({ ...n, _unread: isNotificationUnreadForUser(n, activeUser, activeIncentives) })), [notes, activeUser, activeIncentives]);
    const pendingCount = useMemo(
        () => countPendingActionsForUser(activeIncentives, activeUser),
        [activeIncentives, activeUser]
    );

    const dismissToast = useCallback((id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const say = useCallback((input) => {
        const id = nextToastId.current++;
        const nextToast = normalizeToastPayload(input, id);
        setToasts((prev) => [...prev.slice(-2), nextToast]);
    }, []);

    const fetchSnapshot = useCallback(async () => {
        const [usersList, incentivesList, notificationsList, settingsData] = await Promise.all([
            fetchWorkspaceUsers(isAdmin),
            fetchIncentivesList(),
            fetchNotificationsList(),
            canManageSettings ? fetchWorkspaceSettings() : Promise.resolve(null),
        ]);
        return { usersList, incentivesList, notificationsList, settingsData };
    }, [isAdmin, canManageSettings]);

    const applyWorkspaceSnapshot = useCallback((snapshot) => {
        updateWorkspaceUsers(snapshot.usersList);
        setIncentives(snapshot.incentivesList);
        setNotes(snapshot.notificationsList);
        if (snapshot.settingsData) {
            setAdminSettings({
                verifierDispatchMode: snapshot.settingsData.verifierDispatchMode,
                verifierDispatchDay: snapshot.settingsData.verifierDispatchDay,
                verifierDispatchDate: snapshot.settingsData.verifierDispatchDate,
            });
            onSettingsMetaChange?.(snapshot.settingsData);
        }
    }, [updateWorkspaceUsers, onSettingsMetaChange]);

    const refreshWorkspaceData = useCallback(async ({ silent = false } = {}) => {
        try {
            const snapshot = await fetchSnapshot();
            applyWorkspaceSnapshot(snapshot);
        }
        catch (err) {
            if (!silent && err?.status !== 401) {
                say({
                    variant: "error",
                    title: "Backend sync failed",
                    description: err?.message || "Unable to load workspace data from FastAPI.",
                });
            }
        }
    }, [fetchSnapshot, applyWorkspaceSnapshot, say]);

    useEffect(() => {
        let cancelled = false;
        fetchSnapshot()
            .then((snapshot) => {
                if (cancelled)
                    return;
                applyWorkspaceSnapshot(snapshot);
            })
            .catch((err) => {
                if (cancelled || err?.status === 401)
                    return;
                say({
                    variant: "error",
                    title: "Backend sync failed",
                    description: err?.message || "Unable to load workspace data from FastAPI.",
                });
            });
        return () => {
            cancelled = true;
        };
    }, [fetchSnapshot, applyWorkspaceSnapshot, say]);

    const nextScheduledReleaseMs = useMemo(() => activeIncentives.reduce((earliest, item) => {
        if (item?.approval?.stage !== APPROVAL_STAGES.VERIFIER_SCHEDULED)
            return earliest;
        const ts = new Date(item.approval.scheduledFor).getTime();
        if (!Number.isFinite(ts))
            return earliest;
        return earliest === null ? ts : Math.min(earliest, ts);
    }, null), [activeIncentives]);

    useEffect(() => {
        const onWake = () => {
            if (document.visibilityState === "visible") {
                refreshWorkspaceData({ silent: true });
            }
        };
        const timer = nextScheduledReleaseMs !== null
            ? window.setInterval(() => refreshWorkspaceData({ silent: true }), 60 * 1000)
            : null;
        window.addEventListener("focus", onWake);
        document.addEventListener("visibilitychange", onWake);
        return () => {
            if (timer !== null)
                window.clearInterval(timer);
            window.removeEventListener("focus", onWake);
            document.removeEventListener("visibilitychange", onWake);
        };
    }, [nextScheduledReleaseMs, refreshWorkspaceData]);

    const pendingAppBadgeCount = useMemo(
        () => countPendingActionsForUser(activeIncentives, activeUser),
        [activeIncentives, activeUser]
    );

    const prevPendingBadgeRef = useRef(0);

    useEffect(() => {
        const prev = prevPendingBadgeRef.current;
        prevPendingBadgeRef.current = pendingAppBadgeCount;
        syncAppUnreadBadge(pendingAppBadgeCount, {
            clearNotifications: prev > 0 && pendingAppBadgeCount === 0,
        });
        if (typeof document !== "undefined") {
            document.title = "CredFlow";
        }
    }, [pendingAppBadgeCount]);

    useEffect(() => {
        if (typeof navigator === "undefined" || !("serviceWorker" in navigator))
            return undefined;
        const onSwMessage = (event) => {
            const type = event.data?.type;
            if (type === "CREDFLOW_PUSH_RECEIVED") {
                refreshWorkspaceData({ silent: true });
            }
            else if (type === "CREDFLOW_NOTIFICATION_CLICK") {
                refreshWorkspaceData({ silent: true });
                const targetSection = canViewRequests ? APP_SECTIONS.REQUEST : APP_SECTIONS.INCENTIVE;
                if (canAccessSection(activeUser.role, targetSection)) {
                    setSelectedIncentiveId(null);
                    navigateToPath(getPathForSection(targetSection, activeUser));
                }
            }
        };
        navigator.serviceWorker.addEventListener("message", onSwMessage);
        return () => navigator.serviceWorker.removeEventListener("message", onSwMessage);
    }, [activeUser, canViewRequests, navigateToPath, refreshWorkspaceData]);

    const scrollBoardTop = () => {
        boardRef.current?.scrollTo({ top: 0 });
        if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches)
            window.scrollTo({ top: 0 });
    };

    useEffect(() => {
        const handlePopState = (event) => {
            if (!selectedIncentiveId || event.state?.[INCENTIVE_DETAIL_HISTORY_KEY])
                return;
            setSelectedIncentiveId(null);
            restoreIncentiveScrollRef.current =
                normalizePathname(window.location.pathname) ===
                getPathForSection(APP_SECTIONS.INCENTIVE, activeUser);
        };
        window.addEventListener("popstate", handlePopState);
        return () => window.removeEventListener("popstate", handlePopState);
    }, [activeUser, selectedIncentiveId]);

    useLayoutEffect(() => {
        if (selectedIncentiveId || !restoreIncentiveScrollRef.current)
            return;
        restoreIncentiveScrollRef.current = false;
        const { boardTop, windowTop } = incentiveListScrollRef.current;
        const timer = window.setTimeout(() => {
            window.requestAnimationFrame(() => {
                boardRef.current?.scrollTo({ top: boardTop });
                window.scrollTo({ top: windowTop });
            });
        }, 240);
        return () => window.clearTimeout(timer);
    }, [selectedIncentiveId]);

    const go = (sectionId) => {
        setTray(false);
        setRequestOpenTarget(null);
        if (!canAccessSection(activeUser.role, sectionId)) {
            say({
                variant: "error",
                title: "Access restricted",
                description: `Your ${activeUser.role} role cannot open this section.`,
            });
            setSelectedIncentiveId(null);
            navigateToPath(getDashboardRouteForUser(activeUser));
            scrollBoardTop();
            return;
        }
        if (selectedIncentiveId && window.history.state?.[INCENTIVE_DETAIL_HISTORY_KEY]) {
            const historyState = { ...window.history.state };
            delete historyState[INCENTIVE_DETAIL_HISTORY_KEY];
            window.history.replaceState(historyState, "", window.location.href);
            if (sectionId === APP_SECTIONS.INCENTIVE)
                restoreIncentiveScrollRef.current = true;
        }
        const targetPath = getPathForSection(sectionId, activeUser);
        if (sectionId === APP_SECTIONS.INCENTIVE)
            setSelectedIncentiveId(null);
        if (sectionId === effectiveView && currentPathname === targetPath) {
            scrollBoardTop();
            return;
        }
        setSelectedIncentiveId(null);
        navigateToPath(targetPath);
        scrollBoardTop();
    };

    const openIncentiveDetail = (record, initialTab = "allocations") => {
        if (!canViewIncentives)
            return;
        if (!selectedIncentiveId) {
            const incentivePath = getPathForSection(APP_SECTIONS.INCENTIVE, activeUser);
            const isIncentiveList = currentPathname === incentivePath;
            incentiveListScrollRef.current = {
                boardTop: isIncentiveList ? boardRef.current?.scrollTop ?? 0 : 0,
                windowTop: isIncentiveList ? window.scrollY : 0,
            };
        }
        setSelectedIncentiveTab(initialTab);
        setSelectedIncentiveId(record.id);
        const incentivePath = getPathForSection(APP_SECTIONS.INCENTIVE, activeUser);
        if (currentPathname !== incentivePath)
            navigateToPath(incentivePath);
        if (!window.history.state?.[INCENTIVE_DETAIL_HISTORY_KEY]) {
            window.history.pushState(
                { ...(window.history.state || {}), [INCENTIVE_DETAIL_HISTORY_KEY]: record.id },
                "",
                window.location.href
            );
        }
        scrollBoardTop();
    };

    const backToIncentiveList = () => {
        if (window.history.state?.[INCENTIVE_DETAIL_HISTORY_KEY]) {
            window.history.back();
            return;
        }
        setSelectedIncentiveId(null);
        restoreIncentiveScrollRef.current = true;
    };

    const openRequestFromDashboard = (record) => {
        if (!canViewRequests || !record?.id)
            return;
        const requestPath = getPathForSection(APP_SECTIONS.REQUEST, activeUser);
        setSelectedIncentiveId(null);
        setRequestOpenTarget({
            incentiveId: record.id,
            key: nextRequestOpenKey.current++,
        });
        if (currentPathname !== requestPath)
            navigateToPath(requestPath);
        scrollBoardTop();
    };

    const saveIncentive = async (record) => {
        if (!canCreateIncentive) {
            setDialog(null);
            say({
                variant: "error",
                title: "Permission required",
                description: "Only Admin can create incentive records.",
            });
            return;
        }
        try {
            const created = await createIncentiveRecord(record);
            setIncentives((prev) => [created, ...prev]);
            const nextNotes = await fetchNotificationsList();
            setNotes(nextNotes);
            setDialog(null);
            const scheduledDateLabel = formatScheduledReleaseDate(created.approval?.scheduledFor);
            say(created.approval?.stage === APPROVAL_STAGES.VERIFIER_SCHEDULED
                ? {
                    variant: "info",
                    title: "Incentive scheduled",
                    description: scheduledDateLabel
                        ? `Held and scheduled for Verifier on ${scheduledDateLabel}.`
                        : "Saved as Scheduled. Long press to select and send immediately to Verifier.",
                }
                : {
                    variant: "success",
                    title: "Incentive submitted",
                    description: "Sent to Verifier for review.",
                });
        }
        catch (err) {
            say({
                variant: "error",
                title: "Unable to save incentive",
                description: err?.message || "Failed to save incentive to PostgreSQL.",
            });
        }
    };

    const applyIncentiveEdit = async (record) => {
        const updated = await updateIncentiveRecord(record.id, record);
        setIncentives((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        return updated;
    };

    const dispatchScheduledNow = async (incentiveIds) => {
        if (!canCreateIncentive || !Array.isArray(incentiveIds) || incentiveIds.length === 0)
            return false;
        try {
            const updatedRows = await dispatchScheduledIncentivesNow(incentiveIds);
            if (updatedRows.length > 0) {
                const updatedMap = new Map(updatedRows.map((row) => [row.id, row]));
                setIncentives((prev) => prev.map((item) => updatedMap.get(item.id) ?? item));
                const nextNotes = await fetchNotificationsList();
                setNotes(nextNotes);
            }
            say({
                variant: "success",
                title: "Sent to Verifier",
                description: `${updatedRows.length} ${updatedRows.length === 1 ? "incentive was" : "incentives were"} sent immediately to Verifier.`,
            });
            return true;
        }
        catch (err) {
            say({
                variant: "error",
                title: "Unable to send incentives",
                description: err?.message || "Failed to dispatch selected scheduled incentives.",
            });
            return false;
        }
    };

    const handleExportIncentives = async ({ reportType, incentiveIds }) => {
        if (!canCreateIncentive || activeUser?.role !== "Admin")
            return false;
        try {
            const { blob, filename } = await exportIncentivesReportApi({
                reportType,
                incentiveIds,
            });
            const objectUrl = window.URL.createObjectURL(blob);
            const link = document.createElement("a");
            link.href = objectUrl;
            link.download = filename;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 1500);
            say({
                variant: "success",
                title: reportType === "pending_report" ? "Pending Report Ready" : "Incentive Report Ready",
                description: `Downloaded ${filename}`,
            });
            return true;
        }
        catch (err) {
            say({
                variant: "error",
                title: "Export failed",
                description: err?.message || "Unable to generate Excel report.",
            });
            return false;
        }
    };

    const saveScheduledIncentiveEdit = async (record) => {
        const existing = activeIncentives.find((item) => item.id === record.id);
        if (
            !canManageSettings ||
            !existing ||
            !isScheduledIncentive(existing)
        ) {
            setScheduledEditRecord(null);
            say({
                variant: "error",
                title: "Unable to edit request",
                description: "Only Admin can edit requests that are still scheduled for Verifier.",
            });
            return;
        }
        try {
            const updated = await applyIncentiveEdit(record);
            setScheduledEditRecord(null);
            const updatedScheduleLabel = formatScheduledReleaseDate(updated.approval?.scheduledFor);
            say(updated.approval?.stage === APPROVAL_STAGES.VERIFIER_PENDING
                ? {
                    variant: "success",
                    title: "Incentive sent to Verifier",
                    description: "Disbursed date dispatch window arrived; forwarded to Verifier.",
                }
                : {
                    variant: "success",
                    title: "Scheduled request updated",
                    description: updatedScheduleLabel
                        ? `Updated and scheduled for Verifier on ${updatedScheduleLabel}.`
                        : "The request details were updated cleanly.",
                });
        }
        catch (err) {
            say({
                variant: "error",
                title: "Unable to edit request",
                description: err?.message || "Failed to update scheduled request.",
            });
        }
    };

    const saveVerifierIncentiveEdit = async (record, { allocations }) => {
        if (activeUser?.role !== "Verifier") {
            setVerifierEditRecord(null);
            say({
                variant: "error",
                title: "Permission required",
                description: "Only Verifier can edit allocations on verification requests.",
            });
            return;
        }
        const updated = await verifierUpdateIncentiveAllocations(record.id, {
            allocations,
            approve: false,
        });
        setIncentives((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
        setVerifierEditRecord(null);
        say({
            variant: "success",
            title: "Allocations updated",
            description: "Saved company allocation changes. Approve in Incentive Details to forward to Partner.",
        });
    };

    const saveIncentiveEdit = async (record) => {
        const existing = activeIncentives.find((item) => item.id === record.id);
        if (!canEditIncentive || !existing || !isScheduledIncentive(existing)) {
            setDialog(null);
            say({
                variant: "error",
                title: "Unable to edit incentive",
                description: !canEditIncentive
                    ? "Only Admin can edit incentive records."
                    : "Only Scheduled incentive records can be edited.",
            });
            return;
        }
        try {
            const updated = await applyIncentiveEdit(record);
            setDialog(null);
            const updatedScheduleLabel = formatScheduledReleaseDate(updated.approval?.scheduledFor);
            say(updated.approval?.stage === APPROVAL_STAGES.VERIFIER_PENDING
                ? {
                    variant: "success",
                    title: "Incentive sent to Verifier",
                    description: `${record.clientName || record.recipient || "Incentive"} was forwarded to Verifier for review.`,
                }
                : {
                    variant: "success",
                    title: "Scheduled incentive updated",
                    description: updatedScheduleLabel
                        ? `${record.clientName || record.recipient || "Incentive"} scheduled for ${updatedScheduleLabel}.`
                        : `${record.clientName || record.recipient || "Incentive"} details were updated.`,
                });
        }
        catch (err) {
            say({
                variant: "error",
                title: "Unable to edit incentive",
                description: err?.message || "Failed to update scheduled incentive.",
            });
        }
    };

    const handleIncentiveDecision = async (record, decision, note = "") => {
        try {
            const updatedRecord = await submitIncentiveDecision(record.id, decision, note);
            setIncentives((prev) => prev.map((item) => (item.id === updatedRecord.id ? updatedRecord : item)));
            const nextNotes = await fetchNotificationsList();
            setNotes(nextNotes);
            const approved = decision === "approved";
            const stage = updatedRecord.approval?.stage;
            const nextLabel =
                approved && stage === APPROVAL_STAGES.PARTNER_PENDING
                    ? "Sent to Partner"
                    : approved && stage === APPROVAL_STAGES.MD_PENDING
                      ? "Sent to MD"
                      : approved && stage === APPROVAL_STAGES.ACCOUNTS_PENDING
                        ? "Sent to Accounts"
                        : approved && stage === APPROVAL_STAGES.ACCOUNTS_PAID
                          ? "Paid"
                          : !approved
                            ? `Declined by ${activeUser.role}`
                            : "Updated";
            say(
              nextLabel === "Paid"
                ? {
                    variant: "success",
                    title: "Payout completed",
                    description: "Accounts confirmed the payout as Paid.",
                }
                : nextLabel.startsWith("Sent to ")
                  ? {
                      variant: "success",
                      title: "Request approved",
                      description: `Approved and forwarded to ${nextLabel.slice("Sent to ".length)}.`,
                  }
                  : nextLabel.startsWith("Declined")
                    ? {
                        variant: "warning",
                        title: "Request declined",
                        description: nextLabel,
                    }
                    : {
                        variant: "info",
                        title: "Status updated",
                        description: nextLabel,
                    }
            );
        }
        catch (err) {
            say({
                variant: "error",
                title: "Unable to update status",
                description: err?.message || "Failed to submit approval decision.",
            });
        }
    };

    const saveUser = async (record) => {
        if (!canManageUsers) {
            setDialog(null);
            say({
                variant: "error",
                title: "Permission required",
                description: "Only Admin can manage workspace users.",
            });
            return;
        }
        try {
            if (dialog && typeof dialog === "object" && dialog.kind === "edit-user") {
                const targetId = dialog.user.id;
                const updated = await updateWorkspaceUser(targetId, {
                    ...record,
                    task: `${record.role} · ${record.empCode}`,
                });
                updateWorkspaceUsers((list) => list.map((u) => (u.id === targetId ? updated : u)));
                if (targetId === activeUser.id) {
                    onCurrentUserUpdate?.(updated);
                }
                setDialog(null);
                say({
                    variant: "success",
                    title: "User updated",
                    description: `${updated.name} (${updated.role}) details were saved.`,
                });
                return;
            }
            const created = await createWorkspaceUser({
                ...record,
                tint: TINTS[workspaceUsers.length % TINTS.length],
                state: "done",
                task: `${record.role} · ${record.empCode}`,
            });
            updateWorkspaceUsers((u) => [created, ...u]);
            setDialog(null);
            say({
                variant: "success",
                title: "User added",
                description: `${created.name} has been added as ${created.role}.`,
            });
        }
        catch (err) {
            say({
                variant: "error",
                title: "Unable to save user",
                description: err?.message || "Failed to save user to PostgreSQL.",
            });
        }
    };

    const deleteUser = async (user) => {
        if (!canManageUsers) {
            setDialog(null);
            say({
                variant: "error",
                title: "Permission required",
                description: "Only Admin can remove workspace users.",
            });
            return;
        }
        if (user.id === activeUser.id) {
            setDialog(null);
            say({
                variant: "error",
                title: "Action not allowed",
                description: "Cannot delete the currently signed-in account.",
            });
            return;
        }
        try {
            await deleteWorkspaceUser(user.id);
            updateWorkspaceUsers((list) => list.filter((u) => u.id !== user.id));
            setDialog(null);
            say({
                variant: "info",
                title: "User removed",
                description: `${user.name} was removed from workspace users.`,
            });
        }
        catch (err) {
            setDialog(null);
            say({
                variant: "error",
                title: "Unable to delete user",
                description: err?.message || "Failed to remove user from PostgreSQL.",
            });
        }
    };

    const deleteIncentive = async (record) => {
        if (!canDeleteIncentive) {
            setDialog(null);
            say({
                variant: "error",
                title: "Permission required",
                description: "Only Admin can delete incentive records.",
            });
            return;
        }
        try {
            await deleteIncentiveRecord(record.id);
            setIncentives((list) => {
                const base = list.every((x) => Array.isArray(x.allocations)) ? list : [];
                return base.filter((item) => item.id !== record.id);
            });
            setNotes((prev) => prev.filter((n) => n.incentiveId !== record.id));
            if (selectedIncentiveId === record.id)
                setSelectedIncentiveId(null);
            setDialog(null);
            say({
                variant: "info",
                title: "Incentive removed",
                description: `${record.clientName || record.recipient || "Incentive"} was deleted from payouts.`,
            });
        }
        catch (err) {
            setDialog(null);
            say({
                variant: "error",
                title: "Unable to delete incentive",
                description: err?.message || "Failed to delete incentive from PostgreSQL.",
            });
        }
    };

    const handleUpdateAdminSettings = async (patch) => {
        if (!canManageSettings)
            return;
        const nextSettings = {
            workspaceName,
            accent: accentProp,
            userName: activeUser.name,
            ...adminSettings,
            ...patch,
        };
        try {
            const saved = await updateWorkspaceSettings(nextSettings);
            setAdminSettings({
                verifierDispatchMode: saved.verifierDispatchMode,
                verifierDispatchDay: saved.verifierDispatchDay,
                verifierDispatchDate: saved.verifierDispatchDate,
            });
            onSettingsMetaChange?.(saved);
            const chosen = VERIFIER_DISPATCH_OPTIONS.find((opt) => opt.value === saved.verifierDispatchMode);
            say({
                variant: "success",
                title: "Settings updated",
                description: chosen
                    ? `New incentives will dispatch to Verifier: ${chosen.label}.`
                    : "Verifier dispatch schedule updated.",
            });
        }
        catch (err) {
            say({
                variant: "error",
                title: "Unable to update settings",
                description: err?.message || "Failed to save settings to PostgreSQL.",
            });
        }
    };

    const handleThemeChange = (nextTheme) => {
        setTheme(nextTheme);
        onThemeChange?.(nextTheme);
    };

    const rootStyle = { "--fy-a": accentProp };

    return (<MotionConfig reducedMotion="user">
      <PortalContext.Provider value={rootRef}>
      <div ref={rootRef} className={`fy-root ${dark ? "fy-dark" : ""} w-full overflow-x-clip ${className}`} style={rootStyle}>
        <div className="flex min-h-[100dvh] w-full gap-3 p-1.5 min-[400px]:p-2 sm:gap-[14px] sm:p-[14px] lg:h-[100dvh] lg:min-h-0 lg:overflow-hidden">
          <Sidebar view={effectiveView} onGo={go} workspaceName={workspaceName} onLogout={onLogout} navGroups={navGroups}/>

          <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:gap-3 lg:min-h-0">
            <motion.header initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: E_OUT, delay: 0.08 }} className="relative z-30 flex items-center gap-1 min-[400px]:gap-1.5 rounded-[18px] bg-muted p-1.5 min-[400px]:p-2 sm:gap-3 sm:rounded-[26px] sm:px-4 sm:py-2.5">
              <span className="flex flex-none items-center gap-2 lg:hidden" title={workspaceName}>
                <CredFlowLogo className="size-8 min-[400px]:size-9"/>
                <span className="min-w-0 max-w-[72px] leading-none min-[400px]:max-w-[96px]">
                  <span className="block truncate text-[11px] font-bold tracking-[-0.03em] text-foreground min-[400px]:text-[12px]">{workspaceName}</span>
                  <span className="mt-1 hidden truncate text-[8px] font-medium text-[var(--fy-faint)] min-[400px]:block">Loan &amp; Incentive Portal</span>
                </span>
              </span>
              <form role="search" className="relative min-w-0 flex-1 sm:max-w-[380px] 2xl:max-w-[440px]" onSubmit={(e) => e.preventDefault()}>
                <label htmlFor="fy-search" className="sr-only">
                  Search projects, tasks and people
                </label>
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-[15px] w-[15px] -translate-y-1/2 text-foreground min-[400px]:left-3 min-[400px]:h-[16px] min-[400px]:w-[16px] sm:left-4 sm:h-5 sm:w-5" aria-hidden="true"/>
                <input ref={searchRef} id="fy-search" type="search" autoComplete="off" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => {
            if (e.key === "Escape")
                setQuery("");
        }} placeholder={effectiveView === "incentive" ? "Search incentives" : effectiveView === "request" ? "Search requests" : effectiveView === "users" ? "Search users" : effectiveView === "settings" ? "Search settings" : effectiveView === "dashboard" ? "Search dashboard" : "Search"} className="h-9 w-full rounded-full border-0 bg-card pl-8 pr-2.5 text-[13px] text-foreground outline-none placeholder:text-[var(--fy-faint)] focus-visible:shadow-[0_0_0_3px_var(--muted),0_0_0_5px_var(--fy-600)] min-[400px]:h-9.5 min-[400px]:pl-9 min-[400px]:pr-3 min-[400px]:text-[13.5px] sm:h-11 sm:pl-11 sm:pr-4 sm:text-[15px] [&::-webkit-search-cancel-button]:hidden"/>
              </form>
              <div className="ml-auto flex shrink-0 items-center gap-1 min-[400px]:gap-1.5 sm:gap-2.5">
                <motion.button type="button" whileHover={{ y: -2 }} onClick={() => handleThemeChange(dark ? "light" : "dark")} aria-label={dark ? "Switch to light theme" : "Switch to dark theme"} className="fy-focus relative grid h-8.5 w-8.5 place-items-center overflow-hidden rounded-full bg-card min-[400px]:h-9.5 min-[400px]:w-9.5 sm:h-11 sm:w-11">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span key={theme} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -8, opacity: 0 }} transition={{ duration: 0.3, ease: E_OUT }}>
                      {dark ? <Sun className="h-[16px] w-[16px] min-[400px]:h-[17px] min-[400px]:w-[17px] sm:h-5 sm:w-5" strokeWidth={1.8}/> : <Moon className="h-[16px] w-[16px] min-[400px]:h-[17px] min-[400px]:w-[17px] sm:h-5 sm:w-5" strokeWidth={1.8}/>}
                    </motion.span>
                  </AnimatePresence>
                </motion.button>
                <div className="sm:relative">
                  <motion.button ref={bellRef} type="button" whileHover={{ y: -1 }} whileTap={{ scale: 0.96 }} onClick={() => setTray((o) => !o)} aria-expanded={tray} aria-label={pendingCount > 0 ? `Notifications, ${pendingCount} pending approvals` : "Notifications"} className={`fy-focus relative grid h-8.5 w-8.5 place-items-center rounded-full border transition-[background-color,border-color,box-shadow] min-[400px]:h-9.5 min-[400px]:w-9.5 sm:h-11 sm:w-11 ${tray ? "border-[color-mix(in_srgb,var(--fy-600)_34%,var(--border))] bg-[var(--fy-soft)] shadow-[0_0_0_3px_color-mix(in_srgb,var(--fy-soft)_65%,transparent)]" : "border-border/70 bg-card shadow-[0_1px_2px_rgb(19_26_21/0.05)] hover:border-[color-mix(in_srgb,var(--fy-600)_30%,var(--border))] hover:bg-[var(--fy-soft)]"}`}>
                    <Bell className="h-[16px] w-[16px] text-foreground/80 min-[400px]:h-[17px] min-[400px]:w-[17px] sm:h-5 sm:w-5" strokeWidth={1.8}/>
                    <AnimatePresence>
                      {pendingCount > 0 ? (<motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 500, damping: 24 }} aria-hidden="true" className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-card bg-[var(--fy-rose)] px-1 text-[10px] font-bold leading-none text-white shadow-[0_2px_5px_rgb(0_0_0/0.2)]">
                        {pendingCount > 99 ? "99+" : pendingCount}
                      </motion.span>) : null}
                    </AnimatePresence>
                  </motion.button>
                  <AnimatePresence>
                    {tray ? (<Tray notes={visibleNotes} pendingCount={pendingCount} bellRef={bellRef} viewAllLabel={canViewRequests ? "View All Requests" : canViewIncentives ? "View Incentives" : "Go to Dashboard"} onClose={() => setTray(false)} onViewAll={() => {
                    const updated = markNotificationsReadForUser(notes, activeUser);
                    setNotes(updated);
                    markAllNotificationsReadApi().catch(() => {});
                    setTray(false);
                    go(canViewRequests ? APP_SECTIONS.REQUEST : canViewIncentives ? APP_SECTIONS.INCENTIVE : APP_SECTIONS.DASHBOARD);
                }} onOpen={async (n) => {
                    const updated = markNotificationsReadForUser(notes, activeUser, n.id);
                    setNotes(updated);
                    markNotificationReadApi(n.id).catch(() => {});
                    setTray(false);

                    let target = n.incentiveId
                        ? activeIncentives.find((item) => item.id === n.incentiveId) ?? null
                        : null;

                    if (n.incentiveId && !target) {
                        try {
                            const snapshot = await fetchSnapshot();
                            applyWorkspaceSnapshot(snapshot);
                            target = snapshot.incentivesList.find((item) => item.id === n.incentiveId) ?? null;
                        } catch {
                            target = null;
                        }
                    }

                    if (isAccounts && canViewIncentives && n.incentiveId) {
                        if (target) {
                            setRequestOpenTarget(null);
                            openIncentiveDetail(target, "allocations");
                            return;
                        }
                        go(APP_SECTIONS.INCENTIVE);
                        return;
                    }
                    if (!isAdmin && canViewRequests && n.incentiveId) {
                        if (target) {
                            openRequestFromDashboard(target);
                            return;
                        }
                    }
                    if (canViewIncentives && n.openDetail && n.incentiveId && target) {
                        openIncentiveDetail(target, n.initialTab || "status");
                        return;
                    }
                    go(canViewRequests ? APP_SECTIONS.REQUEST : canViewIncentives ? APP_SECTIONS.INCENTIVE : APP_SECTIONS.DASHBOARD);
                }}/>) : null}
                  </AnimatePresence>
                </div>
                <div ref={accountRef} className="relative flex items-center gap-2 rounded-full py-0.5 pl-0.5 pr-0.5 md:gap-2.5 lg:gap-3 lg:pr-1">
                  <button ref={accountButtonRef} type="button" aria-haspopup="dialog" aria-expanded={accountMenuOpen} aria-label={`${me}, ${profile.role} account options`} onClick={() => setAccountMenuOpen((open) => !open)} className="fy-focus grid size-8.5 flex-none place-items-center rounded-full min-[400px]:size-9.5 sm:size-10">
                    <Avatar name={me} tint={profile.tint ?? "#f4c9b4"} size={36}/>
                  </button>
                  <div className="hidden md:grid md:justify-items-start lg:justify-items-center md:gap-0.5 lg:gap-1">
                    <span className="max-w-[140px] truncate text-center text-[13.5px] font-medium leading-tight lg:max-w-[180px] lg:text-[14.5px] 2xl:text-[15px]">{me}</span>
                    <RoleBadge role={profile.role} className="h-[18px] px-2 py-0 text-[10px] leading-none"/>
                  </div>
                  <AnimatePresence>
                    {accountMenuOpen ? (<motion.div role="dialog" aria-label="Account options" initial={{ opacity: 0, y: -5, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4, scale: 0.98 }} transition={{ duration: 0.16 }} className="absolute right-0 top-[calc(100%+10px)] z-50 w-[min(280px,calc(100vw-32px))] origin-top-right overflow-hidden rounded-xl border border-border bg-card p-1.5 text-foreground shadow-[var(--fy-pop)]">
                      <div className="border-b border-border/80 px-3 py-2.5">
                        <p className="truncate text-sm font-semibold">{me}</p>
                        <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
                        <RoleBadge role={profile.role} className="mt-2 h-[20px] px-2 text-[10px]"/>
                      </div>
                      {onLogout ? (<button type="button" onClick={() => { setAccountMenuOpen(false); onLogout(); }} className="fy-focus flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-left text-sm font-medium text-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]">
                        <LogOut className="size-4" strokeWidth={1.8}/>
                        Sign out
                      </button>) : null}
                    </motion.div>) : null}
                  </AnimatePresence>
                </div>
              </div>
            </motion.header>

            <motion.main ref={(el) => {
            boardRef.current = el;
        }} layoutScroll aria-labelledby={effectiveView ? `fy-h-${effectiveView}` : undefined} className="fy-scroll min-w-0 flex-1 rounded-[22px] bg-muted px-2.5 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-4 sm:rounded-[26px] sm:px-5 sm:pt-5 lg:min-h-0 lg:overflow-y-auto lg:pb-[18px] 2xl:px-[22px] 2xl:pb-[22px]">
              <ProtectedRoute user={activeUser} pathname={currentPathname} onGoSection={go}>
                <AnimatePresence mode="wait">
                  <motion.div key={effectiveView === "incentive" && selectedIncentive && !isAccounts ? `incentive-detail-${selectedIncentive.id}` : `${activeUser.role}-${effectiveView}`} variants={viewV} initial="hidden" animate="show" exit="exit" className="mx-auto w-full max-w-[1680px] lg:flex lg:min-h-full lg:flex-col">
                    {effectiveView === "dashboard" ? (<RoleDashboardView q={q} incentives={activeIncentives} workspaceUsers={workspaceUsers} currentUser={activeUser} onGo={go} onDialog={setDialog} onOpenIncentive={(record) => openIncentiveDetail(record, "allocations")} onOpenRequest={openRequestFromDashboard}/>) : effectiveView === "incentive" && canViewIncentives ? (selectedIncentive && !isAccounts ? (<IncentiveDetailView key={`incentive-detail-${selectedIncentive.id}`} record={selectedIncentive} workspaceUsers={workspaceUsers} currentUser={activeUser} initialTab={selectedIncentiveTab} onBack={backToIncentiveList} onDecision={handleIncentiveDecision}/>) : (<>
                          <IncentiveView q={q} incentives={visibleIncentives} viewerRole={activeUser.role} canCreate={canCreateIncentive} canEdit={canEditIncentive} canDelete={canDeleteIncentive} onDialog={setDialog} onView={openIncentiveDetail} onEdit={(record) => setDialog({ kind: "edit-incentive", record })} onDelete={(record) => setDialog({ kind: "delete-incentive", record })} onDispatchNow={dispatchScheduledNow} onExport={handleExportIncentives} accent={accentProp} dark={dark}/>
                          {isAccounts ? (<IncentiveRequestDetailsModal record={selectedIncentive} currentUser={activeUser} workspaceUsers={workspaceUsers} onClose={() => setSelectedIncentiveId(null)} onDecision={handleIncentiveDecision}/>) : null}
                        </>)) : effectiveView === "request" && canViewRequests ? (<MyRequestsView q={q} incentives={activeIncentives} currentUser={activeUser} workspaceUsers={workspaceUsers} requestOpenTarget={requestOpenTarget} onEditScheduled={canManageSettings ? setScheduledEditRecord : undefined} onEditVerifier={activeUser?.role === "Verifier" ? setVerifierEditRecord : undefined} onDecision={handleIncentiveDecision}/>) : effectiveView === "users" && canManageUsers ? (<UsersView q={q} users={workspaceUsers} currentUserId={activeUser.id} onDialog={setDialog} onView={(user) => setDialog({ kind: "view-user", user })} onEdit={(user) => setDialog({ kind: "edit-user", user })} onDelete={(user) => setDialog({ kind: "delete-user", user })}/>) : effectiveView === "settings" && canManageSettings ? (<AdminSettingsView workspaceName={workspaceName} settings={adminSettings} onUpdateSettings={handleUpdateAdminSettings}/>) : null}
                  </motion.div>
                </AnimatePresence>
              </ProtectedRoute>
            </motion.main>
          </div>
        </div>

        <TabBar view={effectiveView} onGo={go} navItems={navItems}/>

        <AnimatePresence>
          {verifierEditRecord && activeUser?.role === "Verifier" ? (
            <VerifierEditDialog
              key={`verifier-edit-${verifierEditRecord.id}`}
              record={verifierEditRecord}
              onClose={() => setVerifierEditRecord(null)}
              onSave={saveVerifierIncentiveEdit}
            />
          ) : scheduledEditRecord && canManageSettings ? (
            <IncentiveRecordDialog
              key={`edit-scheduled-${scheduledEditRecord.id}`}
              today={today}
              people={people}
              recipients={recipientUsers}
              partners={partners}
              initialRecord={scheduledEditRecord}
              onClose={() => setScheduledEditRecord(null)}
              onSave={saveScheduledIncentiveEdit}
            />
          ) : dialog === "incentive" && canCreateIncentive ? (<IncentiveRecordDialog key="incentive" today={today} people={people} recipients={recipientUsers} partners={partners} dispatchMode={adminSettings.verifierDispatchMode} dispatchDay={adminSettings.verifierDispatchDay} onClose={() => setDialog(null)} onSave={saveIncentive}/>) : dialog && typeof dialog === "object" && dialog.kind === "edit-incentive" && canEditIncentive && isScheduledIncentive(dialog.record) ? (<IncentiveRecordDialog key={`edit-incentive-${dialog.record.id}`} today={today} people={people} recipients={recipientUsers} partners={partners} initialRecord={dialog.record} onClose={() => setDialog(null)} onSave={saveIncentiveEdit}/>) : dialog === "user" && canManageUsers ? (<AddUserDialog key="user" existingUsers={workspaceUsers} onClose={() => setDialog(null)} onSave={saveUser}/>) : dialog && typeof dialog === "object" && dialog.kind === "view-user" && canManageUsers ? (<UserDetailsDialog key={`view-user-${dialog.user.id}`} user={dialog.user} currentUserId={activeUser.id} incentives={activeIncentives} onClose={() => setDialog(null)} onEdit={(user) => setDialog({ kind: "edit-user", user })} onDelete={(user) => setDialog({ kind: "delete-user", user })}/>) : dialog && typeof dialog === "object" && dialog.kind === "edit-user" && canManageUsers ? (<AddUserDialog key={`edit-user-${dialog.user.id}`} existingUsers={workspaceUsers} initialUser={dialog.user} onClose={() => setDialog(null)} onSave={saveUser}/>) : dialog && typeof dialog === "object" && dialog.kind === "delete-user" && canManageUsers ? (<ConfirmDeleteDialog key={`delete-user-${dialog.user.id}`} title="Delete User" subject={dialog.user.name} detail="from workspace users?" confirmLabel="Delete User" onClose={() => setDialog(null)} onConfirm={() => deleteUser(dialog.user)}/>) : dialog && typeof dialog === "object" && dialog.kind === "delete-incentive" && canDeleteIncentive ? (<ConfirmDeleteDialog key={`delete-incentive-${dialog.record.id}`} title="Delete Incentive" subject={dialog.record.clientName || dialog.record.recipient || "this record"} detail="from incentive payouts?" confirmLabel="Delete Incentive" onClose={() => setDialog(null)} onConfirm={() => deleteIncentive(dialog.record)}/>) : null}
        </AnimatePresence>

        <Toaster toasts={toasts} onDismiss={dismissToast}/>
      </div>
      </PortalContext.Provider>
    </MotionConfig>);
}
