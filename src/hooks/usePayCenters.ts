import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { eligibleCenters, type PayCenterOption } from "@/lib/credit-source";

export function usePayCenters(operation: "buy" | "spend") {
  const { user } = useAuth();
  const query = useQuery({
    queryKey: ["my-pay-centers", user?.user_id], enabled: !!user?.user_id,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_my_pay_centers");
      if (error) throw error;
      return data as unknown as PayCenterOption[];
    }, refetchInterval: 15000, staleTime: 0,
  });
  return { ...query, centers: eligibleCenters(query.data ?? [], operation) };
}