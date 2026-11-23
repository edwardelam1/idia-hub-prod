import { companyCreditMetadata } from "../_shared/company-credit-source.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// War Chest revenue split (100% accounted)
const REVENUE_SPLIT = {
  CORPORATE_REVENUE: 0.6, // 60% → IDIA recognized revenue
  USER_LIQUIDITY_POOL: 0.3, // 30% → distributed as USDC to contributors
  ECOSYSTEM_WAR_CHEST: 0.1, // 10% → escrowed for Phase 2 liquidity
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = (Deno.env.get("IDIA_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"))!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    const { user_id, query_cost_credits, query_type, bundle_id, pay_center_id } = await req.json();
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const { data: identity, error: identityError } = await supabase.auth.getUser(token ?? "");
    if (identityError || identity.user?.id !== user_id) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
    const companyMetadata = companyCreditMetadata(pay_center_id, -Number(query_cost_credits));

    if (!user_id || !query_cost_credits || query_cost_credits <= 0) {
      return new Response(JSON.stringify({ error: "Invalid parameters" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Check balance via get_hub_balance RPC
    const { data: balance, error: balanceError } = await supabase.rpc("get_hub_balance", { uid: user_id });

    if (balanceError) throw balanceError;

    const currentBalance = Number(balance ?? 0);
    if (!pay_center_id && currentBalance < query_cost_credits) {
      return new Response(
        JSON.stringify({
          error: "Insufficient Synapse Credits",
          required: query_cost_credits,
          available: currentBalance,
        }),
        {
          status: 402,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    // Step 1: INSERT deduction row (negative amount, PENDING)
    const { data: consumptionRow, error: consumptionError } = await supabase
      .from("synapse_credit_ledger")
      .insert({
        user_id,
        amount: -query_cost_credits,
        entry_type: "deduction",
        status: "PENDING",
        metadata: {
          ...companyMetadata,
          query_type: query_type || "data_query",
          bundle_id: bundle_id || null,
          cost_credits: query_cost_credits,
        },
      })
      .select()
      .single();

    if (consumptionError) throw consumptionError;

    // Step 2: Simulate Synapse Engine confirmation
    // INSERT SETTLEMENT row (zero amount, SETTLED, reference_id → consumption row)
    const fiatEquivalent = query_cost_credits; // 1 credit = $1 USD
    const corporateRevenue = fiatEquivalent * REVENUE_SPLIT.CORPORATE_REVENUE;
    const userLiquidityPool = fiatEquivalent * REVENUE_SPLIT.USER_LIQUIDITY_POOL;
    const ecosystemWarChest = fiatEquivalent * REVENUE_SPLIT.ECOSYSTEM_WAR_CHEST;

    const { data: settlementRow, error: settlementError } = await supabase
      .from("synapse_credit_ledger")
      .insert({
        user_id,
        amount: 0,
        entry_type: "SETTLEMENT",
        status: "settled",
        reference_id: consumptionRow.id,
        metadata: {
          settled_consumption_id: consumptionRow.id,
          query_type: query_type || "data_query",
          bundle_id: bundle_id || null,
          fiat_equivalent_usd: fiatEquivalent,
          revenue_split: {
            corporate_revenue: corporateRevenue,
            user_liquidity_pool: userLiquidityPool,
            ecosystem_war_chest: ecosystemWarChest,
          },
          fbo_routing: "JPM FBO",
        },
      })
      .select()
      .single();

    if (settlementError) throw settlementError;

    // Get updated balance
    const { data: newBalance } = await supabase.rpc("get_hub_balance", { uid: user_id });

    const responsePayload = {
        success: true,
        consumption_id: consumptionRow.id,
        settlement_id: settlementRow.id,
        credits_consumed: query_cost_credits,
        new_balance: Number(newBalance ?? 0),
        revenue_split: {
          corporate_revenue: corporateRevenue,
          user_liquidity_pool: userLiquidityPool,
          ecosystem_war_chest: ecosystemWarChest,
        },
      };

    console.info("[PHASE_START: ExecuteHubQuery.ActivityHistory] Saving paid API activity.");
    const { error: activityError } = await supabase.from("activity_history").upsert(
      {
        user_id,
        source: "trading_desk",
        action: query_type || "API_QUERY",
        title: query_type || "Paid API query",
        input_payload: { query_type, bundle_id, query_cost_credits },
        result_payload: responsePayload,
        status: "completed",
        synapse_credit_cost: query_cost_credits,
        synapse_ledger_entry_id: consumptionRow.id,
        reference_id: consumptionRow.id,
        idempotency_key: `hub-query-${consumptionRow.id}`,
      },
      { onConflict: "user_id,idempotency_key" },
    );
    if (activityError) {
      console.error(`[PHASE_END: ExecuteHubQuery.ActivityHistory] Failed: ${activityError.message}\n${activityError.stack ?? ""}`);
    } else {
      console.info("[PHASE_END: ExecuteHubQuery.ActivityHistory] Saved.");
    }

    return new Response(
      JSON.stringify(responsePayload),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (err: any) {
    console.error("execute-hub-query error:", `${err?.message ?? String(err)}\n${err?.stack ?? ""}`);
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
