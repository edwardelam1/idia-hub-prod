import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { publicRecord, receiptMatches, SAFE_SOURCE_COLUMNS } from '../_shared/bundle-records.ts';
import { subjectLabel } from '../_shared/bundle-subjects.ts';

const Input = z.object({
  bundle_id: z.string().uuid().optional(), purchase_id: z.string().uuid().optional(),
  receipt_id: z.string().uuid().optional(), metadata_only: z.boolean().default(false),
  offset: z.number().int().min(0).max(1000000).default(0),
}).refine(value => value.bundle_id || value.purchase_id, 'A bundle or purchase ID is required.');

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
  console.info('[PHASE_START: Marketplace.BundleRead]');
  try {
    const url = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const key = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') || Deno.env.get('SUPABASE_ANON_KEY');
    if (!url || !key || !serviceKey) throw new Error('Bundle service configuration unavailable.');
    const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
    if (!token) return respond({ error: 'Unauthorized' }, 401);
    console.info('[PHASE_START: Marketplace.BundleRead.Auth]');
    const client = createClient(url, key);
    const { data: auth, error: authError } = await client.auth.getUser(token);
    console.info('[PHASE_END: Marketplace.BundleRead.Auth]');
    if (authError || !auth.user) return respond({ error: 'Unauthorized' }, 401);
    const parsed = Input.safeParse(await req.json());
    if (!parsed.success) return respond({ error: parsed.error.flatten() }, 400);
    const input = parsed.data;
    const admin = createClient(url, serviceKey);
    console.info('[PHASE_START: Marketplace.BundleRead.Receipt]');
    let receiptQuery = admin.from('egress_logs').select('id,user_id,egress_type,metadata,aca_record_references')
      .eq('user_id', auth.user.id).eq('egress_type', 'MARKETPLACE_BUNDLE_ACCESS');
    if (input.receipt_id || input.purchase_id) receiptQuery = receiptQuery.eq('id', input.receipt_id ?? input.purchase_id);
    else if (input.bundle_id) receiptQuery = receiptQuery.contains('metadata', { bundle_id: input.bundle_id });
    const { data: receipt, error: receiptError } = await receiptQuery.order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (receiptError) throw receiptError;
    const bundleId = input.bundle_id ?? receipt?.metadata?.bundle_id;
    console.info('[PHASE_END: Marketplace.BundleRead.Receipt]');
    if (!bundleId) return respond({ error: 'A matching purchased bundle is required.' }, 403);
    console.info('[PHASE_START: Marketplace.BundleRead.Catalog]');
    const { data: bundle, error: bundleError } = await admin.from('marketplace_bundles').select('*').eq('bundle_id', bundleId).maybeSingle();
    if (bundleError) throw bundleError;
    const authorized = receipt && receiptMatches(receipt, auth.user.id, bundleId);
    console.info('[PHASE_END: Marketplace.BundleRead.Catalog]');
    if (!bundle || (!bundle.is_active && !authorized)) return respond({ error: 'This bundle is not available for purchase.' }, 404);
    // Never expose embedded raw records or identifiers in public metadata.
    const safeBundle = { ...bundle, data_json: { record_count: bundle.data_json?.record_count, activity_mix: bundle.data_json?.activity_mix } };
    if (input.metadata_only) return respond({ bundle: safeBundle });
    if (!authorized) return respond({ error: 'Purchase this dataset before viewing its records.' }, 403);
    const hashes: string[] = receipt.aca_record_references ?? [];
    const page = hashes.slice(input.offset, input.offset + 200);
    const root = String(bundle.category).split('.')[0];
    const source = root === 'health' ? 'staged_health_data' : root === 'lifestyle' ? 'staged_lifestyle_data'
      : root === 'ford' || root === 'vehicle' ? 'staged_ford_data' : null;
    if (!source) return respond({ error: 'This source does not yet provide a safe measurement-only viewer.' }, 422);
    console.info('[PHASE_START: Marketplace.BundleRead.Measurements]');
    // ACA hash is used only internally to preserve receipt order and resolve canonical ownership.
    const columns = ['aca_hash_key', ...SAFE_SOURCE_COLUMNS[source]];
    const { data: rows, error: recordsError } = page.length ? await admin.from(source).select(columns.join(',')).in('aca_hash_key', page).order('id') : { data: [], error: null };
    if (recordsError) throw recordsError;
    const { data: owners, error: ownerError } = page.length ? await admin.from('user_aca_records')
      .select('aca_hash_key,platform_guid').in('aca_hash_key', page) : { data: [], error: null };
    if (ownerError) throw ownerError;
    const ownerByHash = new Map<string, string | null>();
    for (const owner of owners ?? []) {
      const previous = ownerByHash.get(owner.aca_hash_key);
      ownerByHash.set(owner.aca_hash_key, previous !== undefined && previous !== owner.platform_guid ? null : owner.platform_guid);
    }
    const rowsByHash = new Map((rows ?? []).map((row: any) => [row.aca_hash_key, row]));
    const records = (await Promise.all(page.map(async (hash, index) => {
      const row = rowsByHash.get(hash);
      if (!row) return null;
      return { ...publicRecord(row as Record<string, unknown>, input.offset + index),
        subject_id: await subjectLabel(receipt.id, ownerByHash.get(hash), serviceKey) };
    }))).filter(record => record !== null);
    console.info('[PHASE_END: Marketplace.BundleRead.Measurements] count=' + records.length);
    return respond({ bundle: safeBundle, records, has_more: input.offset + page.length < hashes.length, next_offset: input.offset + page.length });
  } catch (error) {
    console.error('[PHASE_ERROR: Marketplace.BundleRead]', error, error instanceof Error ? error.stack : '');
    return respond({ error: 'Unable to retrieve the purchased dataset.' }, 500);
  } finally {
    console.info('[PHASE_END: Marketplace.BundleRead]');
  }
});