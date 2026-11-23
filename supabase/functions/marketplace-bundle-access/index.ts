// Marketplace Bundle Access — Live egress via synapse-controller (no simulation).
// Mirrors Best Friend AI's receipt transmission pattern.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.95.0";
import { priceSelection } from "../_shared/stream-pricing.ts";
import { bundleChargeContract } from "../_shared/bundle-charge.ts";
import { boundedPage, purchaseRecordCount, requireExactInventory } from "../_shared/bundle-inventory.ts";
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { measurementManifest, type MeasurementRef } from '../_shared/bundle-measurements.ts';
import { liabilityHeaders } from "../_shared/liability-token.ts";
import { serviceHandoffHeaders } from '../_shared/service-handoff.ts';

const Input = z.object({ bundle_id: z.string().uuid(), quantity: z.literal(1).default(1),
  streams: z.array(z.string().min(1).max(128)).max(100).nullish(), pay_center_id: z.string().uuid().nullish() });

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? '';
const SUPABASE_PUBLISHABLE_KEY = Deno.env.get("SUPABASE_PUBLISHABLE_KEY") || Deno.env.get("SUPABASE_ANON_KEY") || "";
const SUPABASE_SERVICE_ROLE_KEY = (Deno.env.get("IDIA_SECRET_KEY") ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) ?? '';

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    console.info("[BEGIN: MarketplaceBundleAccess.Request]");

    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      console.info("[BEGIN: MarketplaceBundleAccess.Auth.Stall] Missing bearer.");
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsErr } = await userClient.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims?.sub) {
      console.info("[BEGIN: MarketplaceBundleAccess.Auth.Stall] Claims invalid.");
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const userId = claimsData.claims.sub as string;

    const parsed = Input.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      console.info("[BEGIN: MarketplaceBundleAccess.Validation.Stall] bundle_id missing.");
      return new Response(JSON.stringify({ error: "Invalid bundle purchase request." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const body = parsed.data;
    const { bundle_id, quantity, streams: requestedStreams } = body;

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    console.info(`[BEGIN: MarketplaceBundleAccess.BundleResolve] bundle_id=${bundle_id}`);
    const { data: bundle, error: bundleErr } = await admin
      .from("marketplace_bundles")
      .select("bundle_id, title, category, data_json, is_active, price, window_key, window_start, window_end")
      .eq("bundle_id", bundle_id)
      .maybeSingle();

    if (bundleErr || !bundle) {
      console.info("[BEGIN: MarketplaceBundleAccess.BundleResolve.Stall] not found.");
      return new Response(JSON.stringify({ error: "Bundle not found" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (!bundle.is_active) {
      return new Response(JSON.stringify({ error: "Bundle is inactive" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const dj: any = bundle.data_json ?? {};
    if (Number(dj.record_count ?? 0) < 10 || Object.keys(dj.activity_mix ?? {}).length === 0) {
      return new Response(JSON.stringify({ error: 'This bundle has no purchasable measurement inventory.' }), {
        status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Price this purchase server-side. A partial (à la carte) pick pays exactly
    // its share of the records; the client's number is never trusted.
    console.info("[PHASE_START: MarketplaceBundleAccess.Price]");
    const selection = priceSelection(
      dj?.activity_mix,
      Number((bundle as any).price ?? 0),
      Array.isArray(requestedStreams) ? requestedStreams.map((s: unknown) => String(s)) : null,
    );
    if (Array.isArray(requestedStreams) && requestedStreams.length > 0 && selection.streams.length === 0) {
      console.info("[PHASE_END: MarketplaceBundleAccess.Price] selected streams no longer in bundle");
      return new Response(
        JSON.stringify({ error: "The selected data streams are no longer part of this bundle." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    console.info(
      `[PHASE_END: MarketplaceBundleAccess.Price] price=${selection.price} streams=${selection.streams.length}`,
    );
    const partial = selection.streams.length < Object.keys(dj.activity_mix).length;
    const targetCount = purchaseRecordCount(dj.record_count, selection.recordCount, partial);

    // Resolve the real source records backing this purchase.
    console.info("[PHASE_START: MarketplaceBundleAccess.Lineage]");
    let acaRecordIds: string[] = Array.isArray(dj.aca_record_ids)
      ? dj.aca_record_ids
      : Array.isArray(dj.records)
        ? dj.records.map((r: any) => r?.aca_hash_key ?? r?.id).filter(Boolean)
        : [];
    const measurementRows: MeasurementRef[] = [];
    let measurementSource = '';

    {
      const root = String(bundle.category ?? "").split(".")[0];
      const LINEAGE_SOURCES: Record<string, { table: string; typeColumn: string | null; timeColumn: string }> = {
        health: { table: "staged_health_data", typeColumn: "activity_type", timeColumn: "created_at" },
        lifestyle: { table: "staged_lifestyle_data", typeColumn: "event_type", timeColumn: "created_at" },
        business: { table: "staged_business_data", typeColumn: null, timeColumn: "created_at" },
        vehicle: { table: "staged_ford_data", typeColumn: "metric_type", timeColumn: "recorded_at" },
        ford: { table: "staged_ford_data", typeColumn: "metric_type", timeColumn: "recorded_at" },
      };
      const src = LINEAGE_SOURCES[root];
      if (!src) {
        console.info(`[PHASE_END: MarketplaceBundleAccess.Lineage] unknown source root=${root}`);
        return new Response(JSON.stringify({ error: "Bundle has no auditable lineage." }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      measurementSource = src.table;

      let query = admin.from(src.table).select("id,aca_hash_key").not('aca_hash_key', 'is', null).neq('aca_hash_key', '').order('id');
      const windowStart = (bundle as any).window_start as string | null;
      const windowEnd = (bundle as any).window_end as string | null;
      if (windowStart && !windowStart.startsWith("-infinity")) query = query.gte(src.timeColumn, windowStart);
      if (windowEnd) query = query.lte(src.timeColumn, windowEnd);

      const lineageStreams =
        selection.streams.length > 0 ? selection.streams : Object.keys(dj?.activity_mix ?? {});
      if (src.typeColumn && lineageStreams.length > 0) query = query.in(src.typeColumn, lineageStreams);

      // Embedded IDs restrict source membership; they do not bypass stream or count checks.
      const embeddedIds = acaRecordIds;
      acaRecordIds = [];
      if (embeddedIds.length) query = query.in('aca_hash_key', embeddedIds);

      let offset = 0;
      while (measurementRows.length < targetCount) {
        console.info('[PHASE_START: MarketplaceBundleAccess.LineagePage] offset=' + offset);
        const [start, end] = boundedPage(offset, targetCount);
        const { data: lineageRows, error: lineageErr } = await query.range(start, end);
        if (lineageErr) throw lineageErr;
        measurementRows.push(...(lineageRows ?? []) as MeasurementRef[]);
        console.info('[PHASE_END: MarketplaceBundleAccess.LineagePage]');
        if ((lineageRows ?? []).length < end - start + 1) break;
        offset = end + 1;
      }
      console.info(
        `[PHASE_END: MarketplaceBundleAccess.Lineage] table=${src.table} streams=${lineageStreams.length} records=${measurementRows.length}`,
      );
    }

    try { requireExactInventory(measurementRows.map(row => row.id), targetCount); }
    catch (error) {
      return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Inventory unavailable.' }), {
        status: 409, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    const manifest = measurementManifest({ source: measurementSource, records: measurementRows });
    acaRecordIds = [...new Set(manifest.records.map(row => row.aca_hash_key))];

    if (acaRecordIds.length === 0) {
      console.info("[PHASE_END: MarketplaceBundleAccess.Lineage] empty after resolution");
      return new Response(JSON.stringify({ error: "No source records remain for this selection." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Hand off to synapse-controller — same contract Best Friend AI uses.
    console.info("[BEGIN: MarketplaceBundleAccess.SynapseHandoff]");
    const chargeContract = bundleChargeContract(selection.price);
    const synapseRes = await fetch(`${SUPABASE_URL}/functions/v1/synapse-controller`, {
      method: "POST",
      headers: serviceHandoffHeaders(SUPABASE_SERVICE_ROLE_KEY),
      body: JSON.stringify({
        user_id: userId,
        pay_center_id: body.pay_center_id,
        client_id: "IDIA_HUB_MARKETPLACE",
        intent_type: "MARKETPLACE_BUNDLE_ACCESS",
        ...chargeContract,
        measurement_manifest: manifest,
        sub_module_id: bundle.category ?? "general",
        aca_record_ids: acaRecordIds,
        metadata: {
          bundle_id: bundle.bundle_id,
          bundle_title: bundle.title,
          quantity,
          window_key: (bundle as any).window_key ?? null,
          streams: selection.streams,
          selection_scope: partial ? "partial" : "full",
          advertised_record_count: targetCount,
          quoted_price_cr: selection.price,
        },
      }),
    });

    const synapsePayload = await synapseRes.json().catch(() => ({}));
    if (!synapseRes.ok || synapsePayload?.error) {
      console.info(
        `[BEGIN: MarketplaceBundleAccess.SynapseHandoff.Stall] HTTP ${synapseRes.status}`,
      );
      return new Response(
        JSON.stringify({ error: synapsePayload?.error ?? synapsePayload?.message ?? "Dataset access could not be authorized. No purchase was completed." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }
    console.info(`[END: MarketplaceBundleAccess.SynapseHandoff] ref=${synapsePayload.reference_id}`);

    console.info("[END: MarketplaceBundleAccess.Request] success.");
    return new Response(
      JSON.stringify({
        success: true,
        bundle_id: bundle.bundle_id,
        bundle_title: bundle.title,
        fee_cr: synapsePayload.fee,
        liability_token_hash: synapsePayload.liability_token_hash,
        digiramp_anchor_id: synapsePayload.digiramp_anchor_id,
        reference_id: synapsePayload.reference_id,
        egress_log_id: synapsePayload.egress_log_id,
        synapse_ledger_entry_id: synapsePayload.synapse_ledger_entry_id,
        consumed_records: synapsePayload.consumed_records,
        consumed_record_count: synapsePayload.consumed_record_count,
        streams: selection.streams,
        quoted_price_cr: selection.price,
      }),
      { headers: liabilityHeaders({ ...corsHeaders, "Content-Type": "application/json" }, synapsePayload, synapseRes.headers) },
    );
  } catch (err: any) {
    console.info("[BEGIN: MarketplaceBundleAccess.Request.Stall]");
    console.error("[FATAL: MarketplaceBundleAccess]", err instanceof Error ? `${err.message}\n${err.stack}` : String(err));
    return new Response(JSON.stringify({ error: err?.message ?? "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
