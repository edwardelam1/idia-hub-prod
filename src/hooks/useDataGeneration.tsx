import { useState, useEffect } from 'react';
import { Bundle, DataRecord } from '@/types/marketplace';
import { supabase } from '@/integrations/supabase/client';

interface UseDataGenerationReturn {
  dataRecords: DataRecord[];
  tableHeaders: string[];
  headerToKeyMapping: { [key: string]: string };
  loading: boolean;
  error: string | null;
}

export const useDataGeneration = (bundle: Bundle | null, bundleId?: string, purchaseId?: string, receiptId?: string): UseDataGenerationReturn => {
  const [dataRecords, setDataRecords] = useState<DataRecord[]>([]);
  const [tableHeaders, setTableHeaders] = useState<string[]>([]);
  const [headerToKeyMapping, setHeaderToKeyMapping] = useState<{ [key: string]: string }>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!bundle) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);
    const load = async () => {
      console.info('[PHASE_START: Marketplace.PurchasedRecords]');
      try {
        const records: DataRecord[] = [];
        let offset = 0;
        let hasMore = true;
        while (hasMore) {
          const { data, error } = await supabase.functions.invoke('marketplace-bundle-data', {
            body: { bundle_id: bundle.bundle_id, purchase_id: purchaseId, receipt_id: receiptId, offset },
          });
          if (error || data?.error) throw error ?? new Error(data.error);
          records.push(...data.records);
          offset = data.next_offset;
          hasMore = data.has_more;
          if (cancelled) return;
        }
        const keys = Array.from(new Set(records.flatMap(record => Object.keys(record))));
        const mapping = Object.fromEntries(keys.map(key => [key.replaceAll('_', ' '), key]));
        setDataRecords(records);
        setTableHeaders(Object.keys(mapping));
        setHeaderToKeyMapping(mapping);
      } catch (err) {
        console.error('[PHASE_ERROR: Marketplace.PurchasedRecords]', err, err instanceof Error ? err.stack : '');
        if (!cancelled) { setError(err instanceof Error ? err.message : 'Unable to read purchased records.'); setDataRecords([]); }
      } finally {
        console.info('[PHASE_END: Marketplace.PurchasedRecords]');
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [bundle, bundleId, purchaseId, receiptId]);

  return { dataRecords, tableHeaders, headerToKeyMapping, loading, error };
};
