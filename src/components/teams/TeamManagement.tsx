import { Power, PowerOff } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { IDIA_KEY_RE as UUID_RE, formatIdiaKey, accessStatusDate } from "@/lib/team-presentation";
import { AccessStatus } from "./AccessStatus";
import { useToast } from "@/hooks/use-toast";
import {
  Users,
  ShieldCheck,
  Lock,
  MoreVertical,
  UserPlus,
  Building2,
  Key,
  AlertCircle,
  Nfc,
  Radio,
  Ghost,
  UserCircle2,
  Loader2,
  Trash2,
  KeyRound,
  ClipboardPaste,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { getBusinessId } from "@/lib/business-access";
import { ApplyProvisionCodeDialog } from "./ApplyProvisionCodeDialog";
import { EmployeeProfileSheet } from "./EmployeeProfileSheet";
import { PayCentersPanel } from "./PayCentersPanel";

type PlatformRole = "org_admin" | "team_lead" | "team_member";
const ROLE_LABEL: Record<PlatformRole, string> = { org_admin: "Org Admin", team_lead: "Team Lead", team_member: "Team Member" };

interface EmployeeRow {
  id: string;
  business_id: string;
  user_id: string | null;
  name: string;
  platform_role: PlatformRole;
  status: string;
  is_ephemeral: boolean;
  aca_secured: boolean;
  platform_guid?: string | null;
  created_at: string;
  avatar_url?: string | null;
  status_changed_at?: string | null;
}

const NDEFReaderAvailable = (): boolean => typeof window !== "undefined" && "NDEFReader" in window;

const newInstanceId = () => Math.random().toString(36).slice(2, 10);

export default function TeamManagement() {
  const { toast } = useToast();
  const [businessId, setBusinessId] = useState<string | null>(null);
  const [rows, setRows] = useState<EmployeeRow[]>([]);
  const [loading, setLoading] = useState(true);

  const [provisionOpen, setProvisionOpen] = useState(false);
  const [provisionRole, setProvisionRole] = useState<PlatformRole>("team_member");
  const [nfcArmed, setNfcArmed] = useState(false);
  const [addMode, setAddMode] = useState<"manual" | "nfc">("manual");
  const [manualKey, setManualKey] = useState("");
  const [manualBusy, setManualBusy] = useState(false);
  const [keyInputInvalid, setKeyInputInvalid] = useState(false);
  const [keyCheck, setKeyCheck] = useState<{ key: string; state: "checking" | "available" | "error"; message: string } | null>(null);
  const [nfcAbort, setNfcAbort] = useState<AbortController | null>(null);

  const [deleteOrgOpen, setDeleteOrgOpen] = useState(false);
  const [pendingRevokeId, setPendingRevokeId] = useState<string | null>(null);

  const [provisionCodeTarget, setProvisionCodeTarget] = useState<EmployeeRow | null>(null);
  const [guestOpen, setGuestOpen] = useState(false);
  const [issuedGuest, setIssuedGuest] = useState<EmployeeRow | null>(null);
  const [issuing, setIssuing] = useState(false);
  const [filter, setFilter] = useState<"all" | "life" | "guest">("all");
  const [profileTarget, setProfileTarget] = useState<EmployeeRow | null>(null);
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [accessBusy, setAccessBusy] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMyUserId(data.user?.id ?? null));
  }, []);

  // Resolve active business
  useEffect(() => {
    let alive = true;
    getBusinessId().then((id) => {
      if (alive) setBusinessId(id ?? null);
    });
    return () => {
      alive = false;
    };
  }, []);

  const loadRoster = useCallback(
    async (bId: string) => {
      setLoading(true);
      const { data: emps, error } = await (supabase as any)
        .from("employees")
        .select("id,business_id,user_id,name,platform_role,status,is_ephemeral,aca_secured,created_at")
        .eq("business_id", bId)
        .order("created_at", { ascending: false });
      if (error) {
        console.error("[TeamManagement.loadRoster]", error.message);
        toast({ title: "Failed to load roster", description: error.message, variant: "destructive" });
        setLoading(false);
        return;
      }
      const [{ data: identities, error: identityError }, { data: history, error: historyError }] = await Promise.all([
        supabase.rpc("get_team_identity_display", { _business_id: bId }),
        supabase.from("employee_profile_changes").select("employee_id,action,field,new_value,created_at")
          .eq("business_id", bId).eq("field", "status").order("created_at", { ascending: false }),
      ]);
      if (identityError || historyError) toast({ title: "Some profile details couldn't load", description: "Refresh to retry photos and access dates.", variant: "destructive" });
      const identityMap = new Map((identities ?? []).map(p => [p.user_id, p]));
      const roster = (emps ?? []).map((e: EmployeeRow) => ({ ...e,
        platform_guid: e.user_id ? identityMap.get(e.user_id)?.platform_guid : null,
        avatar_url: e.user_id ? identityMap.get(e.user_id)?.avatar_url : null,
        status_changed_at: historyError ? null : accessStatusDate(e.status, e.created_at, (history ?? []).filter(c => c.employee_id === e.id)),
      }));
      setRows(roster);
      setProfileTarget(p => p ? roster.find((r: EmployeeRow) => r.id === p.id) ?? p : null);
      setLoading(false);
    },
    [toast],
  );

  useEffect(() => {
    if (!businessId) return;
    loadRoster(businessId);
    const channel = supabase
      .channel(`employees:${businessId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "employees", filter: `business_id=eq.${businessId}` },
        () => loadRoster(businessId),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [businessId, loadRoster]);

  const friendlyProvisionError = (msg: string) =>
    msg.includes("ACA_NOT_FOUND")
      ? "No Life by IDIA account found with this IDIA Key. Confirm the key with the employee."
      : msg.includes("ALREADY_PROVISIONED")
        ? "This identity is already active on your team roster."
        : msg.includes("NOT_ORG_ADMIN")
          ? "Only an Org Admin can provision team members."
          : msg;

  const updateManualKey = (input: string) => {
    const formatted = formatIdiaKey(input);
    setManualKey(formatted.value);
    setKeyInputInvalid(formatted.invalid);
    setKeyCheck(null);
  };

  useEffect(() => {
    if (!provisionOpen || addMode !== "manual" || !businessId || keyInputInvalid || !UUID_RE.test(manualKey)) return;
    let cancelled = false;
    setKeyCheck({ key: manualKey, state: "checking", message: "Checking account…" });
    const timer = window.setTimeout(async () => {
      const { data, error } = await supabase.rpc("validate_team_member_key", { _business_id: businessId, _platform_guid: manualKey });
      if (cancelled) return;
      const message = error ? friendlyProvisionError(error.message) : data === "not_found"
        ? "No Life by IDIA account matches this IDIA KEY. Confirm it with the employee."
        : data === "already_provisioned" ? "This account is already on your team. Use Grant Access if revoked."
        : data === "available" ? "Life by IDIA account found" : "Couldn't verify this key. Try again.";
      setKeyCheck({ key: manualKey, state: !error && data === "available" ? "available" : "error", message });
    }, 400);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [manualKey, keyInputInvalid, businessId, provisionOpen, addMode]);

  const handleManualProvisioning = useCallback(async () => {
    const key = manualKey.replace(/\s+/g, "").toLowerCase();
    console.log("[PHASE_START] TeamManagement.manualProvision");
    if (!businessId) return;
    if (keyInputInvalid || !UUID_RE.test(key) || keyCheck?.key !== key || keyCheck.state !== "available") {
      toast({ title: "Invalid IDIA KEY", description: "Enter the full 36-character IDIA KEY.", variant: "destructive" });
      return;
    }
    setManualBusy(true);
    try {
      const { error } = await (supabase as any).rpc("provision_employee_via_aca", {
        _business_id: businessId,
        _platform_guid: key,
        _platform_role: provisionRole,
      });
      if (error) throw error;
      toast({ title: "Member Added", description: `Provisioned as ${ROLE_LABEL[provisionRole]}` });
      setManualKey("");
      setKeyCheck(null);
      setProvisionOpen(false);
      await loadRoster(businessId);
      console.log("[PHASE_END] TeamManagement.manualProvision");
    } catch (e: any) {
      console.error("[PHASE_ERROR] TeamManagement.manualProvision", e?.message);
      toast({ title: "Provisioning Failed", description: friendlyProvisionError(e?.message ?? "Unknown error"), variant: "destructive" });
    } finally {
      setManualBusy(false);
    }
  }, [businessId, manualKey, keyInputInvalid, keyCheck, provisionRole, toast, loadRoster]);

  const pasteKey = async () => {
    try {
      const t = await navigator.clipboard.readText();
      updateManualKey(t);
    } catch {
      toast({ title: "Clipboard blocked", description: "Long-press the field and paste instead." });
    }
  };

  // ----- NFC handshake -----
  const handleNfcProvisioning = useCallback(async () => {
    const inst = newInstanceId();
    console.log(`[BEGIN: TeamManagement.handleNfcProvisioning] instance=${inst}`);
    if (!businessId) return;
    if (!NDEFReaderAvailable()) {
      toast({
        title: "NFC Unavailable on This Device",
        description: "Use a Web NFC-capable browser. For unauthenticated workers, issue an Ephemeral Profile instead.",
        variant: "destructive",
      });
      console.log(`[END: TeamManagement.handleNfcProvisioning] instance=${inst} reason=no_nfc`);
      return;
    }
    try {
      const ctrl = new AbortController();
      setNfcAbort(ctrl);
      setNfcArmed(true);
      // @ts-ignore - Web NFC types not in lib.dom
      const reader = new (window as any).NDEFReader();
      await reader.scan({ signal: ctrl.signal });
      reader.onreadingerror = () => {
        toast({ title: "NFC Read Error", description: "Could not read tag.", variant: "destructive" });
      };
      reader.onreading = async (event: any) => {
        try {
          const dec = new TextDecoder();
          let guid: string | null = null;
          for (const rec of event.message.records) {
            const txt = dec.decode(rec.data);
            const match = txt.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
            if (match) {
              guid = match[0];
              break;
            }
          }
          if (!guid) throw new Error("No platform_guid on tag");
          const { data, error } = await (supabase as any).rpc("provision_employee_via_aca", {
            _business_id: businessId,
            _platform_guid: guid,
            _platform_role: provisionRole,
          });
          if (error) throw error;
          toast({ title: "ACA Bound", description: `Provisioned as ${ROLE_LABEL[provisionRole]}` });
          setProvisionOpen(false);
          ctrl.abort();
          setNfcArmed(false);
        } catch (e: any) {
          const msg = e?.message ?? "Unknown error";
          const friendly = msg.includes("ACA_NOT_FOUND")
            ? "This ACA is not registered with Life by IDIA. Provisioning rejected."
            : msg.includes("ALREADY_PROVISIONED")
              ? "This identity is already on the team."
              : msg.includes("NOT_ORG_ADMIN")
                ? "Only an Org Admin can provision team members."
                : msg;
          toast({ title: "Provisioning Failed", description: friendly, variant: "destructive" });
        }
      };
    } catch (e: any) {
      console.error(`[TeamManagement.handleNfcProvisioning] instance=${inst}`, e?.message, e?.stack);
      toast({ title: "NFC Error", description: e?.message ?? "Could not start NFC scan.", variant: "destructive" });
      setNfcArmed(false);
    }
    console.log(`[END: TeamManagement.handleNfcProvisioning] instance=${inst}`);
  }, [businessId, provisionRole, toast]);

  const cancelNfc = useCallback(() => {
    nfcAbort?.abort();
    setNfcAbort(null);
    setNfcArmed(false);
  }, [nfcAbort]);

  // ----- Ephemeral guest -----
  const handleProvisionEphemeral = useCallback(async () => {
    const inst = newInstanceId();
    console.log(`[BEGIN: TeamManagement.handleProvisionEphemeral] instance=${inst}`);
    if (!businessId) return;
    setIssuing(true);
    const { data, error } = await (supabase as any).rpc("provision_ephemeral_employee", { _business_id: businessId });
    setIssuing(false);
    if (error) {
      console.error(`[TeamManagement.handleProvisionEphemeral] instance=${inst}`, error.message);
      toast({ title: "Failed to Issue Ephemeral Profile", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Guest Account Issued", description: data?.name ?? "Guest added." });
      setIssuedGuest(data ? { ...data, platform_guid: null } : null);
    }
    console.log(`[END: TeamManagement.handleProvisionEphemeral] instance=${inst}`);
  }, [businessId, toast]);

  // ----- Revoke / Grant -----
  const handleToggleAccess = useCallback(
    async (u: { id: string; status: string; name: string }) => {
      const revoking = u.status === "active";
      const fn = revoking ? "revoke_employee" : "grant_employee_access";
      console.log(`[PHASE_START] TeamManagement.${fn} id=${u.id}`);
      setAccessBusy(u.id);
      const { error } = await (supabase as any).rpc(fn, { _employee_id: u.id });
      setAccessBusy(null);
      if (error) {
        console.error(`[PHASE_ERROR] TeamManagement.${fn}`, error.message);
        const m = error.message ?? "";
        if (m.includes("LAST_ORG_ADMIN_DELETE_ORG")) {
          setPendingRevokeId(u.id);
          setDeleteOrgOpen(true);
          return;
        }
        toast({
          title: revoking ? "Revoke Failed" : "Grant Failed",
          variant: "destructive",
          description: m.includes("NOT_AUTHORIZED") ? "You can only manage people at your level or below." : m,
        });
        return;
      }
      console.log(`[PHASE_END] TeamManagement.${fn}`);
      toast({ title: revoking ? "Access Revoked" : "Access Granted", description: u.name });
      setProfileTarget((p) => (p && p.id === u.id ? { ...p, status: revoking ? "suspended" : "active" } : p));
      if (businessId) await loadRoster(businessId);
    },
    [toast, businessId, loadRoster],
  );

  const handleSetActive = useCallback(async (u: { id: string; status: string; name: string }, active: boolean) => {
    console.log(`[PHASE_START] TeamManagement.setActive id=${u.id} active=${active}`);
    setAccessBusy(u.id);
    const { error } = await (supabase as any).rpc("set_employee_active", { _employee_id: u.id, _active: active });
    setAccessBusy(null);
    if (error) {
      console.error("[PHASE_ERROR] TeamManagement.setActive", error.message);
      const m = error.message ?? "";
      toast({ title: active ? "Activate Failed" : "Deactivate Failed", variant: "destructive",
        description: m.includes("LAST_ORG_ADMIN") ? "Your team needs at least one active Org Admin." : m.includes("NOT_AUTHORIZED") ? "You can only manage people at your level or below." : m });
      return;
    }
    console.log("[PHASE_END] TeamManagement.setActive");
    toast({ title: active ? "Profile Activated" : "Profile Deactivated", description: u.name });
    setProfileTarget((p) => (p && p.id === u.id ? { ...p, status: active ? "active" : "inactive" } : p));
    if (businessId) await loadRoster(businessId);
  }, [toast, businessId, loadRoster]);

  const handleConfirmDeleteOrg = useCallback(async () => {
    const inst = newInstanceId();
    console.log(`[BEGIN: TeamManagement.handleConfirmDeleteOrg] instance=${inst}`);
    if (!businessId) return;
    const { error } = await (supabase as any).from("businesses").delete().eq("id", businessId);
    if (error) {
      toast({ title: "Delete Organization Failed", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Organization Deleted", description: "All members and resources have been removed." });
      setRows([]);
      setBusinessId(null);
    }
    setDeleteOrgOpen(false);
    setPendingRevokeId(null);
    console.log(`[END: TeamManagement.handleConfirmDeleteOrg] instance=${inst}`);
  }, [businessId, toast]);

  const getRoleBadge = (role: PlatformRole) => {
    if (role === "org_admin")
      return (
        <Badge variant="secondary" className="whitespace-nowrap">
          <Key className="w-3 h-3 mr-1" /> Org Admin
        </Badge>
      );
    if (role === "team_lead") return <Badge variant="outline" className="whitespace-nowrap">Team Lead</Badge>;
    return <Badge variant="outline" className="whitespace-nowrap text-muted-foreground">Team Member</Badge>;
  };

  const counts = {
    all: rows.length,
    life: rows.filter((r) => !r.is_ephemeral).length,
    guest: rows.filter((r) => r.is_ephemeral).length,
  };
  const filtered = rows.filter((r) => (filter === "all" ? true : filter === "guest" ? r.is_ephemeral : !r.is_ephemeral));
  const visible = filtered.filter((r) => r.status !== "inactive");
  const deactivated = filtered.filter((r) => r.status === "inactive");

  const statusLine = (u: EmployeeRow) =>
    u.aca_secured && u.platform_guid ? (
      <span className="flex items-center gap-1 text-primary text-xs font-medium">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0" /> ACA Secured
        <span className="font-mono text-[10px] text-muted-foreground ml-1">
          idx-{u.platform_guid.slice(0, 4)}-{u.platform_guid.slice(9, 13)}
        </span>
      </span>
    ) : u.is_ephemeral ? (
      <span className="flex items-center gap-1 text-muted-foreground text-xs font-medium">
        <Ghost className="h-3.5 w-3.5 shrink-0" /> Guest access
      </span>
    ) : (
      <span className="flex items-center gap-1 text-destructive text-xs font-medium">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" /> Pending ACA Link
      </span>
    );

  const myRole = (rows.find((r) => r.user_id && r.user_id === myUserId && r.status === "active")?.platform_role ?? null) as PlatformRole | null;
  const canManage = (u: EmployeeRow) => myRole === "org_admin" || (myRole === "team_lead" && u.platform_role !== "org_admin");

  const mobileCard = (u: EmployeeRow) => (
            <div key={u.id} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 ${u.status === "active" ? "bg-card" : u.status === "inactive" ? "bg-muted/40 opacity-70" : "bg-destructive/5 border-destructive/40"}`}>
              <AccessStatus status={u.status} date={u.status_changed_at} name={u.name} compact />
              <Avatar className="h-8 w-8 shrink-0">
                {!u.is_ephemeral && u.avatar_url && <AvatarImage src={u.avatar_url} alt={u.name} />}
                <AvatarFallback className={u.is_ephemeral ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}>
                  {u.is_ephemeral ? <Ghost className="h-4 w-4" /> : <UserCircle2 className="h-4 w-4" />}
                </AvatarFallback>
              </Avatar>
              <Button variant="ghost" type="button" onClick={() => setProfileTarget(u)} className="min-w-0 flex-1 h-auto p-0 block space-y-0.5 hover:bg-transparent text-left whitespace-normal">
                <p className={`font-medium truncate ${u.status === "active" ? "text-foreground" : "text-muted-foreground line-through"}`}>{u.name}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  {getRoleBadge(u.platform_role)}
                  {statusLine(u)}
                </div>
              </Button>
              {accessBusy === u.id ? <Loader2 className="h-4 w-4 m-2.5 animate-spin" /> : actionsMenu(u)}
            </div>
  );

  const desktopRow = (u: EmployeeRow) => (
                    <tr key={u.id} className={u.status === "active" ? "bg-background hover:bg-muted/20" : u.status === "inactive" ? "bg-muted/30 opacity-70" : "bg-destructive/5"}>
                      <td className="px-3 py-1.5 align-top"><AccessStatus status={u.status} date={u.status_changed_at} name={u.name} compact /></td>
                      <td className="px-3 py-1.5">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-8 w-8">
                            {!u.is_ephemeral && u.avatar_url && <AvatarImage src={u.avatar_url} alt={u.name} />}
                            <AvatarFallback className={u.is_ephemeral ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}>
                              {u.is_ephemeral ? <Ghost className="h-4 w-4" /> : <UserCircle2 className="h-4 w-4" />}
                            </AvatarFallback>
                          </Avatar>
                          <div>
                            <button type="button" onClick={() => setProfileTarget(u)} className={`font-medium hover:underline ${u.status === "active" ? "text-foreground" : "text-muted-foreground line-through"}`}>{u.name}</button>
                            <p className="text-xs text-muted-foreground">{u.is_ephemeral ? "Guest Account" : "Life Member"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-1.5">{getRoleBadge(u.platform_role)}</td>
                      <td className="px-3 py-1.5">{statusLine(u)}</td>
                      <td className="px-3 py-1.5 text-right">{accessBusy === u.id ? <Loader2 className="h-4 w-4 animate-spin inline" /> : actionsMenu(u)}</td>
                    </tr>
  );

  const actionsMenu = (u: EmployeeRow) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0">
          <span className="sr-only">Open menu</span>
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={12}>
        <DropdownMenuLabel>Actions</DropdownMenuLabel>
        <DropdownMenuItem onClick={() => setProfileTarget(u)}>
          <UserCircle2 className="h-4 w-4 mr-2" /> {canManage(u) ? "View / Edit Profile" : "View Profile"}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setProvisionCodeTarget(u)}>
          <KeyRound className="h-4 w-4 mr-2" /> Apply Provisioning Code
        </DropdownMenuItem>
        {canManage(u) && (
          <>
            <DropdownMenuSeparator />
            {u.status === "inactive" ? (
              <DropdownMenuItem onClick={() => handleSetActive(u, true)}>
                <Power className="h-4 w-4 mr-2" /> Activate Profile
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => handleSetActive(u, false)}>
                <PowerOff className="h-4 w-4 mr-2" /> Deactivate Profile
              </DropdownMenuItem>
            )}
            {u.status === "inactive" ? null : u.status === "active" ? (
              <DropdownMenuItem className="text-destructive" onClick={() => handleToggleAccess(u)}>
                <Lock className="h-4 w-4 mr-2" /> Revoke Access
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => handleToggleAccess(u)}>
                <ShieldCheck className="h-4 w-4 mr-2" /> Grant Access
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="space-y-4 sm:space-y-6 max-w-full overflow-x-hidden">
      <div className="space-y-3">
        <div>
          <h1 className="text-xl sm:text-3xl font-bold text-foreground flex items-center gap-2">
            <Building2 className="h-6 w-6 sm:h-8 sm:w-8 text-primary shrink-0" />
            Team Management
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Permanent members hold a Life Account. Guests are temporary, PII-free profiles.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <Button onClick={() => setProvisionOpen(true)} className="w-full sm:w-auto">
            <UserPlus className="mr-2 h-4 w-4" /> Add Member
          </Button>
          <Button variant="outline" onClick={() => setGuestOpen(true)} className="w-full sm:w-auto" disabled={!businessId}>
            <Ghost className="mr-2 h-4 w-4" /> Add Guest
          </Button>
        </div>
      </div>

      <PayCentersPanel businessId={businessId} isOrgAdmin={myRole === "org_admin"} />

      <div className="grid grid-cols-3 gap-2">
        {([
          ["all", "All", counts.all],
          ["life", "Members", counts.life],
          ["guest", "Guests", counts.guest],
        ] as const).map(([key, label, n]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`rounded-lg border p-2 sm:p-3 text-left transition-colors ${
              filter === key ? "border-primary bg-primary/10" : "bg-card hover:bg-muted/40"
            }`}
          >
            <p className="text-lg sm:text-2xl font-bold text-foreground leading-none">{n}</p>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 truncate">{label}</p>
          </button>
        ))}
      </div>

      {/* Mobile cards */}
      <div className="lg:hidden space-y-2">
        {loading ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin inline mr-2" /> Loading team…
          </div>
        ) : visible.length === 0 ? (
          <div className="py-10 px-4 text-center text-sm text-muted-foreground border rounded-lg">
            No profiles here yet.
          </div>
        ) : (
          visible.map(mobileCard)
        )}
        {!loading && deactivated.length > 0 && (
          <div className="pt-2 space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1">Deactivated ({deactivated.length})</p>
            {deactivated.map(mobileCard)}
          </div>
        )}
      </div>

      {/* Desktop table */}
      <Card className="hidden lg:block">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" /> Active Profiles
          </CardTitle>
          <CardDescription>ACA-secured rows resolve to a verified Life by IDIA identity.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="border rounded-lg overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-muted-foreground bg-muted/50 uppercase">
                <tr>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">User Profile</th>
                  <th className="px-3 py-2 font-medium">Platform Role</th>
                  <th className="px-3 py-2 font-medium">ACA Status</th>
                  <th className="px-3 py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {loading ? (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin inline mr-2" /> Loading team…
                  </td></tr>
                ) : visible.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">No profiles here yet.</td></tr>
                ) : (
                  <>
                    {visible.map(desktopRow)}
                    {deactivated.length > 0 && (
                      <tr className="bg-muted/50"><td colSpan={5} className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Deactivated ({deactivated.length})</td></tr>
                    )}
                    {deactivated.map(desktopRow)}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* NFC pairing */}
      <Dialog open={provisionOpen} onOpenChange={(o) => { if (!o) cancelNfc(); setProvisionOpen(o); }}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md max-h-[90dvh] overflow-y-auto p-4 sm:p-6 rounded-xl">
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5 text-primary" /> Add Member</DialogTitle>
            <DialogDescription>Link a Life by IDIA account by its IDIA KEY. No personal details are collected.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Platform Role</Label>
              <Select value={provisionRole} onValueChange={(v) => setProvisionRole(v as PlatformRole)} disabled={nfcArmed}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="org_admin">Org Admin (Ownership)</SelectItem>
                  <SelectItem value="team_lead">Team Lead (Management)</SelectItem>
                  <SelectItem value="team_member">Team Member</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
              {(["manual", "nfc"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  disabled={nfcArmed}
                  onClick={() => setAddMode(m)}
                  className={`flex items-center justify-center gap-1.5 rounded-md py-2 text-sm font-medium transition-colors ${addMode === m ? "bg-background text-foreground shadow-sm" : "text-muted-foreground"}`}
                >
                  {m === "manual" ? <><KeyRound className="h-4 w-4" /> Manual</> : <><Nfc className="h-4 w-4" /> NFC Tap</>}
                </button>
              ))}
            </div>
            {addMode === "manual" ? (
              <div className="space-y-2">
                <Label htmlFor="idia-key-input">IDIA KEY</Label>
                <div className="flex gap-2">
                  <Input
                    id="idia-key-input"
                    value={manualKey}
                    onChange={(e) => updateManualKey(e.target.value)}
                    onPaste={(e) => { e.preventDefault(); updateManualKey(e.clipboardData.getData("text")); }}
                    aria-invalid={keyInputInvalid || keyCheck?.state === "error" || (manualKey.length > 0 && !UUID_RE.test(manualKey))}
                    aria-describedby="idia-key-feedback"
                    disabled={manualBusy}
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    className="font-mono text-xs min-w-0"
                  />
                  <Button type="button" variant="outline" size="icon" onClick={pasteKey} aria-label="Paste IDIA KEY" className="shrink-0">
                    <ClipboardPaste className="h-4 w-4" />
                  </Button>
                </div>
                <p id="idia-key-feedback" aria-live="polite" className={`min-h-4 text-xs break-words ${keyInputInvalid || keyCheck?.state === "error" ? "text-destructive" : keyCheck?.state === "available" ? "text-success" : "text-muted-foreground"}`}>
                  {keyInputInvalid ? "Invalid IDIA KEY. Use exactly 32 hexadecimal characters (0–9, A–F)."
                    : manualKey && !UUID_RE.test(manualKey) ? `Incomplete: ${manualKey.replace(/-/g, "").length} / 32 characters entered`
                    : keyCheck?.key === manualKey ? keyCheck.message : ""}
                </p>
                <Button onClick={handleManualProvisioning} className="w-full" disabled={!businessId || manualBusy || keyInputInvalid || !UUID_RE.test(manualKey) || keyCheck?.key !== manualKey || keyCheck?.state !== "available"}>
                  {manualBusy ? "Adding…" : <><UserPlus className="mr-2 h-4 w-4" /> Add to Team</>}
                </Button>
              </div>
            ) : nfcArmed ? (
              <div className="flex flex-col items-center gap-2 py-6 border rounded-lg bg-muted/30 text-center">
                <Radio className="h-8 w-8 text-primary animate-pulse" />
                <p className="text-sm font-medium">Listening for card tap…</p>
                <Button variant="ghost" size="sm" onClick={cancelNfc}>Cancel</Button>
              </div>
            ) : (
              <Button onClick={handleNfcProvisioning} className="w-full" disabled={!businessId}>
                <Nfc className="mr-2 h-4 w-4" /> Start Pairing
              </Button>
            )}
            <p className="flex items-start gap-2 text-xs text-muted-foreground">
              <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              Keep at least one Org Admin. Revoking the last one deletes the organization.
            </p>
          </div>
        </DialogContent>
      </Dialog>

      {/* Guest / ephemeral profile */}
      <Dialog open={guestOpen} onOpenChange={(o) => { setGuestOpen(o); if (!o) setIssuedGuest(null); }}>
        <DialogContent className="w-[calc(100vw-1.5rem)] max-w-md max-h-[90dvh] overflow-y-auto p-4 sm:p-6 rounded-xl">
          <DialogHeader className="text-left">
            <DialogTitle className="flex items-center gap-2"><Ghost className="h-5 w-5 text-primary" /> Issue Guest Account</DialogTitle>
            <DialogDescription>
              An ephemeral profile for day workers or contractors without a Life Account. It holds no personal details and is added as a Team Member.
            </DialogDescription>
          </DialogHeader>
          {issuedGuest ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-primary/40 bg-primary/5 p-4 text-center space-y-1">
                <Ghost className="h-8 w-8 mx-auto text-primary" />
                <p className="font-semibold text-foreground break-words">{issuedGuest.name}</p>
                <p className="text-xs text-muted-foreground">Active · Team Member</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => { setProvisionCodeTarget(issuedGuest); setGuestOpen(false); setIssuedGuest(null); }}>
                  <KeyRound className="mr-2 h-4 w-4" /> Apply Code
                </Button>
                <Button onClick={() => setIssuedGuest(null)}>Issue Another</Button>
              </div>
            </div>
          ) : (
            <Button className="w-full" onClick={handleProvisionEphemeral} disabled={!businessId || issuing}>
              {issuing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Ghost className="mr-2 h-4 w-4" />}
              Issue Guest Account
            </Button>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteOrgOpen} onOpenChange={setDeleteOrgOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <Trash2 className="h-5 w-5" /> Delete Organization?
            </AlertDialogTitle>
            <AlertDialogDescription>
              You are revoking access for the <strong>last remaining Org Admin</strong>. An organization cannot exist
              without ownership. Confirming will <strong>permanently delete the entire organization</strong>, including
              all team members, schedules, and associated business records. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setPendingRevokeId(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDeleteOrg}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Organization
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <EmployeeProfileSheet
        target={profileTarget}
        actorRole={myRole}
        businessId={businessId}
        onOpenChange={(o) => { if (!o) setProfileTarget(null); }}
        onChanged={() => businessId && loadRoster(businessId)}
        onToggleAccess={(t) => handleToggleAccess(t)}
      />

      <ApplyProvisionCodeDialog
        open={!!provisionCodeTarget}
        onOpenChange={(o) => {
          if (!o) setProvisionCodeTarget(null);
        }}
        employeeId={provisionCodeTarget?.id ?? null}
        employeeName={provisionCodeTarget?.name ?? ""}
        businessId={businessId}
        onApplied={() => businessId && loadRoster(businessId)}
      />
    </div>
  );
}
