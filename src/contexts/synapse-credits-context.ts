import { createContext } from "react";

// ========================================================================
// IDIA PROTOCOL: TRIPLE-RAIL SOVEREIGN INTERFACES
// ========================================================================
export interface ProtocolState {
  // RAIL 1: FIAT OPERATING CAPITAL (USD)
  hub_operating_cash: number | null;

  // RAIL 2: COMPUTATIONAL GAS (CREDITS)
  synapse_gas_credits: number;

  // RAIL 3: USDC
  usdc_balance: number | null;

  // SILO 3: LIFE YIELD RESERVOIR (FIAT ROYALTIES)
  fbo_royalty_balance: number | null;

  // IDIA TOKEN (DB-backed)
  idia_token_balance: number | null;

  wallet_address: string;
}

export interface BalanceData {
  // Legacy mappings for backward compatibility
  available_credits: number;
  hub_operating_cash: number | null;
  fbo_balance: number | null;
  usdc_balance: number | null;
  idia_token_balance: number | null;
  wallet_address: string;
  currency: string;
  last_updated: string;
}

export interface BurnRateData {
  daily_average: number;
  thirty_day_total: number;
  burn_status: "healthy" | "warning" | "critical";
}

export interface SynapseCreditsContextType {
  balanceData: BalanceData | null;
  burnRate: BurnRateData | null;
  refreshBalance: () => Promise<void>;
  protocolState: ProtocolState | null;
  refreshState: () => Promise<void>;
  isLoading: boolean;
  error: string | null;
}

export const SynapseCreditsContext = createContext<SynapseCreditsContextType | undefined>(undefined);
