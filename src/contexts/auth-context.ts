import { createContext } from "react";

// --- TYPES & BORDERS ---
export type AccountType = "individual" | "business";
export type SubscriptionTier = "none" | "base" | "analyst" | "professional" | "enterprise";

export interface AuthUser {
  user_id: string;
  role: string;
  account_status: string;
  account_type: AccountType;
  email?: string;
}

export interface PiiData {
  displayName: string | null;
  fullName: string | null;
  email: string | null;
  avatarUrl: string | null;
  platformGuid: string | null;
  source: "secure_enclave" | "auth_metadata_stub" | "mock";
}

export interface ProfileData {
  avatar_url: string | null;
  account_type: string | null;
  terms_accepted?: boolean | null;
  terms_accepted_at?: string | null;
  terms_version?: string | null;
}

export interface AuthContextType {
  user: AuthUser | null;
  profile: ProfileData | null;
  piiData: PiiData | null;
  isAuthenticated: boolean;
  isBusinessAccount: boolean;
  isAdminRole: boolean;
  canManageBusiness: boolean;
  isLoading: boolean;
  subscriptionTier: SubscriptionTier;
  activePerspective: AccountType;
  switchPerspective: (type: AccountType) => void;
  termsAccepted: boolean;
  termsAcceptedAt: string | null;
  termsVersion: string | null;
  refreshProfile: () => Promise<void>;
  login: (emailOrRole: string, password?: string) => Promise<void>;
  logout: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);
