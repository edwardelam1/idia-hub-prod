import { useState } from "react";
import { Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatAccessDate } from "@/lib/team-presentation";

export function AccessStatus({ status, date, name, category = false, compact = false }: { status: string; date?: string | null; name: string; category?: boolean; compact?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const active = status === "active";
  const label = active ? "Active" : status === "inactive" ? "Deactivated" : "Revoked";
  return <div className="shrink-0 space-y-1">
    {category && <p className="text-xs font-medium text-muted-foreground">Status</p>}
    <Button type="button" variant="ghost" size="icon" className={`${compact ? "h-8 w-8" : "h-11 w-11"} ${active ? "text-success" : "text-destructive"}`} aria-label={`${label} status for ${name}`} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {active ? <Check className={compact ? "h-4 w-4" : "h-6 w-6"} strokeWidth={3} /> : <X className={compact ? "h-4 w-4" : "h-6 w-6"} strokeWidth={3} />}
    </Button>
    {expanded && <div className="max-w-32 text-xs text-foreground" role="status">
      <p className="font-medium">{label}</p>
      <p className="mt-1 text-muted-foreground">{formatAccessDate(date)}</p>
    </div>}
  </div>;
}