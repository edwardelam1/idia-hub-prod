import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, ExternalLink, X } from "lucide-react";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { SynapseCreditIcon } from "@/components/brand/TokenIcons";
import { HOW_TO_SCREENS } from "@/content/how-to-screens";
import { HOW_TO_GUIDES, WELCOME_KEY, docUrl, shouldShowWelcome } from "@/content/how-to";

export const OPEN_WELCOME_EVENT = "idia:open-welcome";
const GAUGE = '[data-tour="credit-gauge"]';
const HIGHLIGHT = ["ring-4", "ring-primary", "ring-offset-2", "ring-offset-background", "animate-pulse", "relative", "z-[60]"];

const WelcomeTour = () => {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (shouldShowWelcome(localStorage)) setOpen(true);
    const reopen = () => { setStep(0); setOpen(true); };
    window.addEventListener(OPEN_WELCOME_EVENT, reopen);
    return () => window.removeEventListener(OPEN_WELCOME_EVENT, reopen);
  }, []);

  // Spotlight the credits gauge during step one.
  useEffect(() => {
    const el = document.querySelector(GAUGE);
    if (!el) return;
    if (open && step === 0) el.classList.add(...HIGHLIGHT);
    return () => el.classList.remove(...HIGHLIGHT);
  }, [open, step]);

  const close = () => { localStorage.setItem(WELCOME_KEY, "done"); setOpen(false); };
  const credits = HOW_TO_GUIDES[0];
  const tools = HOW_TO_GUIDES.slice(1);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent hideCloseButton className="flex max-h-[85vh] w-[calc(100%-1.5rem)] max-w-md flex-col gap-0 overflow-hidden p-0 sm:top-[55%]">
        <div className="flex shrink-0 items-start justify-between gap-2 border-b p-4">
          <DialogHeader className="min-w-0 text-left">
            {step === 0 ? (
              <>
                <DialogTitle className="flex items-center gap-2 text-base">
                  <SynapseCreditIcon className="h-6 w-6 shrink-0" />
                  <span className="min-w-0">How to buy Synapse Credits</span>
                </DialogTitle>
                <DialogDescription className="text-xs">The glowing credits gauge at the top is your fuel. Tap it any time to top up.</DialogDescription>
              </>
            ) : (
              <>
                <DialogTitle className="text-base">Marketplace Tools &amp; Best Friend AI</DialogTitle>
                <DialogDescription className="text-xs">Tap any tool for a quick how-to.</DialogDescription>
              </>
            )}
          </DialogHeader>
          <DialogClose className="shrink-0 rounded-md border border-border/60 p-2 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Close">
            <X className="h-4 w-4" />
            <span className="sr-only">Close</span>
          </DialogClose>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {step === 0 ? (
            <>
              <img src={HOW_TO_SCREENS["synapse-credits"]} alt="Synapse Credits top-up screen" className="mx-auto max-h-56 rounded-lg border object-contain" />
              <ol className="mt-3 space-y-2">
                {credits.steps.map((s, i) => (
                  <li key={s.title} className="flex gap-2 text-sm">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">{i + 1}</span>
                    <span><b className="font-medium">{s.title}.</b> <span className="text-muted-foreground">{s.body}</span></span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <>
              <div className="grid gap-1.5">
                {tools.map((g) => (
                  <Link key={g.slug} to={`/how-to/${g.slug}`} onClick={close} className="flex items-center gap-3 rounded-lg border p-2 hover:bg-muted/50">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary"><g.icon className="h-4 w-4" /></span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">{g.title}</span>
                      <span className="block text-xs text-muted-foreground">{g.short}</span>
                    </span>
                  </Link>
                ))}
              </div>
              <a href={docUrl("")} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-xs text-primary">
                <BookOpen className="h-3.5 w-3.5" /> Developer documentation <ExternalLink className="h-3 w-3" />
              </a>
            </>
          )}
        </div>

        <div className="flex shrink-0 gap-2 border-t p-4">
          {step === 0 ? (
            <>
              <Button variant="ghost" className="flex-1" onClick={close}>Close</Button>
              <Button className="flex-1" onClick={() => setStep(1)}>Next</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" className="flex-1" onClick={() => setStep(0)}>Back</Button>
              <Button className="flex-1" onClick={close}>Get started</Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default WelcomeTour;
