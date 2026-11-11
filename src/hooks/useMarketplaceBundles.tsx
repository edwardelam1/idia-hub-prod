import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { bundlePresentation } from '@/lib/bundle-presentation';

interface MarketplaceBundle {
  bundle_id: string;
  title: string;
  description: string;
  data_json: any;
  key_insights: string[];
  data_points: string[];
  suggested_filters: string[];
  price: number;
  tier: string;
  category: string;
  contacts_count: number;
  match_percentage: number;
  features: string[];
  bundle_version: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  window_key: string;
  window_start: string | null;
  window_end: string | null;
  source_latest_at: string | null;
  generated_at: string | null;
  stat_fingerprint: any;
}

export const useMarketplaceBundles = () => {
  const queryClient = useQueryClient();

  useEffect(() => {
    const channel = supabase
      .channel(`marketplace-bundles-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'marketplace_bundles' }, () => {
        queryClient.invalidateQueries({ queryKey: ['marketplace-bundles'] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const { data: bundles, isLoading, error, refetch } = useQuery({
    queryKey: ['marketplace-bundles'],
    queryFn: async () => {
      console.info('[PHASE_START: Marketplace.Catalog]');
      const { data, error } = await supabase
        .from('marketplace_bundles')
        .select('*')
        .eq('is_active', true)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Failed to load marketplace bundles', error);
        throw error;
      }

      // Read-only: browsing the Marketplace must never mutate the catalog.
      const { data: inventory, error: inventoryError } = await supabase.rpc('get_staging_aggregates_windowed');
      if (inventoryError) throw inventoryError;
      const live = new Set((inventory ?? []).filter((group: any) => Number(group.total_records) >= 10).map((group: any) => `${group.category}|${group.window_key}`));
      const valid = (data ?? []).filter((row: any) => row.bundle_id && Number(row.data_json?.record_count) >= 10 && Number.isFinite(row.price) && row.price > 0 && live.has(`${row.category}|${row.window_key}`));
      console.info('[PHASE_END: Marketplace.Catalog] listings=' + valid.length);
      return valid.map((row: any) => ({
        ...row,
        title: bundlePresentation(row).title,
        description: bundlePresentation(row).description,
        data_points: bundlePresentation(row).dataPoints,
        contacts_count: row.participant_count ?? 0,
      })) as MarketplaceBundle[];
    },
    refetchInterval: 30 * 1000,
  });

  return {
    bundles: bundles || [],
    isLoading,
    error,
    refetch
  };
};
