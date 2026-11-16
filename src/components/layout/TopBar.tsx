import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { ChevronDown, LogOut, Settings, HelpCircle, PlayCircle } from "lucide-react";
import { OPEN_WELCOME_EVENT } from "@/components/onboarding/WelcomeTour";
import { SynapseCreditIcon } from "@/components/brand/TokenIcons";
import { useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useSynapseCredits } from "@/contexts/SynapseCreditsContext";
import { useAuth } from "@/contexts/AuthContext";
import SynapsePurchaseModal from "@/components/billing/SynapsePurchaseModal";
import IdentityStatusPills from "@/components/layout/IdentityStatusPills";
import NotificationsCenter from "@/components/notifications/NotificationsCenter";
import HelpCenter from "@/components/onboarding/HelpCenter";

interface TopBarProps {
  userRole: string;
  onLogout: () => void;
}

const TopBar = ({ userRole, onLogout }: TopBarProps) => {
  const { balanceData, isLoading } = useSynapseCredits();
  const synapseCredits = balanceData?.available_credits ?? 0;
  const navigate = useNavigate();
  const { user, piiData } = useAuth();

  // Cache-bust avatar when the Life app dispatches an update
  const [avatarHash, setAvatarHash] = useState(() => Date.now());
  useEffect(() => {
    const handler = () => setAvatarHash(Date.now());
    window.addEventListener("avatar-updated", handler);
    return () => window.removeEventListener("avatar-updated", handler);
  }, []);

  // Internal Master check (Global Override)
  const isInternalMaster = userRole === "super-admin" || userRole === "god_guid" || userRole === "csuite";

  const getUserName = () => {
    console.log("[IdentityGate] >>> START: Resolving Identity Label");

    // 1. Check PII Bridge first (Anti-PII Primary)
    if (piiData?.displayName) {
      console.log("[IdentityGate] --- SUCCESS: Identity verified via PII Bridge.");
      return piiData.displayName;
    }

    // 2. Master Authority Override
    if (isInternalMaster) {
      console.log("[IdentityGate] --- ELEVATION: System Architect status confirmed.");
      return "System Architect";
    }

    // 3. STRICT ROLE ENFORCEMENT
    // No fallbacks. No generic "User" labels. Match or Die.
    switch (userRole) {
      case "organization-admin":
        return "Org Admin";
      case "team-lead":
        return "Team Lead";
      case "team-member":
        return "Team Member";
      case "enterprise":
        return "Institutional Sovereign";
      case "professional":
        return "Professional Trader";
      case "analyst":
        return "Data Analyst";
      case "individual":
        return "Verified User";
      default:
        console.error(`[IdentityGate] !!! FATAL: Unidentified userRole [${userRole}]. Stalling detected.`);
        throw new Error(`IDENTITY_RESOLUTION_FAILURE: Unidentified Role [${userRole}]. Access Denied.`);
    }
  };

  const getOrganization = () => {
    console.log("[IdentityGate] >>> START: Resolving Organization Border");

    // Masters represent the Platform
    if (isInternalMaster) return "IDIA Data Inc.";

    // Logic: Extract organization from verified PII or Email
    const email = piiData?.email || user?.email;
    if (email) {
      const domain = email.split("@")[1];
      if (domain) {
        console.log(`[IdentityGate] --- SUCCESS: Organization resolved via domain [${domain}].`);
        return domain.split(".")[0].charAt(0).toUpperCase() + domain.split(".")[0].slice(1);
      }
    }

    // Soft fallback — avoid crashing the entire app shell when org cannot be resolved.
    console.warn(`[IdentityGate] --- WARN: Organization unresolved for userRole [${userRole}]. Using fallback.`);
    return "IDIA Hub";
  };

  const displayName = getUserName();
  const avatarUrl = piiData?.avatarUrl
    ? `${piiData.avatarUrl}${piiData.avatarUrl.includes("?") ? "&" : "?"}t=${avatarHash}`
    : "";

  return (
    <header className="sticky top-0 z-40 min-h-16 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-b border-border flex flex-wrap items-center gap-y-1.5 px-3 py-2 sm:h-16 sm:flex-nowrap sm:px-4 sm:py-0 md:px-6 flex-shrink-0">
      <div className="order-1 flex flex-1 items-center space-x-1.5 sm:space-x-2 md:space-x-4 min-w-0">
        <SidebarTrigger className="flex-shrink-0" />
        <div className="min-w-0">
          <h1 className="text-[11px] sm:text-sm md:text-lg font-semibold text-foreground truncate">Welcome Back, {displayName}</h1>
          <p className="text-xs md:text-sm text-muted-foreground truncate hidden sm:block">{getOrganization()}</p>
        </div>
      </div>

      <div className="contents sm:flex sm:order-2 sm:items-center sm:space-x-2 md:space-x-4 sm:flex-shrink-0">
        <div className="order-3 basis-full sm:hidden" aria-hidden="true" />

        <div className="order-4 ml-auto sm:order-none sm:ml-0">
          <IdentityStatusPills />
        </div>

        <div className="order-4 flex items-center space-x-2 sm:order-none">
          <SynapsePurchaseModal
            trigger={
              <button data-tour="credit-gauge" className="flex items-center space-x-1 bg-primary/10 hover:bg-primary/20 transition-colors px-2 md:px-3 py-1 rounded-full cursor-pointer">
                <SynapseCreditIcon className="h-3.5 w-3.5 md:h-4 md:w-4" />
                <span className="text-xs md:text-sm font-medium text-primary">
                  {isLoading ? "..." : Math.floor(synapseCredits)}
                </span>
                <span className="text-[10px] text-primary/70">credits</span>
              </button>
            }
          />
        </div>

        <div className="order-2 flex items-center gap-1 sm:order-none">
          <HelpCenter />
          <NotificationsCenter />
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="order-2 sm:order-none flex items-center space-x-1 md:space-x-2 h-8 md:h-9 px-1.5 sm:px-3">
              <Avatar className="h-6 w-6 md:h-8 md:w-8">
                {avatarUrl && <AvatarImage src={avatarUrl} alt={displayName} />}
                <AvatarFallback className="bg-primary/10 text-primary text-xs md:text-sm">
                  {displayName.slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <ChevronDown className="h-3 w-3 md:h-4 md:w-4 hidden sm:block" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48 md:w-56">
            <DropdownMenuLabel>
              <div>
                <p className="font-medium text-sm">{displayName}</p>
                <p className="text-xs text-muted-foreground capitalize">
                  {userRole.replace("-", " ").replace("_", " ")}
                </p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-sm" onClick={() => navigate("/settings")}>
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem className="text-sm" onClick={() => navigate("/how-to")}>
              <HelpCircle className="mr-2 h-4 w-4" />
              How To guides
            </DropdownMenuItem>
            <DropdownMenuItem className="text-sm" onClick={() => window.dispatchEvent(new Event(OPEN_WELCOME_EVENT))}>
              <PlayCircle className="mr-2 h-4 w-4" />
              Replay welcome tour
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onLogout} className="text-destructive text-sm">
              <LogOut className="mr-2 h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
};

export { TopBar };
