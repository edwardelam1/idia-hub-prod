import { useCallback, useEffect, useState } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { AccessStatus } from "./AccessStatus";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { History, Landmark, Loader2, Lock, ShieldOff, ShieldCheck, Ghost, UserCircle2 } from "lucide-react";
import { describePayCenterPermission } from "@/lib/team-presentation";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

type PlatformRole = "org_admin" | "team_lead" | "team_member";
const ROLE_LABEL: Record<PlatformRole, string> = { org_admin: "Org Admin", team_lead: "Team Lead", team_member: "Team Member" };
const FIELD_LABEL: Record<string, string> = { name: "Name", job_title: "Job title", platform_role: "Role", hire_date: "Start date", notes: "Notes", status: "Access", pay_center: "Pay center", pay_center_permissions: "Pay center permissions", can_spend_company_credits: "Can spend company credits", can_buy_credits: "Can buy company credits" };

export interface ProfileTarget {
  id: string;
  name: string;
  platform_role: PlatformRole;
  status: string;
  is_ephemeral: boolean;
  avatar_url?: string | null;
  status_changed_at?: string | null;
}

interface Change {
  id: string; action: string; field: string | null; old_value: string | null; new_value: string | null;
  changed_by_name: string | null; created_at: string;
}

const fmt = (field: string | null, v: string | null, centerName: (id: string) => string | undefined = () => undefined) => {
  if (field === "pay_center_permissions") return describePayCenterPermission(v, centerName);
  if (v == null) return "—";
  if (field === "platform_role") return ROLE_LABEL[v as PlatformRole] ?? v;
  if (field === "can_spend_company_credits" || field === "can_buy_credits") return v === "true" ? "Allowed" : "Not allowed";
  if (field === "status") return v === "active" ? "Active" : v === "inactive" ? "Deactivated" : "Revoked";
  return v;
};

export function EmployeeProfileSheet({
  target, actorRole, businessId, onOpenChange, onChanged, onToggleAccess,
}: {
  target: ProfileTarget | null;
  actorRole: PlatformRole | null;
  businessId?: string | null;
  onOpenChange: (o: boolean) => void;
  onChanged: () => void;
  onToggleAccess: (t: ProfileTarget) => void;
}) {
  const { toast } = useToast();
  const [form, setForm] = useState({ name: "", job_title: "", platform_role: "team_member" as PlatformRole, hire_date: "", notes: "" });
  const [original, setOriginal] = useState(form);
  const [history, setHistory] = useState<Change[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [credit, setCredit] = useState<{ pay_center_id: string; can_spend: boolean; can_buy: boolean }[]>([]);
  const [creditOrig, setCreditOrig] = useState(credit);
  const [centers, setCenters] = useState<{ id: string; name: string; is_active: boolean; balance: number }[]>([]);
  const [creditSaving, setCreditSaving] = useState(false);

  const canEdit = !!target && (actorRole === "org_admin" || (actorRole === "team_lead" && target.platform_role !== "org_admin"));

  const load = useCallback(async () => {
    if (!target) return;
    setLoading(true);
    const [{ data: emp }, { data: hist }] = await Promise.all([
      (supabase as any).from("employees").select("name,job_title,platform_role,hire_date,notes,pay_center_id,can_spend_company_credits,can_buy_credits").eq("id", target.id).maybeSingle(),
      (supabase as any).from("employee_profile_changes").select("id,action,field,old_value,new_value,changed_by_name,created_at")
        .eq("employee_id", target.id).order("created_at", { ascending: false }).limit(100),
    ]);
    const f = {
      name: emp?.name ?? target.name, job_title: emp?.job_title ?? "", platform_role: (emp?.platform_role ?? target.platform_role) as PlatformRole,
      hire_date: emp?.hire_date ?? "", notes: emp?.notes ?? "",
    };
    const { data: assignments, error: assignErr } = await supabase.from("employee_pay_centers").select("pay_center_id,can_spend,can_buy").eq("employee_id", target.id);
    if (assignErr) {
      console.error("[PHASE_ERROR] EmployeeProfileSheet.loadAssignments", assignErr.message);
      toast({ title: "Couldn't load credit access", description: assignErr.message, variant: "destructive" });
    }
    const c = assignments ?? [];
    setCredit(c); setCreditOrig(c);
    if (businessId) {
      const { data: w } = await (supabase as any).rpc("get_business_wallet_summary", { _business_id: businessId });
      setCenters(w?.pay_centers ?? []);
    }
    setForm(f); setOriginal(f); setHistory(hist ?? []); setLoading(false);
  }, [target, businessId, toast]);

  const saveCredit = async () => {
    if (!target) return;
    console.log("[PHASE_START] EmployeeProfileSheet.saveCredit");
    setCreditSaving(true);
    const { error } = await (supabase as any).rpc("set_employee_pay_centers", {
      _employee_id: target.id, _assignments: credit,
    });
    setCreditSaving(false);
    if (error) {
      console.error("[PHASE_ERROR] EmployeeProfileSheet.saveCredit", error.message);
      toast({ title: "Couldn't save credit access", variant: "destructive", description:
        error.message.includes("NOT_ORG_ADMIN") ? "Only an Org Admin can change credit access."
        : error.message.includes("PAY_CENTER_INACTIVE") ? "That pay center is deactivated." : error.message });
      return;
    }
    console.log("[PHASE_END] EmployeeProfileSheet.saveCredit");
    toast({ title: "Credit access updated" });
    onChanged(); load();
  };

  useEffect(() => { load(); }, [load, target?.status]);

  const save = async () => {
    if (!target) return;
    const changes: Record<string, string> = {};
    (Object.keys(form) as (keyof typeof form)[]).forEach((k) => { if (form[k] !== original[k]) changes[k] = form[k]; });
    if (!Object.keys(changes).length) return;
    console.log("[PHASE_START] EmployeeProfileSheet.save");
    setSaving(true);
    const { error } = await (supabase as any).rpc("update_employee_profile", { _employee_id: target.id, _changes: changes });
    setSaving(false);
    if (error) {
      console.error("[PHASE_ERROR] EmployeeProfileSheet.save", error.message);
      const m = error.message;
      toast({ title: "Couldn't save", variant: "destructive", description:
        m.includes("NOT_AUTHORIZED_ROLE") ? "Only an Org Admin can promote someone to Org Admin."
        : m.includes("NOT_AUTHORIZED") ? "You can only edit people at your level or below."
        : m.includes("LAST_ORG_ADMIN") ? "Your team needs at least one Org Admin."
        : m.includes("NAME_REQUIRED") ? "Name can't be empty." : m });
      return;
    }
    console.log("[PHASE_END] EmployeeProfileSheet.save");
    toast({ title: "Profile updated" });
    onChanged(); load();
  };

  const centerName = (id: string) => centers.find((p) => p.id === id)?.name;
  const dirty = JSON.stringify(form) !== JSON.stringify(original);
  const revoked = target?.status !== "active";
  const roleOptions: PlatformRole[] = actorRole === "org_admin" ? ["org_admin", "team_lead", "team_member"] : ["team_lead", "team_member"];

  return (
    <Sheet open={!!target} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md overflow-y-auto p-4 sm:p-6">
        <SheetHeader className="text-left">
          <div className="flex items-start gap-3 pr-6">
            {target && <AccessStatus status={target.status} date={target.status_changed_at} name={target.name} category />}
            <Avatar className="h-12 w-12 shrink-0 mt-5">
              {!target?.is_ephemeral && target?.avatar_url && <AvatarImage src={target.avatar_url} alt={target.name} />}
              <AvatarFallback>{target?.is_ephemeral ? <Ghost className="h-6 w-6" /> : <UserCircle2 className="h-6 w-6" />}</AvatarFallback>
            </Avatar>
            <div className="min-w-0 mt-5">
              <SheetTitle className="break-words">{target?.name}</SheetTitle>
              <SheetDescription>{target?.is_ephemeral ? "Guest account" : "Life by IDIA member"}</SheetDescription>
            </div>
          </div>
        </SheetHeader>

        {loading ? (
          <div className="py-10 text-center text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin inline mr-2" />Loading…</div>
        ) : (
          <div className="mt-4 space-y-5">
            {!canEdit && (
              <p className="flex items-start gap-2 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
                <Lock className="h-4 w-4 shrink-0" /> You can view this profile but can't edit someone above your level.
              </p>
            )}
            <div className="space-y-3">
              <div className="space-y-1.5"><Label>Name</Label>
                <Input value={form.name} disabled={!canEdit} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Job title</Label>
                <Input value={form.job_title} disabled={!canEdit} onChange={(e) => setForm({ ...form, job_title: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Role</Label>
                <Select value={form.platform_role} disabled={!canEdit || target?.is_ephemeral} onValueChange={(v) => setForm({ ...form, platform_role: v as PlatformRole })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {roleOptions.map((r) => <SelectItem key={r} value={r}>{ROLE_LABEL[r]}</SelectItem>)}
                  </SelectContent>
                </Select></div>
              <div className="space-y-1.5"><Label>Start date</Label>
                <Input type="date" value={form.hire_date} disabled={!canEdit} onChange={(e) => setForm({ ...form, hire_date: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>Notes</Label>
                <Textarea rows={3} value={form.notes} disabled={!canEdit} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            </div>

            {canEdit && (
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save changes"}</Button>
                <Button variant={revoked ? "default" : "destructive"} onClick={() => target && onToggleAccess(target)}>
                  {revoked ? <><ShieldCheck className="h-4 w-4 mr-1.5" />Grant Access</> : <><ShieldOff className="h-4 w-4 mr-1.5" />Revoke</>}
                </Button>
              </div>
            )}

            {!target?.is_ephemeral && (
              <div className="space-y-3 rounded-lg border p-3">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground"><Landmark className="h-4 w-4 text-primary" />Synapse Wallet & Credit Access</h3>
                {centers.filter((p) => p.is_active).map((p) => {
                  const assignment = credit.find((a) => a.pay_center_id === p.id);
                  const change = (field: "can_buy" | "can_spend", value: boolean) => setCredit((current) => {
                    const existing = current.find((a) => a.pay_center_id === p.id) ?? { pay_center_id: p.id, can_buy: false, can_spend: false };
                    const next = { ...existing, [field]: value };
                    const rest = current.filter((a) => a.pay_center_id !== p.id);
                    return next.can_buy || next.can_spend ? [...rest, next] : rest;
                  });
                  return <div key={p.id} className="border-t pt-3 space-y-2">
                    <p className="text-sm font-medium break-words">{p.name}</p>
                    <p className="text-xs text-muted-foreground font-mono">{Number(p.balance).toFixed(2)} CR</p>
                    <div className="flex items-center justify-between gap-3"><Label htmlFor={`buy-${p.id}`} className="font-normal">Buying credits</Label><Switch id={`buy-${p.id}`} checked={!!assignment?.can_buy} disabled={actorRole !== "org_admin"} onCheckedChange={(v) => change("can_buy", v)} /></div>
                    <div className="flex items-center justify-between gap-3"><Label htmlFor={`spend-${p.id}`} className="font-normal">Spending credits</Label><Switch id={`spend-${p.id}`} checked={!!assignment?.can_spend} disabled={actorRole !== "org_admin"} onCheckedChange={(v) => change("can_spend", v)} /></div>
                  </div>;
                })}
                {form.platform_role === "org_admin" && <p className="text-xs text-muted-foreground">Active Org Admins have access to all active pay centers.</p>}
                {!centers.some((p) => p.is_active) && <p className="text-sm text-muted-foreground">No active pay centers.</p>}
                {actorRole === "org_admin" ? (
                  <Button className="w-full" onClick={saveCredit} disabled={creditSaving || JSON.stringify(credit) === JSON.stringify(creditOrig)}>
                    {creditSaving ? "Saving…" : "Save credit access"}
                  </Button>
                ) : <p className="text-xs text-muted-foreground">Only an Org Admin can change credit access.</p>}
              </div>
            )}

            <div className="space-y-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground"><History className="h-4 w-4 text-primary" />Change history</h3>
              {history.length === 0 ? (
                <p className="text-xs text-muted-foreground">No changes recorded yet.</p>
              ) : (
                <ul className="space-y-2">
                  {history.map((c) => (
                    <li key={c.id} className="rounded-lg border bg-card p-3 text-xs">
                      <p className="font-medium text-foreground">
                        {c.action === "revoke" ? "Access revoked" : c.action === "grant" ? "Access granted" : c.action === "deactivate" ? "Profile deactivated" : c.action === "activate" ? "Profile activated" : c.field === "pay_center_permissions" ? (c.old_value == null ? "Department access added" : c.new_value == null ? "Department access removed" : "Department access changed") : `${FIELD_LABEL[c.field ?? ""] ?? c.field} changed`}
                      </p>
                      {!["revoke", "grant", "activate", "deactivate"].includes(c.action) && (
                        <p className="mt-1 text-muted-foreground break-words">
                          <span className="line-through">{fmt(c.field, c.old_value, centerName)}</span> → <span className="text-foreground">{fmt(c.field, c.new_value, centerName)}</span>
                        </p>
                      )}
                      <p className="mt-1 text-muted-foreground">{c.changed_by_name ?? "Team admin"} · {new Date(c.created_at).toLocaleString()}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
