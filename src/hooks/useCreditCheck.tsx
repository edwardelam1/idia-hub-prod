import { usePayCenters } from "@/hooks/usePayCenters";
import { useState, useCallback } from 'react';
import { useSynapseCredits } from '@/contexts/SynapseCreditsContext';

export const useCreditCheck = () => {
  const payCenters = usePayCenters("spend");
  const { balanceData } = useSynapseCredits();
  const [showTopUp, setShowTopUp] = useState(false);
  const [shortfall, setShortfall] = useState(0);

  const checkCredits = useCallback((cost: number): boolean => {
    const available = balanceData?.available_credits ?? 0;
    if (!payCenters.centers.length && cost > available) {
      setShortfall(cost - available);
      setShowTopUp(true);
      return false;
    }
    return true;
  }, [balanceData, payCenters.centers.length]);

  const dismissTopUp = useCallback(() => {
    setShowTopUp(false);
    setShortfall(0);
  }, []);

  return { checkCredits, showTopUp, shortfall, dismissTopUp };
};
