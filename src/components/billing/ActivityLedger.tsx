import { UsdcIcon, SynapseCreditIcon } from "@/components/brand/TokenIcons";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { History, Receipt, ExternalLink, Activity, Clock, Hash, Copy, ArrowUpRight, ArrowDownLeft } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { IdiaTokenIcon } from "@/components/brand/TokenIcons";
import type { ReactNode } from "react";
import { formatCredits } from "@/lib/utils";
import ContributorSettlementHashes from "./ContributorSettlementHashes";

export type LedgerRail = "tradfi" | "defi";

const CRYPTO_SOURCES = ["usdc", "metamask", "on-chain", "onchain", "crypto", "wallet", "base"];
const FIAT_SOURCES = ["fiat", "fbo", "wix", "card", "ach", "wire", "bank", "stripe", "worldpay"];
const FIAT_TX_TYPES = ["synapse_purchase", "credit_purchase", "settlement", "bank_settlement"];

/** Returns the rail a ledger row belongs to, or null for internal credit accounting. */
const classifyRail = (r: any): LedgerRail | null => {
  const fundingSource = (r.funding_source ?? "").toString().toLowerCase();
  const txType = (r.transaction_type ?? "").toString().toLowerCase();

  if (FIAT_SOURCES.some((s) => fundingSource.includes(s))) return "tradfi";
  if (!!r.blockchain_tx_hash || !!r.circle_transfer_id) return "defi";
  if (CRYPTO_SOURCES.some((s) => fundingSource.includes(s))) return "defi";
  if (FIAT_TX_TYPES.includes(txType)) return "tradfi";
  return null;
};

const basescanTxUrl = (hash: string) => `https://basescan.org/tx/${hash}`;
const isTxHash = (v?: string | null) => !!v && /^0x[a-fA-F0-9]{64}$/.test(v);


type Asset = "USDC" | "IDIA" | "CREDITS";
const assetOf = (tx: any): Asset => {
  const t = String(tx.routing_type ?? tx.routing ?? "").toLowerCase();
  if (t.includes("idia_royalty")) return "IDIA";
  if (t.includes("data_sale_payout")) return "USDC";
  return "CREDITS";
};

const AssetIcon = ({ asset, debit }: { asset: Asset; debit: boolean }) => {
  if (asset === "USDC") return <UsdcIcon className="h-5 w-5" />;
  if (asset === "IDIA") return <IdiaTokenIcon className="h-5 w-5" />;
  return (
    <span className="relative">
      <SynapseCreditIcon className="h-5 w-5" />
      {debit ? (
        <ArrowUpRight className="absolute -bottom-1 -right-1.5 h-3 w-3 text-destructive" />
      ) : (
        <ArrowDownLeft className="absolute -bottom-1 -right-1.5 h-3 w-3 text-primary" />
      )}
    </span>
  );
};

const AmountText = ({ tx, asset, className = "" }: { tx: any; asset: Asset; className?: string }) => (
  <div className={`text-right shrink-0 ${className}`}>
    <div className={`font-semibold font-mono tabular-nums ${tx.isDebit ? "text-destructive" : "text-primary"}`}>
      {tx.isDebit ? "−" : "+"}
      {formatCredits(Math.abs(tx.credits))}
      <span className="ml-1 text-[0.7em] font-normal opacity-80">{asset === "CREDITS" ? "credits" : asset}</span>
    </div>
    <div className="text-[10px] font-mono text-muted-foreground">${Math.abs(Number(tx.amount)).toFixed(2)}</div>
  </div>
);

const Field = ({ icon, label, children }: { icon?: ReactNode; label: string; children: ReactNode }) => (
  <div className="space-y-1 min-w-0">
    <div className="flex items-center gap-1.5 text-muted-foreground text-[10px] font-bold uppercase tracking-wider">
      {icon} {label}
    </div>
    <p className="text-sm font-bold text-foreground capitalize break-words">{children}</p>
  </div>
);

interface ActivityLedgerProps {
  rail: LedgerRail;
  title?: string;
  description?: string;
}

const ActivityLedger = ({ rail, title, description }: ActivityLedgerProps) => {
  const { user } = useAuth();
  const userId = user?.user_id;
  const [selected, setSelected] = useState<any | null>(null);
  const copyMeta = (tx: any) => {
    navigator.clipboard.writeText(JSON.stringify(tx, null, 2));
    toast.success("Ledger copied", { description: "Receipt metadata copied to clipboard." });
  };

  const { data: ledgerTransactions = [], isLoading } = useQuery({
    queryKey: ["activity-ledger", userId],
    queryFn: async () => {
      if (!userId) return [];
      const { data, error } = await supabase
        .from("synapse_credit_ledger")
        .select(
          "id, amount, amount_usdc, entry_type, transaction_type, status, description, funding_source, created_at, transaction_id, blockchain_tx_hash, circle_transfer_id, reference_id"
        )
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data ?? []).map((r: any) => {
        const credits = Number(r.amount ?? 0);
        const isDebit = credits < 0;
        const usd = r.amount_usdc != null ? Number(r.amount_usdc) : Math.abs(credits) * 0.75;
        return {
          id: r.id,
          reference: r.description || r.transaction_type || "Settlement",
          routing_type: r.transaction_type,
          routing: r.entry_type || r.transaction_type || "ledger",
          payment_method: r.funding_source || (r.amount_usdc != null ? "usdc" : "fiat"),
          amount: usd,
          credits,
          isDebit,
          created_at: r.created_at,
          transaction_hash: r.blockchain_tx_hash || r.circle_transfer_id || r.transaction_id,
          blockchain_tx_hash: r.blockchain_tx_hash,
          transaction_id: r.transaction_id,
          status: r.status,
          reference_id: r.reference_id ?? null,
          rail: classifyRail(r),
        };

      });
    },
    enabled: !!userId,
  });

  const rows = ledgerTransactions.filter((tx: any) => tx.rail === rail);


  return (
    <Card className="border-none shadow-none bg-transparent">
      <CardHeader className="px-0">
        <CardTitle className="flex items-center gap-2">
          <Receipt className="h-5 w-5 text-primary" />
          {title ?? (rail === "defi" ? "On-Chain Activity Ledger" : "TradFi Activity Ledger")}
        </CardTitle>
        <CardDescription>
          {description ??
            (rail === "defi"
              ? "Wallet-rail settlements, USDC transfers, and on-chain proofs."
              : "Bank, card, and FBO custody settlements processed on fiat rails.")}
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        {isLoading ? (
          <div className="p-8 text-center text-muted-foreground text-sm">Loading ledger…</div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground">
            <History className="h-12 w-12 mx-auto mb-4 opacity-10" />
            <p className="text-sm italic">
              No {rail === "defi" ? "on-chain" : "fiat-rail"} settlement activity recorded for this account.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {rows.map((tx: any) => {
              const asset = assetOf(tx);
              return (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => setSelected(tx)}
                  className="w-full flex items-center gap-3 p-3 border rounded-xl bg-card hover:bg-muted/40 transition-all active:scale-[0.98] shadow-sm text-left"
                >
                  <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center shrink-0">
                    <AssetIcon asset={asset} debit={tx.isDebit} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-sm truncate text-foreground">{tx.reference || "Settlement"}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-[10px] font-medium text-muted-foreground">
                        {new Date(tx.created_at).toLocaleDateString()}
                      </p>
                      <Badge variant="outline" className="text-[8px] h-3.5 px-1 uppercase font-black tracking-tighter opacity-60">
                        {asset === "CREDITS" ? "Synapse credits" : asset}
                      </Badge>
                    </div>
                  </div>
                  <AmountText tx={tx} asset={asset} className="text-sm" />
                </button>
              );
            })}
          </div>
        )}

        <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
          <DialogContent className="max-w-md w-[calc(100vw-2rem)] p-0 overflow-hidden rounded-3xl max-h-[90dvh] overflow-y-auto">
            {selected && (() => {
              const asset = assetOf(selected);
              return (
                <>
                  <DialogHeader className="p-0 space-y-0">
                    <div className="bg-primary text-primary-foreground p-6 sm:p-8">
                      <div className="flex justify-between items-start mb-4">
                        <div className="space-y-1 min-w-0 text-left">
                          <DialogTitle className="text-[10px] font-black uppercase tracking-[0.2em] opacity-70 m-0">
                            Sovereign Receipt
                          </DialogTitle>
                          <DialogDescription className="font-mono text-[9px] opacity-60 text-primary-foreground break-all">
                            ID: {selected.id}
                          </DialogDescription>
                        </div>
                        <Activity className="w-8 h-8 opacity-20 shrink-0" />
                      </div>
                      <div className="text-center py-2">
                        <p className="text-[11px] font-bold uppercase tracking-widest opacity-70 mb-1">Verified Amount</p>
                        <h2 className="text-3xl sm:text-4xl font-black tracking-tight break-words">
                          {selected.isDebit ? "−" : "+"}
                          {formatCredits(Math.abs(selected.credits))} <span className="text-base font-semibold">credits</span>
                        </h2>
                        <p className="text-sm opacity-80 mt-1 font-mono">
                          {selected.isDebit ? "−" : "+"}${Math.abs(Number(selected.amount)).toFixed(2)} USD
                        </p>
                        <Badge className="mt-3 bg-primary-foreground/10 border-primary-foreground/20 text-primary-foreground text-[10px] font-black uppercase tracking-widest">
                          {String(selected.routing || "ledger").replace(/_/g, " ")}
                        </Badge>
                      </div>
                    </div>
                  </DialogHeader>
                  <div className="p-5 sm:p-6 space-y-5">
                    <div className="grid grid-cols-2 gap-4">
                      <Field icon={<Clock size={12} />} label="Verification time">
                        {new Date(selected.created_at).toLocaleString()}
                      </Field>
                      <Field icon={<Hash size={12} />} label="Asset rail">
                        {asset === "USDC" ? "Crypto · USDC" : asset === "IDIA" ? "Crypto · IDIA Token" : rail === "defi" ? "On-chain · Synapse credits" : "Fiat / FBO"}
                      </Field>
                      <Field label="Gateway">{selected.payment_method || "Internal"}</Field>
                      <Field label="Status">{selected.status || "settled"}</Field>
                    </div>
                    {isTxHash(selected.blockchain_tx_hash) ? (
                      <div className="border-t pt-4">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">Base transaction</p>
                        <a
                          href={basescanTxUrl(selected.blockchain_tx_hash)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="break-all font-mono text-xs text-primary underline inline-flex items-start gap-1"
                        >
                          {selected.blockchain_tx_hash}
                          <ExternalLink className="h-3 w-3 shrink-0 mt-0.5" />
                        </a>
                      </div>
                    ) : selected.transaction_hash ? (
                      <div className="border-t pt-4">
                        <p className="text-[10px] font-bold uppercase text-muted-foreground">Settlement reference</p>
                        <p className="break-all font-mono text-xs">{selected.transaction_hash}</p>
                      </div>
                    ) : null}
                    {selected.reference_id && <ContributorSettlementHashes referenceId={selected.reference_id} />}
                    <Button variant="outline" size="sm" className="w-full text-[10px] uppercase tracking-widest" onClick={() => copyMeta(selected)}>
                      <Copy className="h-3 w-3 mr-2" /> Copy ledger metadata
                    </Button>
                  </div>
                </>
              );
            })()}
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
};

export default ActivityLedger;
