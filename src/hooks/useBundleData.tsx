import { useQuery } from '@tanstack/react-query';
import { Bundle } from '@/types/marketplace';
import { supabase } from '@/integrations/supabase/client';
import { bundlePresentation } from '@/lib/bundle-presentation';

export const useBundleData = (bundleId?: string, purchaseId?: string): { bundle: Bundle | null; loading: boolean; error: string | null } => {
  const query = useQuery({
    queryKey: ['bundle', bundleId, purchaseId],
    enabled: Boolean(bundleId || purchaseId),
    queryFn: async (): Promise<Bundle> => {
      console.info('[PHASE_START: Marketplace.BundleLookup]');
      const { data, error } = await supabase.functions.invoke('marketplace-bundle-data', {
        body: { bundle_id: bundleId, purchase_id: purchaseId, metadata_only: true },
      });
      if (error || data?.error) throw error ?? new Error(data.error);
      const row = data.bundle;
      const copy = bundlePresentation(row);
      console.info('[PHASE_END: Marketplace.BundleLookup]');
      return { bundle_id: row.bundle_id, id: row.bundle_id, name: copy.title, description: copy.description,
        tier: row.tier, contacts: row.participant_count ?? 0, features: row.features ?? [], category: row.category,
        keyInsights: row.key_insights ?? [], dataPoints: copy.dataPoints, suggestedFilters: row.suggested_filters ?? [],
        price: row.price, dataJson: row.data_json, version: row.bundle_version };
    },
  });
  return { bundle: query.data ?? null, loading: query.isLoading, error: query.error?.message ?? null };
};
