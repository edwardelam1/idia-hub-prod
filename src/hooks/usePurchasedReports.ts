import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';

export interface PurchasedReport {
  id: string; created_at: string; data_points_count: number | null;
  liability_token_hash: string | null; batch_checksum: string | null;
  on_chain_status: string | null; on_chain_tx_hash: string | null;
  synapse_ledger_entry_id: string | null; metadata: Record<string, unknown>;
}
export function usePurchasedReports() {
  const { user } = useAuth();
  const userId = user?.user_id;
  const query = useQuery({
    queryKey: ['purchased-reports', userId], enabled: Boolean(userId), refetchInterval: 30000,
    queryFn: async (): Promise<PurchasedReport[]> => {
      if (!userId) return [];
      const rows: PurchasedReport[] = [];
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await supabase.from('egress_logs')
          .select('id,created_at,data_points_count,liability_token_hash,batch_checksum,on_chain_status,on_chain_tx_hash,synapse_ledger_entry_id,metadata')
          .eq('user_id', userId).eq('egress_type', 'MARKETPLACE_BUNDLE_ACCESS')
          .order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + 499);
        if (error) throw error;
        rows.push(...(data ?? []).map(row => ({ ...row, metadata: (row.metadata ?? {}) as Record<string, unknown> })));
        if ((data ?? []).length < 500) break;
      }
      return rows;
    },
  });
  useEffect(() => {
    if (!userId) return;
    const channel = supabase.channel(`reports-${crypto.randomUUID()}`).on('postgres_changes', {
      event: 'INSERT', schema: 'public', table: 'egress_logs', filter: `user_id=eq.${userId}`,
    }, () => { void query.refetch(); }).subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [userId]);
  return query;
}