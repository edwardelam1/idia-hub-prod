import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useTradingOverview() {
  const { user } = useAuth();
  const userId = user?.user_id;
  const queryClient = useQueryClient();
  const inventory = useQuery({
    queryKey: ["trading-inventory", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      console.info("[PHASE_START: Trading.Inventory]");
      try {
        const [sources, details, bundles, feeds] = await Promise.all([
          supabase.rpc("get_staging_aggregates"),
          supabase.rpc("staged_marketplace_aggregates"),
          supabase.from("marketplace_bundles").select("category,source_latest_at,generated_at").eq("is_active", true),
          supabase.from("feature_feeds").select("topic").eq("status", "active"),
        ]);
        for (const result of [sources, details, bundles, feeds]) if (result.error) throw result.error;
        return {
          sources: sources.data ?? [],
          details: details.data as { health?: { totals?: { steps?: number; active_energy_kcal?: number; avg_heart_rate?: number | null }; range?: { max_processed_at?: string | null } } } | null,
          bundles: bundles.data ?? [], feeds: feeds.data ?? [],
        };
      } catch (error) {
        console.error("[Trading.Inventory.ERROR]", error, error instanceof Error ? error.stack : "");
        throw error;
      } finally { console.info("[PHASE_END: Trading.Inventory]"); }
    },
    refetchInterval: 30_000,
  });
  const account = useQuery({
    queryKey: ["trading-account-overview", userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      if (!userId) throw new Error("Sign in to view account activity.");
      console.info("[PHASE_START: Trading.Account]");
      try {
        const since = new Date(Date.now() - 86400_000).toISOString();
        const [keys, calls, successes, latency, receipts, minted, pending] = await Promise.all([
          supabase.from("api_keys").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("status", "active"),
          supabase.from("api_metrics").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("timestamp", since),
          supabase.from("api_metrics").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("timestamp", since).gte("status_code", 200).lt("status_code", 400),
          supabase.from("api_metrics").select("latency_ms,timestamp").eq("user_id", userId).gte("timestamp", since).order("timestamp", { ascending: false }).limit(1000),
          supabase.from("egress_logs").select("id", { count: "exact", head: true }).eq("user_id", userId),
          supabase.from("egress_logs").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("nft_minted", true),
          supabase.from("egress_logs").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("on_chain_status", "pending"),
        ]);
        for (const result of [keys, calls, successes, latency, receipts, minted, pending]) if (result.error) throw result.error;
        const measured = (latency.data ?? []).filter((row) => row.latency_ms !== null);
        return {
          keys: keys.count ?? 0, calls: calls.count ?? 0,
          success: calls.count ? ((successes.count ?? 0) / calls.count * 100) : null,
          latency: measured.length ? Math.round(measured.reduce((sum, row) => sum + row.latency_ms, 0) / measured.length) : null,
          sampled: (calls.count ?? 0) > 1000,
          receipts: receipts.count ?? 0, minted: minted.count ?? 0, pending: pending.count ?? 0,
          lastCall: latency.data?.[0]?.timestamp,
        };
      } catch (error) {
        console.error("[Trading.Account.ERROR]", error, error instanceof Error ? error.stack : "");
        throw error;
      } finally { console.info("[PHASE_END: Trading.Account]"); }
    },
    refetchInterval: 30_000,
  });

  useEffect(() => {
    if (!userId) return;
    const channel = supabase.channel(`trading-overview-${Math.random().toString(36).slice(2)}`);
    for (const table of ["marketplace_bundles", "feature_feeds"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, () => {
        queryClient.invalidateQueries({ queryKey: ["trading-inventory", userId] });
      });
    }
    for (const table of ["api_metrics", "api_keys", "egress_logs"]) {
      channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `user_id=eq.${userId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ["trading-account-overview", userId] });
      });
    }
    channel.subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [userId, queryClient]);

  return { inventory, account };
}