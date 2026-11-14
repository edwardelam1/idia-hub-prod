import { usePayCenters } from "@/hooks/usePayCenters";
import { WalletSourceSelector } from "./WalletSourceSelector";
import { SynapseCreditIcon } from "@/components/brand/TokenIcons";
import { useState, useEffect, useRef } from "react";
import { Link } from "react-router-dom";

import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Download, TrendingUp, AlertTriangle, FileText, CheckCircle2, History, Gauge, Layers, ChevronRight, ExternalLink } from "lucide-react";
import { useBillingData } from "@/hooks/useBillingData";
import { useSynapseCredits } from "@/contexts/SynapseCreditsContext";
import { Skeleton } from "@/components/ui/skeleton";
import AvailablePlansDialog from "./AvailablePlansDialog";
import { formatCredits } from "@/lib/utils";

import { toast } from "sonner";

const BillingCredits = () => {
  const {
    currentUsage,
    subscriptionPlan,
    subscription,
    subscriptionStatus,
    cycleEnd,
    tier,
    daysRemaining,
    dailyBurn,
    projectedBurn,
    projectionDays,
    invoices,
    isLoading,
    downloadInvoice,
  } = useBillingData();
  const { balanceData } = useSynapseCredits();
  const queryClient = useQueryClient();

  const [showPlans, setShowPlans] = useState(false);
  const payCenters = usePayCenters("buy");
  const [walletSource, setWalletSource] = useState("personal");

  const balance = walletSource === "personal" ? Number(balanceData?.available_credits ?? 0) : Number(payCenters.centers.find((p) => p.id === walletSource)?.balance ?? 0);
  const usagePercentage = currentUsage.limit > 0 ? Math.min(100, (currentUsage.used / currentUsage.limit) * 100) : 0;
  const projectedUsage = projectedBurn;
  const currentTier = tier;

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    );
  }

  const Credits = ({ value, big }: { value: number; big?: boolean }) => (
    <span className="inline-flex flex-wrap items-center gap-1 font-mono font-bold tabular-nums">
      <SynapseCreditIcon className={big ? "h-6 w-6 shrink-0" : "h-4 w-4 shrink-0"} />
      <span className="min-w-0 break-all">{Number(value).toLocaleString(undefined,{maximumFractionDigits:2})}</span>
      <span className="text-[0.55em] font-normal text-muted-foreground">credits</span>
    </span>
  );
  const statusVariant = (status: string) =>
    ["paid", "settled", "completed", "confirmed"].includes(status)
      ? "default"
      : status === "failed"
        ? "destructive"
        : "secondary";

  return (
    <Tabs defaultValue="overview" className="flex flex-col h-full bg-background/50">
      <div className="sticky top-0 z-10 bg-background/85 backdrop-blur-md border-b px-3 pt-4 pb-3 sm:px-6 sm:pt-6 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Subscription</h1>
            <p className="text-xs sm:text-sm text-muted-foreground">Credits, invoices and your plan</p>
          </div>
          <Badge variant="outline" className="shrink-0 border-primary/30 bg-primary/5 text-primary text-[10px]">
            <span className="mr-1.5 h-1.5 w-1.5 rounded-full bg-primary" /> Active
          </Badge>
        </div>
        <WalletSourceSelector centers={payCenters.centers} value={walletSource} onChange={setWalletSource} />
        <TabsList className="grid h-auto w-full grid-cols-3 bg-muted/50 p-1 sm:w-auto sm:inline-grid">
          <TabsTrigger value="overview" className="gap-1.5 px-2 text-xs sm:text-sm"><Gauge className="h-3.5 w-3.5" />Overview</TabsTrigger>
          <TabsTrigger value="invoices" className="gap-1.5 px-2 text-xs sm:text-sm"><FileText className="h-3.5 w-3.5" />Invoices</TabsTrigger>
          <TabsTrigger value="subscription" className="gap-1.5 px-2 text-xs sm:text-sm"><Layers className="h-3.5 w-3.5" />Plan</TabsTrigger>
        </TabsList>
      </div>

      <div className="flex-1 overflow-auto px-3 py-4 sm:px-6 sm:py-6">
        <TabsContent value="overview" className="space-y-3 mt-0">
          <Card className="border-primary/20 bg-gradient-to-br from-card to-primary/5">
            <CardContent className="p-4 sm:p-6">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Available credits</p>
              <div className="mt-1 text-2xl sm:text-4xl"><Credits value={balance} big /></div>
              <Progress value={usagePercentage} className="mt-3 h-1.5" />
              <p className="mt-2 text-xs text-muted-foreground">
                {currentUsage.limit > 0
                  ? `${formatCredits(currentUsage.used)} of ${formatCredits(currentUsage.limit)} credits used this cycle`
                  : `${formatCredits(currentUsage.used)} credits used in the last 30 days`}
              </p>
              <Button asChild size="sm" className="mt-3 w-full sm:w-auto"><Link to={walletSource === "personal" ? "/top-up" : `/top-up?pay_center=${walletSource}`}>Top up credits</Link></Button>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardContent className="p-3 sm:p-4">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Plan</p>
                <p className="mt-1 break-words text-lg font-bold leading-tight text-primary">{subscriptionPlan.name}</p>
                <p className="truncate font-mono text-xs text-muted-foreground">{subscriptionPlan.cost}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-3 sm:p-4">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Renewal</p>
                {subscriptionStatus === "active" && cycleEnd ? (
                  <>
                    <p className="mt-1 text-lg font-bold">{daysRemaining} days</p>
                    <p className="text-xs text-muted-foreground">{cycleEnd.toLocaleDateString()}</p>
                  </>
                ) : subscriptionStatus === "expired" ? (
                  <>
                    <p className="mt-1 text-lg font-bold text-destructive">Expired</p>
                    <button className="text-xs text-primary underline" onClick={() => setShowPlans(true)}>Renew</button>
                  </>
                ) : (
                  <>
                    <p className="mt-1 text-lg font-bold">No cycle</p>
                    <p className="text-xs text-muted-foreground">Pay as you go</p>
                  </>
                )}
              </CardContent>
            </Card>
            <Card className="sm:col-span-2 lg:col-span-1">
              <CardContent className="p-3 sm:p-4">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Projected use · next {projectionDays} days</p>
                <div className="mt-1 text-xl"><Credits value={projectedUsage} /></div>
                <p className="text-xs text-muted-foreground">{formatCredits(dailyBurn)} credits per day</p>
                <p className={`mt-1 flex items-center text-xs ${projectedUsage > balance ? "text-destructive" : "text-primary"}`}>
                  {projectedUsage > balance
                    ? <><AlertTriangle className="mr-1 h-3 w-3" />More than your balance — top up</>
                    : <><TrendingUp className="mr-1 h-3 w-3" />Covered by your balance</>}
                </p>
              </CardContent>
            </Card>
          </div>

          <Link to="/earnings" className="flex items-center gap-3 rounded-xl border border-dashed bg-muted/20 p-3 hover:bg-muted/40">
            <History className="h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">Activity ledger</p>
              <p className="truncate text-xs text-muted-foreground">Now on Earnings &amp; Settlement</p>
            </div>
            <ChevronRight className="h-4 w-4 text-muted-foreground" />
          </Link>
        </TabsContent>

        <TabsContent value="invoices" className="space-y-2 mt-0">
          {invoices.length === 0 ? (
            <div className="rounded-xl border border-dashed bg-muted/10 py-12 text-center text-sm text-muted-foreground">
              <FileText className="mx-auto mb-2 h-8 w-8 opacity-30" />
              No invoices yet.
            </div>
          ) : (
            invoices.map((invoice) => (
              <div key={invoice.id} className="rounded-xl border bg-card p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {invoice.kind === "purchase" ? "Credit purchase" : invoice.kind === "usage" ? "Usage statement" : "Invoice"}
                    </p>
                    <p className="truncate font-mono text-[11px] text-muted-foreground">#{invoice.invoice_number}</p>
                  </div>
                  <Badge className="h-5 shrink-0 text-[10px] capitalize" variant={statusVariant(invoice.status)}>{invoice.status}</Badge>
                </div>
                <div className="mt-2 flex items-end justify-between gap-2">
                  <div className="min-w-0 text-[11px] text-muted-foreground">
                    <p>{new Date(invoice.created_at).toLocaleDateString()} · {invoice.period}</p>
                    <p>
                      {invoice.line_count ? `${invoice.line_count} charges` : ""}
                      {invoice.tx_hash && (
                        <a className="ml-1 inline-flex items-center gap-0.5 text-primary underline" href={`https://basescan.org/tx/${invoice.tx_hash}`} target="_blank" rel="noreferrer">
                          BaseScan <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="text-sm">
                      {invoice.unit === "USDC"
                        ? <span className="font-mono font-bold">${invoice.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
                        : <Credits value={invoice.amount} />}
                    </span>
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Download statement" onClick={() => downloadInvoice(invoice.id)}>
                      <Download className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            ))
          )}
        </TabsContent>

        <TabsContent value="subscription" className="space-y-3 mt-0">
          {subscriptionStatus === "none" && tier === "base" ? (
            <Card>
              <CardContent className="p-6 text-center">
                <Layers className="mx-auto mb-3 h-8 w-8 text-primary opacity-60" />
                <p className="mb-4 text-sm text-muted-foreground">You don't have a plan yet.</p>
                <Button onClick={() => setShowPlans(true)} className="w-full sm:w-auto">View plans</Button>
              </CardContent>
            </Card>
          ) : (
            <>
              <Card className="border-primary/20 bg-gradient-to-br from-card to-primary/5">
                <CardContent className="p-4 sm:p-6">
                  <div className="flex items-center justify-between gap-2">
                    <p className="min-w-0 break-words text-lg sm:text-xl font-bold uppercase tracking-tight">{subscriptionPlan.name}</p>
                    <Badge variant={subscriptionStatus === "expired" ? "destructive" : "secondary"} className="text-[10px]">
                      {subscriptionStatus === "active" ? "Active" : subscriptionStatus === "expired" ? "Expired" : "Account tier"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{subscriptionPlan.description}</p>
                  <div className="mt-3 flex items-end justify-between gap-2 border-t pt-3">
                    <div>
                      <p className="text-[11px] uppercase text-muted-foreground">Annual price</p>
                      <p className="font-mono text-xl sm:text-2xl font-bold">{subscriptionPlan.cost}</p>
                    </div>
                    {subscription?.expires_at && (
                      <div className="text-right text-[11px] text-muted-foreground">
                        {subscriptionStatus === "expired" ? "Expired" : "Renews"}
                        <p className="font-mono text-xs text-foreground">{new Date(subscription.expires_at).toLocaleDateString()}</p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <h4 className="mb-2 flex items-center text-xs font-bold uppercase tracking-wider text-primary">
                    <CheckCircle2 className="mr-2 h-4 w-4" /> Included
                  </h4>
                  <ul className="divide-y">
                    {subscriptionPlan.features.map((f: string, i: number) => (
                      <li key={i} className="flex items-center gap-2 py-2 text-sm">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-primary" />{f}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <h4 className="mb-2 flex items-center text-xs font-bold uppercase tracking-wider text-primary">
                    <TrendingUp className="mr-2 h-4 w-4" /> Limits
                  </h4>
                  <div className="divide-y">
                    {Object.entries(subscriptionPlan.limits).map(([key, value]: [string, any]) => (
                      <div key={key} className="flex items-center justify-between gap-2 py-2">
                        <span className="min-w-0 text-xs capitalize text-muted-foreground">{key.replace(/([A-Z])/g, " $1").toLowerCase()}</span>
                        <span className="shrink-0 text-right font-mono text-sm font-bold">{typeof value === "number" ? value.toLocaleString() : value}</span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Button onClick={() => setShowPlans(true)} className="w-full sm:w-auto">Change plan</Button>
            </>
          )}
          <AvailablePlansDialog open={showPlans} onOpenChange={setShowPlans} currentTier={currentTier} payCenterId={walletSource === "personal" ? undefined : walletSource} />
        </TabsContent>
      </div>
    </Tabs>
  );
};

export default BillingCredits;
