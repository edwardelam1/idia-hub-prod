import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Fingerprint, ShieldCheck, AlertTriangle, Activity, Eye, Download } from "lucide-react";
import { readVulturePayload, useVultureLedger, type VultureLedgerRow } from "@/hooks/useVultureLedger";
import { SovereignWrapper } from "@/components/sovereign/SovereignWrapper";
import { supabase } from "@/integrations/supabase/client";
import { receiptExport } from "@/lib/receipt-export";
import { toast } from "sonner";

const statusConfig = (status: string) => {
  switch (status) {
    case "success":
    case "committed":
    case "staged_for_notarization":
    case "anchored":
      return {
        classes: "bg-emerald-500/10 text-emerald-600 border-emerald-200/50",
        icon: <ShieldCheck className="w-3 h-3 mr-1" />,
      };
    case "failed":
    case "rejected":
    case "quarantined":
      return {
        classes: "bg-red-500/10 text-red-600 border-red-200/50",
        icon: <AlertTriangle className="w-3 h-3 mr-1" />,
      };
    case "processing":
    default:
      return {
        classes: "bg-blue-500/10 text-blue-600 border-blue-200/50",
        icon: <Loader2 className="w-3 h-3 mr-1 animate-spin" />,
      };
  }
};

export default function VultureLedgerTable() {
  console.info("[BEGIN: VultureUI.LedgerTableRender] Initializing Provenance Ledger Table.");
  const { rows, loading, error } = useVultureLedger();
  const [inspecting, setInspecting] = useState<VultureLedgerRow | null>(null);
  const [payload, setPayload] = useState<string | null>(null);
  const [payloadError, setPayloadError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const exportReceipts = async (format: "csv" | "ndjson") => {
    setExporting(true);
    try {
      const ids = rows.filter((row) => row.kind === "ledger").map((row) => row.id);
      const { data, error } = await supabase.rpc("export_vulture_receipts", { _ids: ids });
      if (error) throw error;
      const content = receiptExport(data as Record<string, unknown>[], format);
      const url = URL.createObjectURL(new Blob([content], { type: format === "csv" ? "text/csv" : "application/x-ndjson" }));
      const link = document.createElement("a"); link.href = url; link.download = `vulture-receipts.${format}`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { toast.error(e instanceof Error ? e.message : "Receipt export unavailable."); }
    finally { setExporting(false); }
  };

  const inspect = async (r: VultureLedgerRow) => {
    setInspecting(r);
    setPayload(null);
    setPayloadError(null);
    try {
      const data = await readVulturePayload(r.kind, r.id);
      setPayload(data == null ? "No payload stored." : typeof data === "string" ? data : JSON.stringify(data, null, 2));
    } catch (e: any) {
      setPayloadError(e?.message ?? "Could not decrypt this record.");
    }
  };

  useEffect(() => {
    console.info(
      `[PROCESS: VultureUI.LedgerTableRender] Data state updated. Rows: ${rows.length}, Loading: ${loading}`,
    );
  }, [rows, loading]);

  return (
    <SovereignWrapper id="vulture.provenance.ledger">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-background px-3 py-3">
        <div className="flex items-center gap-2">
          <Fingerprint className="h-5 w-5 text-[#007AFF]" />
          <h3 className="text-sm font-bold text-foreground">Immutable Provenance Ledger</h3>
        </div>
        <Badge variant="outline" className="bg-[#FBFBFD] text-[#86868B] border-[#E5E5EA] font-mono text-[10px]">
          {rows.length} EVENTS SYNCED
        </Badge>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2"><span className="text-xs text-muted-foreground">Receipt metadata</span>{(["csv", "ndjson"] as const).map((format) => <Button key={format} variant="outline" size="sm" disabled={loading || exporting || !rows.some((row) => row.kind === "ledger")} onClick={() => void exportReceipts(format)} className="gap-1"><Download className="h-3 w-3" />{format.toUpperCase()}</Button>)}</div>

      <CardContent className="p-0 bg-[#FBFBFD]">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 text-[#86868B]">
            <Activity className="h-6 w-6 animate-pulse mb-2 text-[#007AFF]" />
            <span className="text-[10px] font-bold uppercase tracking-widest">Synchronizing Mesh Ledger...</span>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
            <AlertTriangle className="h-8 w-8 text-red-500 mb-2" />
            <p className="text-[11px] text-red-600 font-mono max-w-md">{error}</p>
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 opacity-50">
            <Fingerprint className="h-8 w-8 text-[#D2D2D7] mb-2" />
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#86868B]">No telemetry recorded yet</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-[#F2F2F7]/50 border-b border-[#E5E5EA]">
                <tr>
                  <th className="px-6 py-3 text-[10px] font-black text-[#86868B] uppercase tracking-[0.15em]">
                    Edge Source
                  </th>
                  <th className="px-6 py-3 text-[10px] font-black text-[#86868B] uppercase tracking-[0.15em]">State</th>
                  <th className="px-6 py-3 text-[10px] font-black text-[#86868B] uppercase tracking-[0.15em]">
                    Raw Telemetry Hash
                  </th>
                  <th className="px-6 py-3 text-[10px] font-black text-[#86868B] uppercase tracking-[0.15em]">
                    Sanitized / On-Chain
                  </th>
                  <th className="px-6 py-3 text-[10px] font-black text-[#86868B] uppercase tracking-[0.15em]">
                    Timestamp
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E5EA] bg-white">
                {rows.map((r) => {
                  const status = statusConfig(r.status);

                  return (
                    <tr key={r.id} className="hover:bg-[#FBFBFD] transition-colors group">
                      <td className="px-6 py-3">
                        <div className="flex flex-col">
                          <span
                            className="font-mono text-[11px] font-semibold text-[#1D1D1F] truncate max-w-[180px]"
                            title={r.original_file_name ?? r.node_id ?? ""}
                          >
                            {r.original_file_name ?? r.node_id ?? r.source}
                          </span>
                          {r.record_count && (
                            <span className="text-[9px] text-[#86868B] uppercase mt-0.5">
                              VOL: {r.record_count} events
                            </span>
                          )}
                          <div className="mt-1 flex items-center gap-1">
                            {r.cjis_isolated && (
                              <Badge variant="secondary" className="px-1.5 py-0 text-[9px]">CJIS</Badge>
                            )}
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 gap-1 px-1.5 text-[10px]"
                              aria-label="View decrypted payload"
                              onClick={() => void inspect(r)}
                            >
                              <Eye className="h-3 w-3" /> View
                            </Button>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-3">
                        <Badge
                          variant="outline"
                          className={`font-mono text-[9px] uppercase px-2 py-0.5 ${status.classes}`}
                        >
                          <div className="flex items-center">
                            {status.icon}
                            {r.status.replace(/_/g, " ")}
                          </div>
                        </Badge>
                        {r.error_message && (
                          <div
                            className="text-[9px] text-red-500 mt-1 max-w-[150px] truncate font-mono"
                            title={r.error_message}
                          >
                            {r.error_message}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-3">
                        <code className="font-mono text-[11px] text-[#86868B] bg-[#F2F2F7] px-1.5 py-0.5 rounded">
                          {r.raw_hash?.slice(0, 16) ?? "PENDING_HASH...."}
                        </code>
                      </td>
                      <td className="px-6 py-3">
                        <code className="font-mono text-[11px] font-bold text-violet-600 bg-violet-50 px-1.5 py-0.5 rounded">
                          {r.tx_hash ? `tx ${r.tx_hash.slice(0, 12)}` : r.sanitized_hash?.slice(0, 16) ?? "—"}
                        </code>
                      </td>
                      <td className="px-6 py-3">
                        <span className="text-[11px] text-[#86868B] font-medium">
                          {new Date(r.created_at).toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <Dialog open={!!inspecting} onOpenChange={(open) => !open && setInspecting(null)}>
        <DialogContent className="w-[calc(100vw-2rem)] max-w-2xl">
          <DialogHeader>
            <DialogTitle>Decrypted payload</DialogTitle>
            <DialogDescription>
              Stored encrypted (AES-256). This view is recorded in the security audit log.
            </DialogDescription>
          </DialogHeader>
          {payloadError ? (
            <p className="text-sm text-destructive">{payloadError}</p>
          ) : payload === null ? (
            <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin" /></div>
          ) : (
            <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-all rounded-md bg-muted p-3 font-mono text-[11px]">
              {payload}
            </pre>
          )}
        </DialogContent>
      </Dialog>
    </SovereignWrapper>
  );
}
