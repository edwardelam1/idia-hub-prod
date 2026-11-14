import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useSynapseCredits } from "@/contexts/SynapseCreditsContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { WalletSourceSelector } from "./WalletSourceSelector";
import { canCover, eligibleCenters, registerCreditPrompt, type CreditSource, type PayCenterOption } from "@/lib/credit-source";

export function CreditSourcePrompt() {
  const [request, setRequest] = useState<{ name: string; amount?: number; centers: PayCenterOption[] } | null>(null);
  const [source, setSource] = useState("personal");
  const pending = useRef<((value: CreditSource | null) => void) | null>(null);
  const selecting = useRef(false);
  const { balanceData } = useSynapseCredits();
  const queryClient = useQueryClient();
  const finish = (value: CreditSource | null) => { pending.current?.(value); pending.current = null; selecting.current = false; setRequest(null); };
  useEffect(() => registerCreditPrompt(async (name, amount) => {
    if (selecting.current) throw new Error("Finish the current payment selection first.");
    selecting.current = true;
    const { data, error } = await supabase.rpc("get_my_pay_centers");
    if (error) { selecting.current = false; throw new Error("Couldn't check credit access. Please try again."); }
    const centers = eligibleCenters(data as unknown as PayCenterOption[], "spend");
    queryClient.invalidateQueries({ queryKey: ["my-pay-centers"] });
    if (!centers.length) { selecting.current = false; return {}; }
    setSource("personal"); setRequest({ name, amount, centers });
    return new Promise<CreditSource | null>((resolve) => { pending.current = resolve; });
  }), [queryClient]);
  useEffect(() => () => { pending.current?.(null); }, []);
  const selected = request?.centers.find((p) => p.id === source);
  const balance = source === "personal" ? Number(balanceData?.available_credits ?? 0) : Number(selected?.balance ?? 0);
  const enough = canCover(balance, request?.amount);
  return <Dialog open={!!request} onOpenChange={(open) => { if (!open) finish(null); }}><DialogContent className="w-[calc(100vw-2rem)] max-w-md max-h-[90dvh] overflow-y-auto">
    <DialogHeader><DialogTitle>Payment source</DialogTitle><DialogDescription>{request?.name.replace(/-/g, " ")} {request?.amount !== undefined ? `· ${request.amount.toFixed(2)} CR` : "· Final charge calculated at checkout"}</DialogDescription></DialogHeader>
    <WalletSourceSelector centers={request?.centers ?? []} value={source} onChange={setSource} />
    <p className="text-sm text-muted-foreground">Available: <span className="font-mono text-foreground">{balance.toFixed(2)} CR</span></p>
    {!enough && <p role="alert" className="text-sm text-destructive">Insufficient credits in this wallet.</p>}
    <div className="grid grid-cols-2 gap-2"><Button variant="outline" onClick={() => finish(null)}>Cancel</Button><Button disabled={!enough || (source !== "personal" && !selected)} onClick={() => finish(source === "personal" ? {} : { pay_center_id: source })}>Continue</Button></div>
  </DialogContent></Dialog>;
}