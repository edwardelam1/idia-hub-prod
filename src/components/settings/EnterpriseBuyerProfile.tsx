import { useCallback, useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FileSignature, Target, Wallet, ShieldCheck, ShieldAlert, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { formatIdiaKey } from "@/lib/team-presentation";

const CDLA_VERSION = "1.0";
const FALLBACK_INDUSTRIES = ["Agriculture","Automotive","Aviation","Cannabis","Construction","E-Commerce","Education","Energy & Utilities","Entertainment","Event Services","Financial Services","Fitness & Wellness","Food & Beverage Production","Funeral Services","Government & Public","Grocer","Healthcare","Hospitality","Logistics","Manufacturing","Marine & Maritime","Media & Publishing","Mining & Extraction","Non-Profit","Personal Services","Pet Services","Professional Services","Real Estate","Retail","Security Services","Telecommunications","Travel & Tourism"];
const LATENCY = [
  { v: "STREAMING", l: "Real-time stream" },
  { v: "INTRADAY", l: "Hourly / intraday" },
  { v: "BATCH", l: "Daily batch" },
];
const DESTINATIONS = [
  { v: "protocol_webhook", l: "Protocol API webhook" },
  { v: "s3_iceberg", l: "S3 / Iceberg bucket" },
  { v: "lora_mesh", l: "LoRa mesh" },
];
const fmtCR = (n: number) => `${(Number(n) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} CR`;

interface Props { businessId: string; canEdit: boolean }

export default function EnterpriseBuyerProfile({ businessId, canEdit }: Props) {
  const [loading, setLoading] = useState(true);
  const [cdla, setCdla] = useState<{ version: string | null; at: string | null; key: string | null; title: string | null }>({ version: null, at: null, key: null, title: null });
  const [title, setTitle] = useState("");
  const [signing, setSigning] = useState(false);
  const [industries, setIndustries] = useState<string[]>([]);
  const [catalog, setCatalog] = useState<string[]>(FALLBACK_INDUSTRIES);
  const [industryQuery, setIndustryQuery] = useState("");
  useEffect(() => {
    supabase.from("taxonomy_verticals" as any).select("name").eq("is_active", true).order("name").then(({ data }) => {
      const names = ((data ?? []) as any[]).map((r) => r.name).filter(Boolean);
      if (names.length) setCatalog(Array.from(new Set(names)).sort((a, b) => a.localeCompare(b)));
    });
  }, []);
  const [latency, setLatency] = useState<string>("");
  const [destination, setDestination] = useState<string>("");
  const [savingReq, setSavingReq] = useState(false);
  const [wallet, setWallet] = useState<{ central: number; centers: number; allocated: number; spend30: number } | null>(null);
  const [mfa, setMfa] = useState<"aal2" | "enrolled" | "none" | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [biz, ws, aal, factors] = await Promise.all([
      supabase.from("businesses").select("cdla_version,cdla_accepted_at,cdla_signatory_idia_key,cdla_signatory_title,buyer_industries,buyer_latency,buyer_destination" as any).eq("id", businessId).maybeSingle(),
      supabase.rpc("get_business_wallet_summary" as any, { _business_id: businessId }),
      supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
      supabase.auth.mfa.listFactors(),
    ]);
    if (biz.error) toast.error(`Couldn't load enterprise profile: ${biz.error.message}`);
    const b = (biz.data ?? {}) as any;
    setCdla({ version: b.cdla_version ?? null, at: b.cdla_accepted_at ?? null, key: b.cdla_signatory_idia_key ?? null, title: b.cdla_signatory_title ?? null });
    setIndustries(b.buyer_industries ?? []);
    setLatency(b.buyer_latency ?? "");
    setDestination(b.buyer_destination ?? "");
    if (!ws.error && ws.data) {
      const d = ws.data as any;
      const centers = (d.pay_centers ?? []) as any[];
      setWallet({
        central: Number(d.central_balance) || 0,
        centers: centers.filter((c) => c.is_active).length,
        allocated: centers.reduce((a, c) => a + (Number(c.balance) || 0), 0),
        spend30: centers.reduce((a, c) => a + (Number(c.spend_30d) || 0), 0),
      });
    }
    const verified = (factors.data?.totp ?? []).some((f: any) => f.status === "verified");
    setMfa(aal.data?.currentLevel === "aal2" ? "aal2" : verified ? "enrolled" : "none");
    setLoading(false);
  }, [businessId]);

  useEffect(() => { void load(); }, [load]);

  const sign = async () => {
    setSigning(true);
    const { error } = await supabase.rpc("execute_business_cdla" as any, { _business_id: businessId, _version: CDLA_VERSION, _title: title });
    setSigning(false);
    if (error) {
      const m = error.message.includes("NOT_ORG_ADMIN") ? "Only an active Org Admin can sign for the company."
        : error.message.includes("INVALID_TITLE") ? "Enter your title (2–80 characters)."
        : error.message.includes("IDIA_KEY_MISSING") ? "Your account has no IDIA KEY." : error.message;
      toast.error(m); return;
    }
    toast.success("Data license agreement signed for the company");
    setTitle(""); void load();
  };

  const saveReq = async () => {
    setSavingReq(true);
    const { error } = await supabase.from("businesses").update({
      buyer_industries: industries, buyer_latency: latency || null, buyer_destination: destination || null,
    } as any).eq("id", businessId);
    setSavingReq(false);
    if (error) toast.error(error.message); else toast.success("Buyer requirements saved");
  };

  if (loading) return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><FileSignature className="h-4 w-4 text-primary" />Company Data License</CardTitle>
          <CardDescription>Signed once by an Org Admin on behalf of the company.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {cdla.at ? (
            <div className="space-y-1">
              <Badge variant="outline" className="border-success text-success">Signed · v{cdla.version}</Badge>
              <p className="text-muted-foreground">{new Date(cdla.at).toLocaleString()}</p>
              <p>{cdla.title}</p>
              {cdla.key && <p className="font-mono text-xs break-all text-muted-foreground">IDIA KEY {formatIdiaKey(cdla.key).value}</p>}
            </div>
          ) : <Badge variant="outline">Not signed</Badge>}
          {canEdit && (
            <div className="space-y-2 pt-1">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">{cdla.at ? "Re-sign as" : "Your title"}</Label>
              <div className="flex gap-2">
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Chief Data Officer" maxLength={80} />
                <Button size="sm" onClick={sign} disabled={signing || title.trim().length < 2}>
                  {signing && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}Sign
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            {mfa === "none" ? <ShieldAlert className="h-4 w-4 text-destructive" /> : <ShieldCheck className="h-4 w-4 text-success" />}
            Vulture Readiness
          </CardTitle>
          <CardDescription>The Vulture and edge nodes require an authenticator app.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm space-y-1">
          {mfa === "aal2" && <p>Authenticator verified for this session.</p>}
          {mfa === "enrolled" && <p>Authenticator set up — you'll enter a code when opening The Vulture.</p>}
          {mfa === "none" && <p>No authenticator app yet. You'll be asked to set one up the first time you open The Vulture.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Wallet className="h-4 w-4 text-primary" />Company Wallet</CardTitle>
        </CardHeader>
        <CardContent>
          {wallet ? (
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><p className="text-xs text-muted-foreground">Central reserve</p><p className="font-semibold">{fmtCR(wallet.central)}</p></div>
              <div><p className="text-xs text-muted-foreground">Allocated</p><p className="font-semibold">{fmtCR(wallet.allocated)}</p></div>
              <div><p className="text-xs text-muted-foreground">Active pay centers</p><p className="font-semibold">{wallet.centers}</p></div>
              <div><p className="text-xs text-muted-foreground">30-day spend</p><p className="font-semibold">{fmtCR(wallet.spend30)}</p></div>
            </div>
          ) : <p className="text-sm text-muted-foreground">Wallet unavailable.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Target className="h-4 w-4 text-primary" />Buyer Requirements</CardTitle>
        </CardHeader>
        <CardContent>
          <fieldset disabled={!canEdit} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <Input value={industryQuery} onChange={(e) => setIndustryQuery(e.target.value)} placeholder="Search industries" className="h-9" />
              <Badge variant="secondary" className="shrink-0">{industries.length} selected</Badge>
            </div>
            <div className="grid max-h-56 grid-cols-1 gap-1.5 overflow-y-auto rounded-md border p-2 sm:grid-cols-2">
              {Array.from(new Set([...catalog, ...industries])).filter((i) => i.toLowerCase().includes(industryQuery.trim().toLowerCase())).map((i) => (
                <label key={i} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={industries.includes(i)} onCheckedChange={(c) => setIndustries((p) => c ? [...p, i] : p.filter((x) => x !== i))} />{i}
                </label>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select value={latency} onValueChange={setLatency}>
                <SelectTrigger><SelectValue placeholder="Delivery speed" /></SelectTrigger>
                <SelectContent>{LATENCY.map((o) => <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={destination} onValueChange={setDestination}>
                <SelectTrigger><SelectValue placeholder="Destination" /></SelectTrigger>
                <SelectContent>{DESTINATIONS.map((o) => <SelectItem key={o.v} value={o.v}>{o.l}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {canEdit && <Button size="sm" onClick={saveReq} disabled={savingReq}>{savingReq && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />}Save</Button>}
          </fieldset>
        </CardContent>
      </Card>
    </div>
  );
}
