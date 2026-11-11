import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Copy } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { useSynapseCredits } from "@/contexts/SynapseCreditsContext";
import { ProtocolApiReference } from "./ProtocolApiReference";
import { MarketplaceConsumptionGuide } from "./MarketplaceConsumptionGuide";

const api = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/protocol-api/v1/auth/provision-status`;
const examples = {
  curl: `curl "${api}" \\
  -H "x-api-key: $IDIA_API_KEY"`,
  python: `import os, requests

r = requests.get(
    "${api}",
    headers={"x-api-key": os.environ["IDIA_API_KEY"]},
)
print(r.status_code, r.headers.get("X-RateLimit-Remaining"))
print(r.json())`,
  nodejs: `const res = await fetch("${api}", {
  headers: { "x-api-key": process.env.IDIA_API_KEY },
});
console.log(res.status, res.headers.get("x-ratelimit-remaining"));
console.log(await res.json());`,
};

const copyCode = async (code: string) => {
  console.info("[PHASE_START] APIEndpoints.Copy");
  try {
    await navigator.clipboard.writeText(code);
    toast.success("Example copied");
  } catch (error) {
    console.error("[PHASE_ERROR] APIEndpoints.Copy", error instanceof Error ? `${error.message}\n${error.stack}` : error);
    toast.error("Could not copy example");
  } finally {
    console.info("[PHASE_END] APIEndpoints.Copy");
  }
};

export const APIEndpoints = () => {
  const { subscriptionTier } = useAuth();
  const { balanceData } = useSynapseCredits();
  const credits = Number(balanceData?.available_credits ?? 0);
  return (
    <div className="space-y-4 min-w-0">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="outline">Tier: {subscriptionTier ?? "Unverified"}</Badge>
        <Badge variant="outline">{credits.toLocaleString(undefined, { maximumFractionDigits: 2 })} <span className="text-[0.7em] font-normal opacity-80">credits</span></Badge>
      </div>
      <MarketplaceConsumptionGuide />
      <ProtocolApiReference />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">REST Code Examples · 0 credits pre-flight</CardTitle>
          <CardDescription>Provision status returns live service rates and balance without deducting credits. Keep your API key server-side.</CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="curl">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="curl">cURL</TabsTrigger>
              <TabsTrigger value="python">Python</TabsTrigger>
              <TabsTrigger value="nodejs">Node.js</TabsTrigger>
            </TabsList>
            {Object.entries(examples).map(([name, code]) => (
              <TabsContent key={name} value={name} className="min-w-0">
                <div className="flex justify-end mb-1">
                  <Button variant="ghost" size="icon" className="size-7" aria-label={`Copy ${name} example`} title={`Copy ${name} example`} onClick={() => void copyCode(code)}><Copy className="size-3.5" /></Button>
                </div>
                <pre className="bg-muted border border-border p-3 rounded-md overflow-x-auto max-w-full text-[11px] sm:text-xs"><code>{code}</code></pre>
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};
