import { useEffect, useRef, useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Activity, 
  Key, 
  Database, 
  BarChart3,
  FileCode,
  Plug
} from "lucide-react";
import { APIKeyManagement } from "./APIKeyManagement";
import { APIEndpoints } from "./APIEndpoints";
import APIMonitoring from "./APIMonitoring";
import FeatureFeedAccess from "./FeatureFeedAccess";
import { MCPConfigurator } from "./MCPConfigurator";
import { MCPLiveTelemetry } from "./MCPLiveTelemetry";
import { SovereignVault } from "@/components/knowledge/SovereignVault";
import { TradingOverview } from "./TradingOverview";
import ProtocolWebhooks from "./ProtocolWebhooks";

export const TradingDeskDashboard = () => {
  const stripRef = useRef<HTMLDivElement>(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const stopAuto = () => setAutoRotate(false);

  // Carousel-style auto rotation of the tab strip when it overflows; any manual input stops it.
  useEffect(() => {
    if (!autoRotate) return;
    const el = stripRef.current;
    if (!el) return;
    const id = window.setInterval(() => {
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 4) return;
      const step = Math.max(80, el.clientWidth * 0.5);
      const next = el.scrollLeft + step >= max + 2 ? 0 : Math.min(max, el.scrollLeft + step);
      el.scrollTo({ left: next, behavior: "smooth" });
    }, 2200);
    return () => window.clearInterval(id);
  }, [autoRotate]);

  return (
    <div className="min-w-0 space-y-2 overflow-x-hidden sm:space-y-4">
      {/* Header Section */}
      <div>
        <h1 className="text-base font-bold text-foreground sm:mb-2 sm:text-3xl">Trading Desk API Access</h1>
        <p className="text-[11px] text-muted-foreground sm:text-base">
          Professional-grade API gateway for quantitative analysis and algorithmic trading
        </p>
      </div>


      {/* Main Tabs Interface — swipeable strip on phones/tablets, full row on desktop */}
      <Tabs defaultValue="overview" className="space-y-3 sm:space-y-6">
        <div
          ref={stripRef}
          onPointerDown={stopAuto}
          onTouchStart={stopAuto}
          onWheel={stopAuto}
          onKeyDown={stopAuto}
          className="-mx-2 overflow-x-auto px-2 pb-0.5 sm:mx-0 sm:px-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <TabsList className="inline-flex h-auto w-max snap-x gap-0.5 p-0.5 sm:gap-1 sm:p-1 lg:grid lg:w-full lg:grid-cols-6">
            {[
              { value: "overview", label: "Overview", icon: BarChart3 },
              { value: "keys", label: "API Keys", icon: Key },
              { value: "endpoints", label: "Endpoints", icon: FileCode },
              { value: "mcp", label: "MCP", icon: Plug },
              { value: "monitoring", label: "Monitoring", icon: Activity },
              { value: "feeds", label: "Feature Feeds", icon: Database },
            ].map(({ value, label, icon: Icon }) => (
              <TabsTrigger
                key={value}
                value={value}
                className="snap-start whitespace-nowrap border-b-2 border-transparent px-2 py-1 text-[11px] data-[state=active]:border-primary sm:px-3 sm:py-1.5 sm:text-sm"
              >
                <Icon className="mr-1 h-3.5 w-3.5 sm:mr-2 sm:h-4 sm:w-4" />
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>


        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <TradingOverview />
        </TabsContent>

        {/* API Keys Tab */}
        <TabsContent value="keys">
          <APIKeyManagement />
          <ProtocolWebhooks />
        </TabsContent>

        {/* Endpoints Tab */}
        <TabsContent value="endpoints">
          <APIEndpoints />
        </TabsContent>

        {/* MCP Tab */}
        <TabsContent value="mcp">
          <MCPConfigurator />
          <div className="mt-6">
            <SovereignVault />
          </div>
          <div className="mt-6">
            <MCPLiveTelemetry />
          </div>
        </TabsContent>

        {/* Monitoring Tab */}
        <TabsContent value="monitoring">
          <APIMonitoring />
        </TabsContent>

        {/* Feature Feeds Tab */}
        <TabsContent value="feeds">
          <FeatureFeedAccess />
        </TabsContent>
      </Tabs>
    </div>
  );
};
