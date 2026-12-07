import { Badge } from "@/components/ui/badge";
import { ROLE_BADGE_CLS, ROLE_DOT_CLS } from "@/lib/auth";

export function RoleBadge({ role, className = "", children }) {
  if (!role) return null;
  const badgeCls =
    ROLE_BADGE_CLS[role] ??
    "border-border bg-muted/60 text-foreground";
  const dotCls = ROLE_DOT_CLS[role] ?? "bg-muted-foreground";

  return (
    <Badge
      className={`h-5 shrink-0 gap-1.5 rounded-full border px-2.5 text-[11px] font-semibold ${badgeCls} ${className}`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${dotCls}`} />
      {children ?? role}
    </Badge>
  );
}
