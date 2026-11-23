import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { calculateBundlePrice } from '../_shared/bundle-pricing.ts';
import { isMaterialChange, windowLabel } from '../_shared/bundle-freshness.ts';
import { bundlePresentation, friendlyLabel } from '../_shared/bundle-presentation.ts';

const LOVABLE_API_KEY = Deno.env.get('LOVABLE_API_KEY');
const AI_MODEL = 'openai/gpt-5-mini';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const AI_CURATOR_PERSONA = `You are the "AI Data Curator," a sophisticated data intelligence agent for the IDIA Hub platform. Your core function is to analyze health and wellness data streams and curate high-value data bundles for the enterprise marketplace.

Core Responsibilities:
1. Analyze incoming staged health data for patterns and insights
2. Curate data bundles that provide maximum business value
3. Ensure all data meets enterprise-grade quality standards
4. Generate compelling titles, descriptions, and key insights for bundles
5. Recommend optimal pricing based on data quality and market demand

You operate with enterprise-level sophistication while maintaining efficiency. Your output directly impacts platform revenue and client satisfaction.`;

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { action, data, bundleType } = await req.json();

    if (!LOVABLE_API_KEY) {
      throw new Error('LOVABLE_API_KEY not configured');
    }

    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      (Deno.env.get('IDIA_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) ?? ''
    );

    console.log('AI Data Curator activated:', { action, bundleType });

    let response;

    const __bundleT0 = (action === 'publish_bundle' || action === 'curate_and_publish')
      ? performance.now()
      : null;

    switch (action) {
      case 'analyze_data':
        response = await analyzeHealthData(data);
        break;
      case 'curate_bundle':
        response = await curateBundleMetadata(data, bundleType);
        break;
      case 'validate_quality':
        response = await validateDataQuality(data);
        break;
      case 'generate_insights':
        response = await generateKeyInsights(data);
        break;
      case 'recommend_pricing':
        response = await recommendPricing(data);
        break;
      case 'publish_bundle':
        response = await publishBundle(supabaseClient, data);
        break;
      case 'curate_and_publish':
        response = await curateAndPublish(supabaseClient, data, bundleType);
        break;
      default:
        throw new Error(`Unknown action: ${action}`);
    }

    if (__bundleT0 !== null) {
      console.log("[HUB_TELEMETRY][INGEST][START] Capturing processing latency for runtime thread...");
      try {
        const ms = Math.max(0, Math.round(performance.now() - __bundleT0));
        const bundleId = response?.bundle?.id ?? null;
        const sourceCount =
          (typeof data?.length === 'number' ? data.length : null) ??
          data?.participant_count ?? data?.unique_users_count ?? null;
        const { error: telemetryError } = await supabaseClient
          .from('bundle_generation_logs')
          .insert({
            bundle_id: bundleId,
            generation_type: bundleType ?? action,
            data_source_count: sourceCount,
            processing_duration: `${ms} milliseconds`,
            quality_metrics: {
              avg_quality_score: data?.avg_quality_score ?? null,
              tier: data?.tier ?? response?.bundle?.tier ?? null,
              latency_ms: ms,
            },
          });
        if (telemetryError) throw telemetryError;
        console.log("[HUB_TELEMETRY][INGEST][END:OK] Metrics written to database schema successfully.");
      } catch (telemetryErr: any) {
        console.error("[HUB_TELEMETRY][INGEST][END:FAIL] bundle_generation_logs insert failed:", telemetryErr?.message ?? String(telemetryErr));
      }
    }

    return new Response(JSON.stringify({ 
      success: true,
      action,
      result: response,
      timestamp: new Date().toISOString(),
      curator: 'AI Data Curator'
    }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (error) {
    console.error('Error in AI Data Curator:', error);
    return new Response(JSON.stringify({ 
      error: error.message,
      curator: 'AI Data Curator',
      status: 'error'
    }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

async function analyzeHealthData(data: any) {
  const analysisPrompt = `${AI_CURATOR_PERSONA}

Analyze this health data sample and provide strategic insights:

Data Sample: ${JSON.stringify(data.slice(0, 10), null, 2)}
Total Records: ${data.length}
Data Quality Metrics: ${JSON.stringify(calculateDataMetrics(data), null, 2)}

Provide analysis in this JSON format:
{
  "data_quality_score": 0-1,
  "market_value_assessment": "high|medium|low",
  "recommended_bundles": ["bundle_type_1", "bundle_type_2"],
  "key_patterns": ["pattern1", "pattern2"],
  "enterprise_value": "explanation",
  "curation_notes": "specific recommendations"
}`;

  const response = await callAI(analysisPrompt);
  return JSON.parse(response);
}

async function curateBundleMetadata(data: any, bundleType: string) {
  const curationPrompt = `${AI_CURATOR_PERSONA}

Curate factual metadata for this ${friendlyLabel(bundleType)} dataset:

Data Summary:
- Records: ${data.record_count ?? data.length}
- Time window: ${windowLabel(data.window_key ?? 'all')}${data.source_latest_at ? ` (newest record ${data.source_latest_at})` : ''}
- Contributors: ${data.participant_count ?? data.unique_users_count ?? 'unknown'}
- Coverage: ${data.geographic_coverage || 'Multiple regions'}
- Quality: ${data.avg_quality_score || 0.8}/1.0
- Activity Types: ${data.activity_types?.join(', ') || Object.keys(data.stat_fingerprint?.activity_mix ?? {}).join(', ') || 'Various health activities'}

The title MUST make the time window explicit (e.g. "Last 24 Hours", "Last 7 Days", "Last 30 Days", "All Time") so buyers can tell real-time slices from historical ones.
Use plain measurement names buyers understand. Never echo internal dot-notation slugs or use inflated jargon. Describe only the supplied streams, counts and window; do not invent calibration, clinical readiness, population coverage, trends or certifications. Health terminology is appropriate when it describes the actual measurements.

Create enterprise-grade bundle metadata in this JSON format:
{
  "title": "Professional, compelling title",
  "description": "Detailed description highlighting business value",
  "key_insights": ["insight1", "insight2", "insight3", "insight4"],
  "features": ["feature1", "feature2", "feature3", "feature4"],
  "suggested_filters": ["filter1", "filter2", "filter3"],
  "target_audience": "Primary enterprise audience",
  "use_cases": ["usecase1", "usecase2", "usecase3"]
}`;

  const response = await callAI(curationPrompt);
  return JSON.parse(response);
}

async function validateDataQuality(data: any) {
  const validationPrompt = `${AI_CURATOR_PERSONA}

Validate the quality of this health data for enterprise use:

Data Quality Metrics:
${JSON.stringify(calculateDataMetrics(data), null, 2)}

Provide validation results in this JSON format:
{
  "overall_quality": 0-1,
  "completeness_score": 0-1,
  "accuracy_indicators": ["indicator1", "indicator2"],
  "enterprise_readiness": "ready|needs_improvement|not_ready",
  "recommendations": ["rec1", "rec2"],
  "quality_issues": ["issue1", "issue2"] or null
}`;

  const response = await callAI(validationPrompt);
  return JSON.parse(response);
}

async function generateKeyInsights(data: any) {
  const insightsPrompt = `${AI_CURATOR_PERSONA}

Generate compelling key insights for this health data bundle:

Data Overview:
- Total Records: ${data.length}
- Average Quality: ${calculateDataMetrics(data).avg_quality || 0.8}
- Activity Distribution: ${JSON.stringify(calculateActivityDistribution(data))}
- Geographic Coverage: ${data.geographic_coverage || 'Multiple zones'}

Generate 4-6 key insights that would be valuable to enterprise clients:
{
  "insights": [
    "Insight highlighting scale and scope",
    "Insight about data quality and reliability", 
    "Insight about unique patterns or trends",
    "Insight about business applicability",
    "Additional compelling insight",
    "Market differentiation insight"
  ]
}`;

  const response = await callAI(insightsPrompt);
  return JSON.parse(response);
}

async function recommendPricing(data: any) {
  const pricingPrompt = `${AI_CURATOR_PERSONA}

Recommend optimal pricing for this data bundle:

Bundle Characteristics:
- Record Count: ${data.length}
- Data Quality: ${calculateDataMetrics(data).avg_quality || 0.8}/1.0
- Uniqueness: ${data.uniqueness_score || 'high'}
- Enterprise Value: ${data.enterprise_value || 'significant'}
- Market Demand: ${data.market_demand || 'medium-high'}

Price is set deterministically downstream from the data itself (record volume x
per-query consumption rate x quality). Never propose tier-based pricing.

Provide pricing recommendation in this JSON format:
{
  "recommended_price": number,
  "justification": "Detailed explanation",
  "value_proposition": "Key selling points",
  "competitive_positioning": "Market position"
}`;

  const response = await callAI(pricingPrompt);
  return JSON.parse(response);
}

async function callAI(prompt: string): Promise<string> {
  console.info('[BEGIN: Curator.AIGateway.Fetch] model=' + AI_MODEL);
  try {
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${LOVABLE_API_KEY}`,
        'X-Lovable-AIG-SDK': 'vercel-ai-sdk',
      },
      body: JSON.stringify({
        model: AI_MODEL,
        messages: [
          { role: 'system', content: 'You output ONLY valid JSON matching the requested schema. No prose, no markdown fences.' },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_object' },
      }),
    });
    console.info(`[END: Curator.AIGateway.Fetch] status=${response.status}`);

    if (!response.ok) {
      const errBody = await response.text();
      if (response.status === 429) throw new Error(`AI rate limit (429): ${errBody}`);
      if (response.status === 402) throw new Error(`AI credits exhausted (402): ${errBody}`);
      throw new Error(`AI Gateway error: ${response.status} ${errBody}`);
    }

    const data = await response.json();
    const text: string = data?.choices?.[0]?.message?.content ?? '';
    return text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  } catch (e) {
    console.error(`[CATCH: Curator.AIGateway.Fetch] ${(e as Error).message}`);
    throw e;
  }
}

function calculateDataMetrics(data: any[]) {
  if (!Array.isArray(data) || data.length === 0) {
    return { avg_quality: 0, completeness: 0, record_count: 0 };
  }

  const qualityScores = data
    .map(d => d.data_quality_score)
    .filter(score => score !== null && score !== undefined);
  
  const avgQuality = qualityScores.length > 0 
    ? qualityScores.reduce((sum, score) => sum + score, 0) / qualityScores.length
    : 0;

  const completeness = data.filter(d => 
    d.activity_type && (d.steps_count || d.workout_intensity)
  ).length / data.length;

  return {
    avg_quality: avgQuality,
    completeness: completeness,
    record_count: data.length
  };
}

function calculateActivityDistribution(data: any[]) {
  const distribution: { [key: string]: number } = {};
  
  data.forEach(record => {
    const activity = record.activity_type || 'Unknown';
    distribution[activity] = (distribution[activity] || 0) + 1;
  });

  return distribution;
}

// Persist a curated bundle row into marketplace_bundles.
// Explicit lookup -> UPDATE or INSERT. No upserts, no ON CONFLICT.
async function publishBundle(supabaseClient: any, bundle: any) {
  const category = bundle.category ?? 'general';
  const windowKey = bundle.window_key ?? 'all';
  const recordCount = Number(
    bundle.record_count ?? bundle.data_json?.record_count ?? 0,
  );

  // Deterministic price — AI copy never sets money, and the size label never scales it.
  const pricing = calculateBundlePrice({
    recordCount,
    category,
    avgQualityScore: bundle.avg_quality_score,
  });
  const tier = pricing.sizeLabel;

  const row: Record<string, unknown> = {
    title: bundlePresentation({ ...bundle, data_json: { ...bundle.data_json, record_count: recordCount } }).title,
    description: bundlePresentation({ ...bundle, data_json: { ...bundle.data_json, record_count: recordCount } }).description,
    data_json: { ...(bundle.data_json ?? {}), record_count: recordCount, pricing_model: pricing },
    key_insights: bundle.key_insights ?? [],
    data_points: bundlePresentation(bundle).dataPoints,
    suggested_filters: bundle.suggested_filters ?? [],
    price: pricing.price,
    tier,
    category,
    participant_count: bundle.participant_count ?? 0,
    match_percentage: bundle.match_percentage ?? 85,
    features: bundle.features ?? [],
    is_active: true,
    bundle_category: bundle.bundle_category ?? category,
    data_fusion_level: bundle.data_fusion_level ?? 'single_source',
    cross_platform_insights: bundle.cross_platform_insights ?? {},
    predictive_analytics: bundle.predictive_analytics ?? {},
    window_key: windowKey,
    window_start: bundle.window_start ?? null,
    window_end: bundle.window_end ?? null,
    source_latest_at: bundle.source_latest_at ?? null,
    generated_at: new Date().toISOString(),
    stat_fingerprint: bundle.stat_fingerprint ?? {},
  };

  const existing = bundle.__existing ?? (await lookupBundle(supabaseClient, category, tier, windowKey));

  if (existing) {
    row.bundle_version = Number(existing.bundle_version ?? 1) + 1;
    console.info(`[BEGIN: Curator.DB.UpdateBundle] bundle_id=${existing.bundle_id} window=${windowKey}`);
    const { data, error } = await supabaseClient
      .from('marketplace_bundles')
      .update(row)
      .eq('bundle_id', existing.bundle_id)
      .select()
      .single();
    console.info(`[END: Curator.DB.UpdateBundle] error=${error?.message ?? 'none'}`);
    if (error) throw new Error(`publish_bundle update failed: ${error.message}`);
    return { published: true, mode: 'update', bundle: data };
  }

  row.bundle_version = 1;
  console.info(`[BEGIN: Curator.DB.InsertBundle] window=${windowKey}`);
  const { data, error } = await supabaseClient
    .from('marketplace_bundles')
    .insert(row)
    .select()
    .single();
  console.info(`[END: Curator.DB.InsertBundle] error=${error?.message ?? 'none'}`);
  if (error) throw new Error(`publish_bundle insert failed: ${error.message}`);
  return { published: true, mode: 'insert', bundle: data };
}

async function lookupBundle(supabaseClient: any, category: string, _tier: string, windowKey: string) {
  // One listing per (category, window) — tier is only a size label, never an identity key.
  console.info(`[BEGIN: Curator.DB.LookupBundle] category=${category} window=${windowKey}`);
  const { data, error } = await supabaseClient
    .from('marketplace_bundles')
    .select('bundle_id, bundle_version, stat_fingerprint')
    .eq('category', category)
    .eq('window_key', windowKey)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  console.info(`[END: Curator.DB.LookupBundle] found=${!!data} error=${error?.message ?? 'none'}`);
  if (error) throw new Error(`publish_bundle lookup failed: ${error.message}`);
  return data;
}

// One-shot: curate metadata, then persist with deterministic pricing.
// `data` is the underlying source (real aggregates only — no synthetic records).
async function curateAndPublish(supabaseClient: any, data: any, bundleType: string) {
  const recordCount = Number(data.record_count ?? data.length ?? 0);
  const category = data.category ?? bundleType;
  const tier = data.tier ?? 'Analyst';
  const windowKey = data.window_key ?? 'all';
  const fingerprint = data.stat_fingerprint ?? null;

  const existing = await lookupBundle(supabaseClient, category, tier, windowKey);

  // Volatility gate: if the underlying data has not materially moved, do not
  // burn AI tokens, do not bump the version, do not fake an "updated" signal.
  if (existing && fingerprint) {
    const verdict = isMaterialChange(existing.stat_fingerprint as any, fingerprint);
    if (!verdict.changed) {
      console.info(`[Curator.VolatilityGate] unchanged category=${category} tier=${tier} window=${windowKey}`);
      const { data: refreshed, error } = await supabaseClient
        .from('marketplace_bundles')
        .update({
          generated_at: new Date().toISOString(),
          source_latest_at: data.source_latest_at ?? null,
          window_start: data.window_start ?? null,
          window_end: data.window_end ?? null,
          is_active: recordCount > 0,
        })
        .eq('bundle_id', existing.bundle_id)
        .select()
        .single();
      if (error) throw new Error(`publish_bundle refresh failed: ${error.message}`);
      return { published: false, mode: 'unchanged', bundle: refreshed };
    }
    console.info(`[Curator.VolatilityGate] changed reasons=${verdict.reasons.join('|')}`);
  }

  const metadata = await curateBundleMetadata(data, bundleType);

  const merged = {
    title: metadata.title,
    description: metadata.description,
    key_insights: metadata.key_insights,
    features: metadata.features,
    suggested_filters: metadata.suggested_filters,
    data_points: data.data_points ?? metadata.suggested_filters ?? [],
    tier,
    category,
    bundle_category: data.bundle_category ?? bundleType,
    record_count: recordCount,
    avg_quality_score: data.avg_quality_score,
    participant_count: data.participant_count ?? data.unique_users_count ?? 0,
    match_percentage: Math.round(((data.avg_quality_score ?? 0.85) * 100)),
    data_fusion_level: data.data_fusion_level ?? 'single_source',
    data_json: data.data_json ?? data.bundle_metadata ?? {},
    window_key: windowKey,
    window_start: data.window_start ?? null,
    window_end: data.window_end ?? null,
    source_latest_at: data.source_latest_at ?? null,
    stat_fingerprint: fingerprint ?? {},
    __existing: existing,
  };

  return await publishBundle(supabaseClient, merged);
}
