import { Link, useLocation } from "react-router-dom";
import { useState } from "react";
import { BookOpen, ExternalLink, HelpCircle, PlayCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { docUrl, orderGuidesForLocation } from "@/content/how-to";
import { HOW_TO_SCREENS } from "@/content/how-to-screens";
import { OPEN_WELCOME_EVENT } from "@/components/onboarding/WelcomeTour";
import { SynapseCreditIcon } from "@/components/brand/TokenIcons";

const HelpCenter = () => {
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string>("");
  const { guides, contextSlug } = orderGuidesForLocation(location.pathname, location.search);
  return (
  <Sheet open={open} onOpenChange={(o) => { setOpen(o); if (o) setExpanded(contextSlug ?? ""); }}>
    <SheetTrigger asChild>
      <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Help">
        <HelpCircle className="h-5 w-5" />
      </Button>
    </SheetTrigger>
    <SheetContent side="right" hideCloseButton className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-md">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b bg-background p-4">
        <SheetHeader className="min-w-0 text-left">
          <SheetTitle className="text-base">Help</SheetTitle>
          <SheetDescription className="text-xs">How-to guides for every Marketplace tool and Best Friend AI.</SheetDescription>
        </SheetHeader>
        <SheetClose asChild>
          <Button variant="outline" size="sm" className="h-9 shrink-0 gap-1.5 px-3 text-xs">
            <X className="h-4 w-4" /> Close
          </Button>
        </SheetClose>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        <div className="flex flex-wrap gap-2">
          <SheetClose asChild>
            <Button size="sm" variant="outline" onClick={() => window.dispatchEvent(new Event(OPEN_WELCOME_EVENT))}>
              <PlayCircle className="mr-1 h-4 w-4" /> Replay welcome tour
            </Button>
          </SheetClose>
          <Button size="sm" variant="outline" asChild>
            <a href={docUrl("")} target="_blank" rel="noreferrer"><BookOpen className="mr-1 h-4 w-4" /> Developer docs</a>
          </Button>
        </div>
        <Accordion type="single" collapsible className="mt-2" value={expanded} onValueChange={setExpanded}>
          {guides.map((g) => (
            <AccordionItem key={g.slug} value={g.slug}>
              <AccordionTrigger className="py-3 text-left hover:no-underline">
                <span className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                    {g.slug === "synapse-credits" ? <SynapseCreditIcon className="h-5 w-5" /> : <g.icon className="h-4 w-4" />}
                  </span>
                  <span className="flex flex-col">
                    <span className="text-sm font-medium">{g.title}</span>
                    {g.slug === contextSlug && <span className="text-[11px] font-normal text-primary">Recommended for this screen</span>}
                  </span>
                </span>
              </AccordionTrigger>
              <AccordionContent className="space-y-3">
                <p className="text-xs text-muted-foreground">{g.short}</p>
                {HOW_TO_SCREENS[g.slug] && (
                  <img src={HOW_TO_SCREENS[g.slug]} alt={`${g.title} screen`} loading="lazy" className="mx-auto max-h-80 rounded-lg border object-contain" />
                )}
                <ol className="space-y-1.5">
                  {g.steps.map((s, i) => (
                    <li key={s.title} className="flex gap-2 text-sm">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold text-primary-foreground">{i + 1}</span>
                      <span><b className="font-medium">{s.title}.</b> <span className="text-muted-foreground">{s.body}</span></span>
                    </li>
                  ))}
                </ol>
                <div className="flex flex-wrap gap-x-3 gap-y-1">
                  {g.docs.map((d) => (
                    <a key={d.path} href={docUrl(d.path)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary">
                      {d.label} <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
                <div className="flex gap-2">
                  <SheetClose asChild><Button size="sm" asChild><Link to={g.appPath}>Open</Link></Button></SheetClose>
                  <SheetClose asChild><Button size="sm" variant="ghost" asChild><Link to={`/how-to/${g.slug}`}>Full guide</Link></Button></SheetClose>
                </div>
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
        <SheetClose asChild>
          <Button variant="outline" className="mt-4 w-full gap-1.5">
            <X className="h-4 w-4" /> Close Help
          </Button>
        </SheetClose>
      </div>
    </SheetContent>
  </Sheet>
  );
};

export default HelpCenter;
