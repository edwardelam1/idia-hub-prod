import { useCallback, useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Landmark, MoreVertical, Plus, Power, Trash2, ArrowRightLeft, Loader2, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { payCenterError } from "@/lib/pay-center-errors";

export interface PayCenter {
  id: string; name: string; code: string | null; is_active: boolean;
  balance: number; member_count: number; spend_30d: number;
}
interface Summary { central_balance: number; pay_centers: PayCenter[] }

const cr = (n: number) => `${Number(n ?? 0).toFixed(2)} CR`;

export function PayCentersPanel({ businessId, isOrgAdmin, onChanged }: {
  businessId: string | null; isOrgAdmin: boolean; onChanged?: () => void;
}) {
  const { toast } = useToast();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState(""); const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<PayCenter | null>(null);
  const [moveTarget, setMoveTarget] = useState<PayCenter | null>(null);
  const [amount, setAmount] = useState("");
  const [direction, setDirection] = useState<"in" | "out">("in");

  const load = useCallback(async () => {
    if (!businessId) return;
    setLoading(true);
    const { data, error } = await (supabase as any).rpc("get_business_wallet_summary", { _business_id: businessId });
    if (error) console.error("[PayCentersPanel.load]", error.message);
    setSummary(error ? null : data);
    setLoading(false);
  }, [businessId]);
  useEffect(() => { load(); }, [load]);

  const run = async (label: string, fn: () => Promise<{ error: any }>, ok: string) => {
    console.log(`[PHASE_START] PayCenters.${label}`);
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    if (error) {
      console.error(`[PHASE_ERROR] PayCenters.${label}`, error.message);
      toast({ title: "Couldn't complete that", description: payCenterError(error.message), variant: "destructive" });
      return false;
    }
    console.log(`[PHASE_END] PayCenters.${label}`);
    toast({ title: ok });
    await load(); onChanged?.();
    return true;
  };

  const create = async () => {
    if (await run("create", () => (supabase as any).rpc("create_pay_center", { _business_id: businessId, _name: name, _code: code || null }), `${name.trim()} created`)) {
      setCreateOpen(false); setName(""); setCode("");
    }
  };
  const toggle = (p: PayCenter) => run("toggle", () => (supabase as any).rpc("set_pay_center_active", { _pay_center_id: p.id, _active: !p.is_active }),
    p.is_active ? `${p.name} deactivated` : `${p.name} reactivated`);
  const remove = async () => {
    if (!removeTarget) return;
    const t = removeTarget;
    if (await run("remove", () => (supabase as any).rpc("remove_pay_center", { _pay_center_id: t.id }), `${t.name} removed`)) setRemoveTarget(null);
  };
  const move = async () => {
    if (!moveTarget) return;
    const n = Number(amount);
    if (!(n > 0)) { toast({ title: "Enter an amount greater than zero", variant: "destructive" }); return; }
    if (await run("allocate", () => (supabase as any).rpc("allocate_credits_to_pay_center", {
      _business_id: businessId, _pay_center_id: moveTarget.id, _amount: direction === "in" ? n : -n,
    }), direction === "in" ? "Credits allocated" : "Credits returned to central wallet")) { setMoveTarget(null); setAmount(""); }
  };

  const centers = summary?.pay_centers ?? [];

  return (
    <Card>
      <CardContent className="p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 font-semibold text-foreground"><Landmark className="h-4 w-4 text-primary shrink-0" />Pay Centers</h2>
            <p className="text-xs text-muted-foreground">Departments that hold company Synapse credits.</p>
          </div>
          {isOrgAdmin && (
            <Button size="sm" onClick={() => setCreateOpen(true)} disabled={!businessId} className="shrink-0">
              <Plus className="h-4 w-4 mr-1" />Add a Pay Center
            </Button>
          )}
        </div>

        <div className="rounded-lg border bg-muted/40 p-3 flex items-center justify-between">
          <span className="text-xs text-muted-foreground">Central company wallet</span>
          <span className="font-semibold text-foreground tabular-nums">{summary ? cr(summary.central_balance) : "—"}</span>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground py-2"><Loader2 className="h-4 w-4 animate-spin inline mr-2" />Loading…</p>
        ) : centers.length === 0 ? (
          <p className="text-sm text-muted-foreground py-2">No pay centers yet.{isOrgAdmin ? " Add one for each department, like Finance or Research." : ""}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {centers.map((p) => (
              <li key={p.id} className={`rounded-lg border p-3 ${p.is_active ? "bg-card" : "bg-muted/40 opacity-75"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{p.name}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {p.code && <Badge variant="outline" className="text-[10px]">{p.code}</Badge>}
                      <Badge variant={p.is_active ? "secondary" : "outline"} className="text-[10px]">{p.is_active ? "Active" : "Deactivated"}</Badge>
                    </div>
                  </div>
                  {isOrgAdmin && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Manage ${p.name}`}><MoreVertical className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem disabled={!p.is_active} onClick={() => { setDirection("in"); setMoveTarget(p); }}>
                          <ArrowRightLeft className="h-4 w-4 mr-2" />Move credits
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => toggle(p)}>
                          <Power className="h-4 w-4 mr-2" />{p.is_active ? "Deactivate" : "Reactivate"}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-destructive" onClick={() => setRemoveTarget(p)}>
                          <Trash2 className="h-4 w-4 mr-2" />Remove
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
                <div className="mt-2 grid grid-cols-3 gap-1 text-[11px]">
                  <div><p className="text-muted-foreground">Balance</p><p className="font-semibold text-foreground tabular-nums">{Number(p.balance).toFixed(2)}</p></div>
                  <div><p className="text-muted-foreground">30-day spend</p><p className="font-semibold text-foreground tabular-nums">{Number(p.spend_30d).toFixed(2)}</p></div>
                  <div><p className="text-muted-foreground">Members</p><p className="font-semibold text-foreground flex items-center gap-1"><Users className="h-3 w-3" />{p.member_count}</p></div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>Add a Pay Center</DialogTitle>
            <DialogDescription>Create a department that can receive company credits and have members assigned.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label htmlFor="pc-name">Name</Label>
              <Input id="pc-name" maxLength={60} placeholder="e.g. Accounts Payable" value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="pc-code">Short code (optional)</Label>
              <Input id="pc-code" maxLength={12} placeholder="e.g. AP" value={code} onChange={(e) => setCode(e.target.value)} /></div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button onClick={create} disabled={busy || !name.trim()}>{busy ? "Creating…" : "Create"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!moveTarget} onOpenChange={(o) => { if (!o) { setMoveTarget(null); setAmount(""); } }}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <DialogHeader>
            <DialogTitle>Move credits · {moveTarget?.name}</DialogTitle>
            <DialogDescription>Central wallet: {summary ? cr(summary.central_balance) : "—"} · {moveTarget?.name}: {moveTarget ? cr(moveTarget.balance) : "—"}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            <Button variant={direction === "in" ? "default" : "outline"} onClick={() => setDirection("in")}>To pay center</Button>
            <Button variant={direction === "out" ? "default" : "outline"} onClick={() => setDirection("out")}>Back to central</Button>
          </div>
          <div className="space-y-1.5"><Label htmlFor="pc-amt">Amount (CR)</Label>
            <Input id="pc-amt" type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setMoveTarget(null)}>Cancel</Button>
            <Button onClick={move} disabled={busy}>{busy ? "Moving…" : "Confirm"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!removeTarget} onOpenChange={(o) => { if (!o) setRemoveTarget(null); }}>
        <AlertDialogContent className="w-[calc(100vw-2rem)] max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removeTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {removeTarget && Number(removeTarget.balance) > 0 ? `${cr(removeTarget.balance)} will return to the central wallet. ` : ""}
              {removeTarget?.member_count ? `${removeTarget.member_count} member(s) will be unassigned. ` : ""}
              Its credit history is kept.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={(e) => { e.preventDefault(); remove(); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {busy ? "Removing…" : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}
