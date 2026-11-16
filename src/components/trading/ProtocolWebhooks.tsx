import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Copy, RefreshCw, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";

type Hook = { id: string; url: string; events: string[] };
export default function ProtocolWebhooks() {
  const [key, setKey] = useState("");
  const [url, setUrl] = useState("");
  const [hooks, setHooks] = useState<Hook[]>([]);
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const call = async (path: string, method = "GET", body?: object) => {
    const response = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/protocol-api/v1/webhooks${path}`, {
      method, headers: { "Content-Type": "application/json", "x-api-key": key.trim() },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message ?? "Request failed.");
    return result;
  };
  const run = async (action: () => Promise<void>) => {
    setBusy(true); setError(null);
    try { await action(); } catch (e) { setError(e instanceof Error ? e.message : "Request failed."); }
    finally { setBusy(false); }
  };
  const refresh = async () => { const result = await call(""); setHooks(result.webhooks ?? []); };
  return <section className="min-w-0 space-y-3 border-t pt-4">
    <h2 className="text-base font-semibold">Protocol API Webhooks</h2>
    <div className="space-y-1"><Label htmlFor="webhook-key">Active API or mesh node key</Label><Input id="webhook-key" type="password" autoComplete="off" value={key} onChange={(e) => { setKey(e.target.value); setHooks([]); setSecret(null); }} /></div>
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>120 requests / minute · 10 active webhooks / account</span><Button size="icon" variant="outline" aria-label="Refresh webhooks" title="Refresh webhooks" disabled={busy || !key.trim()} onClick={() => void run(refresh)}><RefreshCw className="h-4 w-4" /></Button></div>
    <div className="flex flex-col gap-2 sm:flex-row"><Input aria-label="Webhook HTTPS address" type="url" placeholder="https://your-company.com/receipts" value={url} onChange={(e) => setUrl(e.target.value)} /><Button disabled={busy || !key.trim() || !url.trim()} onClick={() => void run(async () => { const result = await call("", "POST", { url, events: ["receipt.anchored_l2"] }); setSecret(result.signing_secret); setUrl(""); await refresh(); })}>Register</Button></div>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {secret && <div className="space-y-2 rounded-md border p-3"><p className="text-xs font-medium">Signing secret — shown once</p><code className="block break-all text-xs">{secret}</code><div className="flex gap-2"><Button size="icon" variant="outline" aria-label="Copy signing secret" title="Copy signing secret" onClick={() => void navigator.clipboard.writeText(secret).then(() => toast.success("Signing secret copied"))}><Copy className="h-4 w-4" /></Button><Button size="sm" variant="outline" onClick={() => setSecret(null)}>Dismiss</Button></div></div>}
    {hooks.map((hook) => <div key={hook.id} className="flex items-start gap-2 border-b py-2"><div className="min-w-0 flex-1"><p className="break-all text-sm">{hook.url}</p><p className="break-words text-xs text-muted-foreground">{hook.events.join(", ")}</p></div><Button size="icon" variant="ghost" title="Send test" aria-label="Send webhook test" disabled={busy} onClick={() => void run(async () => { const result = await call("/test", "POST", { webhook_id: hook.id }); const delivered = result.results?.[0]?.delivered; if (!delivered) throw new Error(`Delivery failed (${result.results?.[0]?.response_status ?? "no response"}).`); toast.success("Test delivered"); })}><Send className="h-4 w-4" /></Button><Button size="icon" variant="ghost" title="Disable webhook" aria-label="Disable webhook" disabled={busy} onClick={() => void run(async () => { await call(`/${hook.id}`, "DELETE"); await refresh(); })}><Trash2 className="h-4 w-4" /></Button></div>)}
  </section>;
}