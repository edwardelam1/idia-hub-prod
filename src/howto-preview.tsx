import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import "@/index.css";
import HelpCenter from "@/components/onboarding/HelpCenter";
import WelcomeTour from "@/components/onboarding/WelcomeTour";

createRoot(document.getElementById("root")!).render(
  <MemoryRouter>
    <div className="min-h-screen bg-background p-4">
      <header className="flex items-center justify-end gap-2 border-b pb-2">
        <HelpCenter />
      </header>
      <p className="mt-4 text-sm text-muted-foreground">Preview host for the How To pop-ups.</p>
    </div>
    <WelcomeTour />
  </MemoryRouter>
);
