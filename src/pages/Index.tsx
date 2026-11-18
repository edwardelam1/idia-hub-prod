import { useState, useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import SplashScreen from "@/components/SplashScreen";
import LoginScreen from "@/components/LoginScreen";
import AppLayout from "@/components/layout/AppLayout";
import SuperAdminDashboard from "@/components/dashboards/SuperAdminDashboard";
import OrganizationAdminDashboard from "@/components/dashboards/OrganizationAdminDashboard";
import TeamLeadDashboard from "@/components/dashboards/TeamLeadDashboard";
import TeamMemberDashboard from "@/components/dashboards/TeamMemberDashboard";
import IndividualDashboard from "@/components/dashboards/IndividualDashboard";
import NFTRadioBanner from "@/components/liquidity/NFTRadioBanner";
import DataMarketplace from "@/components/marketplace/DataMarketplace";
import OrganizationManagement from "@/components/management/OrganizationManagement";
import AIManagement from "@/components/ai/AIManagement";
import DataViewer from "@/components/data/DataViewer";
import MyReports from "@/components/reports/MyReports";
import SecurityPage from "./SecurityPage";
import { SystemHealthDashboard } from "@/components/system/SystemHealthDashboard";
import PayAppBlueprint from "@/components/trading/PayAppBlueprint";
import LiquidityPools from "@/components/liquidity/LiquidityPools";
import BillingCredits from "@/components/billing/BillingCredits";
import ComplianceDashboard from "@/components/compliance/ComplianceDashboard";
import TeamManagement from "@/components/teams/TeamManagement";
import ProvenanceAuditLog from "@/components/trading/ProvenanceAuditLog";
import SynapseTopUp from "@/components/billing/SynapseTopUp";
import EcosystemOnboarding from "@/components/onboarding/EcosystemOnboarding";
import EarningsSettlement from "@/components/billing/EarningsSettlement";
import UpdateBankingDetails from "@/components/billing/UpdateBankingDetails";
import UniversalPurchaseScreen from "@/components/billing/UniversalPurchaseScreen";
import SettingsPage from "./SettingsPage";
import BestFriendPage from "./BestFriendPage";
import SavedActivityPage from "./SavedActivityPage";
import HowToPage from "./HowToPage";
import { useAuth } from "@/contexts/AuthContext";
import TermsAcceptanceModal from "@/components/legal/TermsAcceptanceModal";
import BuyerDiagnosticLevel0 from "@/components/onboarding/BuyerDiagnosticLevel0";
import BuyerDiagnosticLevel1 from "@/components/onboarding/BuyerDiagnosticLevel1";
import { TERMS_VERSION } from "@/content/terms-cdla";

const Index = () => {
  const { user, isAuthenticated, isLoading, logout: authLogout, activePerspective, termsAccepted, termsVersion } = useAuth();
  const [currentView, setCurrentView] = useState<"splash" | "login" | "app">("splash");
  const [userRole, setUserRole] = useState<string>("");

  // When Supabase auth resolves, skip splash/login
  useEffect(() => {
    if (!isLoading && isAuthenticated && currentView !== "app") {
      setUserRole(user?.role ?? "team-member");
      setCurrentView("app");
    }
  }, [isLoading, isAuthenticated, user, currentView]);

  const handleSplashComplete = () => {
    if (isAuthenticated) {
      setUserRole(user?.role ?? "team-member");
      setCurrentView("app");
    } else {
      setCurrentView("login");
    }
  };

  const handleRealLogin = () => {
    // Auth state change in AuthContext will set user; we just switch view
    setCurrentView("app");
  };
  const handleLogout = async () => {
    await authLogout();
    setUserRole("");
    setCurrentView("login");
  };

  const renderDashboard = () => {
    if (activePerspective === "individual") {
      return <IndividualDashboard />;
    }
    const role = user?.role || userRole;
    const businessDashboard = (() => {
      switch (role) {
        case "csuite":
        case "super-admin":
          return <SuperAdminDashboard />;
        case "organization-admin":
          return <OrganizationAdminDashboard />;
        case "team-lead":
          return <TeamLeadDashboard />;
        case "team-member":
          return <TeamMemberDashboard />;
        default:
          return <TeamMemberDashboard />;
      }
    })();
    return (
      <>
        {businessDashboard}
        <div className="px-3 pb-4">
          <NFTRadioBanner />
        </div>
      </>
    );
  };

  if (currentView === "splash" && !isAuthenticated) return <SplashScreen onComplete={handleSplashComplete} />;
  if (currentView === "splash" && isLoading) return <SplashScreen onComplete={handleSplashComplete} />;
  if (currentView === "login" && !isAuthenticated)
    return <LoginScreen onRealLogin={handleRealLogin} />;

  // Never render the app shell without a real Life by IDIA session.
  if (!isAuthenticated) {
    if (isLoading) return <SplashScreen onComplete={handleSplashComplete} />;
    return <LoginScreen onRealLogin={handleRealLogin} />;
  }

  const effectiveRole = user?.role || userRole || "team-member";
  const mustAcceptTerms = isAuthenticated && (!termsAccepted || termsVersion !== TERMS_VERSION);

  return (
    <>
    {mustAcceptTerms && <TermsAcceptanceModal />}
    <BuyerDiagnosticLevel0 />
    <BuyerDiagnosticLevel1 />
    <AppLayout userRole={effectiveRole} onLogout={handleLogout}>

      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={renderDashboard()} />
        <Route path="/marketplace" element={<DataMarketplace userRole={effectiveRole} />} />
        <Route path="/data-viewer/:bundleId" element={<DataViewer />} />
        <Route path="/data-viewer/purchased/:purchaseId" element={<DataViewer />} />
        <Route path="/my-reports" element={<MyReports />} />
        <Route path="/system-health" element={<SystemHealthDashboard />} />
        <Route path="/organizations" element={<OrganizationManagement />} />
        <Route path="/ai-management" element={<AIManagement />} />
        <Route path="/security" element={<SecurityPage />} />
        <Route path="/best-friend" element={<BestFriendPage />} />
        <Route path="/how-to" element={<HowToPage />} />
        <Route path="/how-to/:slug" element={<HowToPage />} />
        <Route path="/teams" element={<TeamManagement />} />
        <Route path="/billing" element={<BillingCredits />} />
        <Route path="/subscription" element={<Navigate to="/billing" replace />} />
        <Route path="/subscriptions" element={<Navigate to="/billing" replace />} />
        <Route path="/compliance" element={<ComplianceDashboard />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/my-team" element={<div>My Team (Coming Soon)</div>} />
        <Route path="/saved-searches" element={<SavedActivityPage />} />
        <Route path="/analytics" element={<div>Analytics (Coming Soon)</div>} />
        <Route path="/my-lists" element={<div>My Lists - Available in Data Viewer</div>} />
        <Route path="/trading" element={<Navigate to="/marketplace?panel=trading" replace />} />
        <Route path="/pay-blueprint" element={<PayAppBlueprint />} />
        <Route path="/liquidity" element={<LiquidityPools />} />
        <Route path="/egress-logs" element={<ProvenanceAuditLog />} />
        <Route path="/top-up" element={<SynapseTopUp />} />
        <Route
          path="/auth-settings"
          element={
            <div className="p-6">
              <h1 className="text-2xl font-bold">Ecosystem Auth Settings</h1>
              <p className="text-muted-foreground mt-2">
                Authentication configuration — awaiting AWS Cognito integration.
              </p>
            </div>
          }
        />
        <Route path="/onboarding" element={<EcosystemOnboarding isLifeAppVerified={true} />} />
        <Route path="/earnings" element={<EarningsSettlement />} />
        <Route path="/earnings/banking" element={<UpdateBankingDetails />} />
        <Route path="/purchase" element={<UniversalPurchaseScreen />} />
      </Routes>
    </AppLayout>
    </>
  );
};

export default Index;
