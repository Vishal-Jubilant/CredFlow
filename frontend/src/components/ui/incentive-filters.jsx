import { createContext, useContext, useMemo, useState } from "react";
import { Award, Building2, CalendarDays, Check, ChevronDown, ListFilter, UserRound, Users } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { COMPANY_CODES, DAILY_INT_TYPE, INCENTIVE_TYPES } from "@/lib/workflow";

export { INCENTIVE_TYPES };

export const COMPANIES = COMPANY_CODES;

export const PortalContext = createContext(null);

export function FySelect({
  id,
  ariaLabel,
  value,
  onValueChange,
  options,
  placeholder = "Select...",
  emptyText = "No options available.",
  leading,
  variant = "default",
  disabled = false,
  title,
  className = "",
  popupClassName = "",
}) {
  const portalRef = useContext(PortalContext);
  const selectedOption = useMemo(
    () => options.find((o) => o.value === value),
    [options, value]
  );
  const triggerBase =
    variant === "modern"
      ? "h-11 w-full rounded-xl border border-input bg-card px-3.5 text-[13.5px] font-medium text-foreground shadow-[0_1px_2px_0_rgb(13_24_17/0.03)] transition-all hover:border-foreground/20 focus-visible:border-[var(--fy-600)] focus-visible:bg-card focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_srgb,var(--fy-600)_14%,transparent)] data-[size=default]:h-11 dark:bg-card dark:hover:border-foreground/20 dark:hover:bg-card dark:focus-visible:bg-card"
      : variant === "compact"
        ? "h-9 w-full rounded-xl border border-border/80 bg-card px-2.5 text-[13px] font-medium text-foreground shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] transition-[border-color,box-shadow,background-color] hover:border-[color-mix(in_srgb,var(--foreground)_20%,var(--border))] focus-visible:border-[var(--fy-600)] focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)] data-[size=default]:h-9 dark:bg-card dark:hover:bg-card"
        : "h-10 w-full rounded-lg border border-input bg-card px-3 text-[13.5px] font-medium text-foreground shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] transition-[border-color,box-shadow,background-color] hover:border-[color-mix(in_srgb,var(--foreground)_20%,var(--border))] focus-visible:border-[var(--fy-600)] focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)] data-[size=default]:h-10 dark:bg-card dark:hover:bg-card";

  return (
    <Select
      value={value || null}
      disabled={disabled}
      onValueChange={(next) => {
        if (!disabled) onValueChange(next ?? "");
      }}
    >
      <SelectTrigger
        id={id}
        aria-label={ariaLabel}
        title={title}
        className={`${triggerBase} ${disabled ? "disabled:cursor-not-allowed disabled:bg-muted/45 disabled:opacity-80 hover:border-input dark:disabled:bg-muted/30 dark:disabled:hover:bg-muted/30" : ""} ${className}`}
      >
        <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
          <span className="flex min-w-0 flex-1 items-center gap-2.5">
            {selectedOption?.dot ? (
              <span aria-hidden="true" className={`size-2.5 flex-none rounded-full ${selectedOption.dot}`} />
            ) : (
              leading
            )}
            <SelectValue placeholder={placeholder} className="truncate">
              {(val) =>
                val ? (
                  <span className="truncate text-foreground">{selectedOption?.label ?? val}</span>
                ) : (
                  <span className="truncate font-normal text-muted-foreground/75">{placeholder}</span>
                )
              }
            </SelectValue>
          </span>
          {selectedOption?.meta ? (
            <span className="flex-none rounded-md bg-[var(--fy-soft)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
              {selectedOption.meta}
            </span>
          ) : null}
        </span>
      </SelectTrigger>
      <SelectContent container={portalRef} align="start" sideOffset={6} className={popupClassName}>
        {options.length > 0 ? (
          options.map((o) => (
            <SelectItem
              key={o.value}
              value={o.value}
              label={o.label}
              disabled={Boolean(o.disabled)}
              className={
                o.disabled
                  ? "pr-2.5 data-disabled:opacity-100 data-disabled:data-[highlighted]:bg-muted/50 data-disabled:data-[highlighted]:text-muted-foreground"
                  : undefined
              }
            >
              <span className={o.disabled ? "flex items-center gap-2.5 opacity-55" : "flex items-center gap-2.5"}>
                {o.dot ? <span aria-hidden="true" className={`size-2.5 flex-none rounded-full ${o.dot}`} /> : null}
                <span>{o.label}</span>
              </span>
              {o.disabledReason ? (
                <span className="rounded-md border border-border/80 bg-muted/90 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  {o.disabledReason}
                </span>
              ) : o.meta ? (
                <span className="rounded-full bg-[var(--fy-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">
                  {o.meta}
                </span>
              ) : null}
            </SelectItem>
          ))
        ) : (
          <p className="px-3 py-2.5 text-center text-[12px] leading-snug text-muted-foreground">
            {emptyText}
          </p>
        )}
      </SelectContent>
    </Select>
  );
}

export function FyMultiSelect({
  id,
  ariaLabel,
  value = [],
  onValueChange,
  options = [],
  placeholder = "All",
  emptyText = "No options available.",
  leading,
  className = "",
  popupClassName = "",
}) {
  const portalRef = useContext(PortalContext);
  const [open, setOpen] = useState(false);

  const selectedValues = useMemo(
    () => (Array.isArray(value) ? value : value && value !== "all" ? [value] : []),
    [value]
  );
  const allOption = useMemo(() => options.find((o) => o.value === "all"), [options]);
  const itemOptions = useMemo(() => options.filter((o) => o.value !== "all"), [options]);
  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);
  const selectedOptions = useMemo(
    () => itemOptions.filter((o) => selectedSet.has(o.value)),
    [itemOptions, selectedSet]
  );
  const allLabel = allOption?.label || placeholder;

  const toggleOption = (optionValue) => {
    if (selectedSet.has(optionValue)) {
      onValueChange(selectedValues.filter((v) => v !== optionValue));
    } else {
      onValueChange([...selectedValues, optionValue]);
    }
  };

  const singleSelectedDot =
    selectedOptions.length === 1 ? selectedOptions[0]?.dot : null;
  const triggerTitle =
    selectedOptions.length > 0
      ? selectedOptions.map((o) => o.label).join(", ")
      : allLabel;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        id={id}
        type="button"
        aria-label={ariaLabel}
        title={triggerTitle}
        className={`group fy-focus flex h-9 w-full items-center justify-between gap-1 rounded-xl border bg-card px-2 text-[12.5px] font-medium text-foreground shadow-[0_1px_2px_0_rgb(19_26_21/0.04)] transition-[border-color,box-shadow,background-color] whitespace-nowrap select-none hover:border-[color-mix(in_srgb,var(--foreground)_20%,var(--border))] focus-visible:border-[var(--fy-600)] focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_srgb,var(--fy-600)_15%,transparent)] sm:px-2.5 sm:text-[13px] dark:bg-card dark:hover:bg-card ${
          selectedOptions.length > 0
            ? "border-[color-mix(in_srgb,var(--fy-600)_45%,var(--border))]"
            : "border-border/80"
        } ${className}`}
      >
        <span className="flex min-w-0 flex-1 items-center justify-between gap-1 sm:gap-1.5">
          <span className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
            {singleSelectedDot ? (
              <span aria-hidden="true" className={`size-2.5 flex-none rounded-full ${singleSelectedDot}`} />
            ) : (
              leading
            )}
            <span className="truncate text-foreground">
              {selectedOptions.length > 0 ? selectedOptions[0].label : allLabel}
            </span>
          </span>
          {selectedOptions.length > 1 ? (
            <span className="flex-none rounded-md bg-[var(--fy-soft)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
              +{selectedOptions.length - 1}
            </span>
          ) : null}
        </span>
        <ChevronDown className="pointer-events-none size-4 flex-none text-muted-foreground transition-transform duration-150 group-data-[popup-open]:rotate-180" />
      </PopoverTrigger>
      <PopoverContent
        container={portalRef}
        align="start"
        sideOffset={6}
        className={`w-max min-w-[var(--anchor-width)] max-w-[min(280px,calc(100vw-24px))] gap-0.5 rounded-xl border border-border bg-popover p-1 text-popover-foreground shadow-[var(--fy-pop,0_16px_40px_-12px_rgb(19_26_21/0.25))] ${popupClassName}`}
      >
        <div
          role="listbox"
          aria-label={ariaLabel || allLabel}
          aria-multiselectable="true"
          className="fy-scroll flex max-h-64 flex-col gap-0.5 overflow-y-auto"
        >
          <button
            type="button"
            role="option"
            aria-selected={selectedOptions.length === 0}
            onClick={() => onValueChange([])}
            className={`relative flex w-full cursor-pointer items-center gap-2 rounded-lg py-1.5 pr-8 pl-2.5 text-left text-[13px] font-medium outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground ${
              selectedOptions.length === 0 ? "text-foreground" : "text-muted-foreground"
            }`}
          >
            <span className="truncate">{allLabel}</span>
            {selectedOptions.length === 0 ? (
              <span className="pointer-events-none absolute right-2.5 flex size-4 items-center justify-center text-[var(--fy-text,currentColor)]">
                <Check className="size-4" />
              </span>
            ) : null}
          </button>
          <div aria-hidden="true" className="my-0.5 h-px bg-border/80" />
          {itemOptions.length > 0 ? (
            itemOptions.map((o) => {
              const checked = selectedSet.has(o.value);
              return (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={checked}
                  disabled={Boolean(o.disabled)}
                  onClick={() => toggleOption(o.value)}
                  className={`relative flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg py-1.5 pr-2.5 pl-2.5 text-left text-[13px] font-medium outline-hidden select-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground disabled:pointer-events-none disabled:opacity-50 ${
                    checked ? "bg-[var(--fy-soft)]/55 text-foreground" : ""
                  }`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-2">
                    <span
                      aria-hidden="true"
                      className={`grid size-4 flex-none place-items-center rounded-[5px] border transition-colors ${
                        checked
                          ? "border-[var(--fy-600)] bg-[var(--fy-600)] text-white"
                          : "border-input bg-card"
                      }`}
                    >
                      {checked ? <Check className="size-3" strokeWidth={2.6} /> : null}
                    </span>
                    {o.dot ? (
                      <span aria-hidden="true" className={`size-2.5 flex-none rounded-full ${o.dot}`} />
                    ) : null}
                    <span className="truncate">{o.label}</span>
                  </span>
                </button>
              );
            })
          ) : (
            <p className="px-3 py-2.5 text-center text-[12px] leading-snug text-muted-foreground">
              {emptyText}
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function compareAscendingLabel(a, b) {
  return String(a ?? "").localeCompare(String(b ?? ""), undefined, {
    sensitivity: "base",
    numeric: true,
  });
}

export function sortFilterOptionsAscending(allLabel, itemOptions) {
  const sorted = [...itemOptions].sort((a, b) =>
    compareAscendingLabel(a.label, b.label)
  );
  return allLabel ? [{ value: "all", label: allLabel }, ...sorted] : sorted;
}

export function buildUniqueTextFilterOptions(items, getValue, allLabel) {
  const byKey = new Map();
  for (const item of items) {
    const clean = String(getValue(item) ?? "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!byKey.has(key)) byKey.set(key, clean);
  }
  const sorted = [...byKey.entries()]
    .sort((a, b) => compareAscendingLabel(a[1], b[1]))
    .map(([value, label]) => ({ value, label }));
  return [{ value: "all", label: allLabel }, ...sorted];
}

export function buildCompanyFilterOptions(items) {
  const seen = new Set();
  const itemOptions = [];
  const pushCompany = (code) => {
    const clean = String(code ?? "").trim().toUpperCase();
    if (!clean || seen.has(clean)) return;
    seen.add(clean);
    itemOptions.push({ value: clean, label: clean });
  };
  for (const c of COMPANIES) pushCompany(c);
  for (const item of items) {
    for (const a of item.allocations ?? []) pushCompany(a?.company);
  }
  return sortFilterOptionsAscending("All Companies", itemOptions);
}

export function buildIncentiveTypeFilterOptions(items) {
  const seen = new Set();
  const itemOptions = [];
  for (const t of INCENTIVE_TYPES) {
    const key = t.label.toLowerCase();
    seen.add(key);
    itemOptions.push({ value: key, label: t.label, dot: t.dot });
  }
  for (const item of items) {
    const clean = String(item?.incentiveType || "Fresh - Own").trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    itemOptions.push({ value: key, label: clean });
  }
  return sortFilterOptionsAscending("All Incentive Types", itemOptions);
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_INDEX_BY_NAME = new Map(
  ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"].map(
    (name, idx) => [name, idx]
  )
);

export function getIncentiveMonthEntry(item) {
  const rawDate = String(item?.disbursedDate ?? "").trim();
  const isoMatch = rawDate.match(/^(\d{4})-(\d{2})(?:-\d{2})?/);
  const dmyMatch = rawDate.match(/^(\d{2})-(\d{2})-(\d{4})/);
  const dateYear = isoMatch?.[1] || dmyMatch?.[3] || "";
  const dateMonthIdx = isoMatch
    ? Number(isoMatch[2]) - 1
    : dmyMatch
      ? Number(dmyMatch[2]) - 1
      : -1;

  const isDailyInt = String(item?.incentiveType || "").trim() === DAILY_INT_TYPE;
  const named = String(item?.dailyIntMonth || item?.approval?.dailyIntMonth || "").trim();
  if (isDailyInt && named) {
    const mIdx = MONTH_INDEX_BY_NAME.get(named.toLowerCase());
    if (mIdx !== undefined) {
      let resolvedYear = dateYear ? Number(dateYear) : new Date().getFullYear();
      if (dateYear && dateMonthIdx >= 0 && mIdx - dateMonthIdx >= 6) {
        resolvedYear -= 1;
      }
      return {
        value: `${resolvedYear}-${String(mIdx + 1).padStart(2, "0")}`,
        label: `${SHORT_MONTHS[mIdx]} ${resolvedYear}`,
      };
    }
  }

  if (isoMatch) {
    const year = isoMatch[1];
    const monthIdx = Number(isoMatch[2]) - 1;
    if (monthIdx >= 0 && monthIdx < 12) {
      return {
        value: `${year}-${String(monthIdx + 1).padStart(2, "0")}`,
        label: `${SHORT_MONTHS[monthIdx]} ${year}`,
      };
    }
  }
  if (dmyMatch) {
    const monthIdx = Number(dmyMatch[2]) - 1;
    const year = dmyMatch[3];
    if (monthIdx >= 0 && monthIdx < 12) {
      return {
        value: `${year}-${String(monthIdx + 1).padStart(2, "0")}`,
        label: `${SHORT_MONTHS[monthIdx]} ${year}`,
      };
    }
  }
  if (named) {
    const mIdx = MONTH_INDEX_BY_NAME.get(named.toLowerCase());
    if (mIdx !== undefined) {
      return {
        value: `month-${String(mIdx + 1).padStart(2, "0")}`,
        label: SHORT_MONTHS[mIdx],
      };
    }
  }
  return null;
}

export function buildMonthFilterOptions(items) {
  const byValue = new Map();
  for (const item of items) {
    const entry = getIncentiveMonthEntry(item);
    if (entry && !byValue.has(entry.value)) {
      byValue.set(entry.value, entry);
    }
  }
  const sorted = [...byValue.values()].sort((a, b) => a.value.localeCompare(b.value));
  return [{ value: "all", label: "All Months" }, ...sorted];
}

const normalizeFilterList = (value) =>
  Array.isArray(value) ? value : value && value !== "all" ? [value] : [];

export function matchesIncentiveDropdownFilters(
  item,
  {
    companyFilter = [],
    recipientFilter = [],
    partnerFilter = [],
    typeFilter = [],
    monthFilter = [],
    includePartner = true,
  }
) {
  const companies = normalizeFilterList(companyFilter);
  if (companies.length > 0) {
    const matchesCompany = (item.allocations ?? []).some((a) =>
      companies.includes(String(a?.company || "").trim().toUpperCase())
    );
    if (!matchesCompany) return false;
  }
  const recipients = normalizeFilterList(recipientFilter);
  if (
    recipients.length > 0 &&
    !recipients.includes(String(item?.recipient || "").trim().toLowerCase())
  ) {
    return false;
  }
  const partners = normalizeFilterList(partnerFilter);
  if (
    includePartner &&
    partners.length > 0 &&
    !partners.includes(String(item?.partner || "").trim().toLowerCase())
  ) {
    return false;
  }
  const types = normalizeFilterList(typeFilter);
  if (
    types.length > 0 &&
    !types.includes(String(item?.incentiveType || "Fresh - Own").trim().toLowerCase())
  ) {
    return false;
  }
  const months = normalizeFilterList(monthFilter);
  if (months.length > 0) {
    const entry = getIncentiveMonthEntry(item);
    if (!entry || !months.includes(entry.value)) {
      return false;
    }
  }
  return true;
}

export function buildIncentiveDropdownFilters({
  prefix,
  includePartner = true,
  showReset = false,
  recipientFilter,
  onRecipientChange,
  recipientOptions,
  partnerFilter,
  onPartnerChange,
  partnerOptions,
  typeFilter,
  onTypeChange,
  typeOptions,
  companyFilter,
  onCompanyChange,
  companyOptions,
  statusFilter,
  onStatusChange,
  statusOptions,
  monthFilter,
  onMonthChange,
  monthOptions,
}) {
  const hasMonthFilter = Array.isArray(monthOptions);
  return [
    {
      key: "recipient",
      id: `${prefix}-recipient`,
      ariaLabel: "Filter by Recipient",
      widthClass: "sm:w-[144px] xl:w-[154px]",
      value: recipientFilter,
      onChange: onRecipientChange,
      placeholder: "All Recipients",
      leading: <UserRound className="size-3.5 flex-none text-muted-foreground" strokeWidth={1.8} />,
      options: recipientOptions,
    },
    ...(includePartner
      ? [
          {
            key: "partner",
            id: `${prefix}-partner`,
            ariaLabel: "Filter by Partner",
            widthClass: "sm:w-[136px] xl:w-[144px]",
            value: partnerFilter,
            onChange: onPartnerChange,
            placeholder: "All Partners",
            leading: <Users className="size-3.5 flex-none text-muted-foreground" strokeWidth={1.8} />,
            options: partnerOptions,
          },
        ]
      : []),
    {
      key: "type",
      id: `${prefix}-type`,
      ariaLabel: "Filter by Incentive Type",
      widthClass: "sm:w-[180px] xl:w-[190px]",
      value: typeFilter,
      onChange: onTypeChange,
      placeholder: "All Incentive Types",
      leading: <Award className="size-3.5 flex-none text-muted-foreground" strokeWidth={1.8} />,
      options: typeOptions,
    },
    {
      key: "company",
      id: `${prefix}-company`,
      ariaLabel: "Filter by Company Name",
      widthClass: "sm:w-[148px] xl:w-[158px]",
      value: companyFilter,
      onChange: onCompanyChange,
      placeholder: "All Companies",
      leading: <Building2 className="size-3.5 flex-none text-muted-foreground" strokeWidth={1.8} />,
      options: companyOptions,
    },
    {
      key: "status",
      id: `${prefix}-status`,
      ariaLabel: "Filter by Status",
      widthClass: `sm:w-[148px] xl:w-[152px]${includePartner && !showReset && !hasMonthFilter ? " col-span-2 sm:col-span-1" : ""}`,
      value: statusFilter,
      onChange: onStatusChange,
      placeholder: "All Statuses",
      leading: <ListFilter className="size-3.5 flex-none text-muted-foreground" strokeWidth={1.8} />,
      options: statusOptions,
    },
    ...(hasMonthFilter
      ? [
          {
            key: "month",
            id: `${prefix}-month`,
            ariaLabel: "Filter by Month",
            widthClass: `sm:w-[136px] xl:w-[144px]${!includePartner && !showReset ? " col-span-2 sm:col-span-1" : ""}`,
            value: monthFilter,
            onChange: onMonthChange,
            placeholder: "All Months",
            leading: <CalendarDays className="size-3.5 flex-none text-muted-foreground" strokeWidth={1.8} />,
            options: monthOptions,
          },
        ]
      : []),
  ];
}

export function IncentiveFilterGroup({
  ariaLabel,
  filters,
  showReset = false,
  onReset,
  align = "end",
  className = "",
}) {
  const alignClass = align === "start" ? "sm:justify-start" : "sm:justify-start 2xl:justify-end";
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`grid grid-cols-2 gap-1.5 sm:flex sm:flex-wrap sm:items-center ${alignClass} ${className}`.trim()}
    >
      {filters.map((filter) => (
        <div key={filter.key} className={`min-w-0 ${filter.widthClass}`}>
          <FyMultiSelect
            id={filter.id}
            ariaLabel={filter.ariaLabel}
            value={filter.value}
            onValueChange={(next) => filter.onChange(Array.isArray(next) ? next : [])}
            placeholder={filter.placeholder}
            leading={filter.leading}
            options={filter.options}
          />
        </div>
      ))}
      {showReset ? (
        <button
          type="button"
          onClick={onReset}
          className={`fy-focus inline-flex h-9 items-center justify-center rounded-xl border border-border/80 bg-card px-3 text-[12.5px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground ${
            filters.length % 2 === 0 ? "col-span-2 sm:col-span-1" : ""
          }`}
        >
          Reset
        </button>
      ) : null}
    </div>
  );
}
