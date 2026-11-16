import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, BookOpen, ExternalLink, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SynapseCreditIcon } from "@/components/brand/TokenIcons";
import { HOW_TO_SCREENS } from "@/content/how-to-screens";
import { HOW_TO_GUIDES, docUrl, getGuide } from "@/content/how-to";

const HowToPage = () => {
  const { slug } = useParams();
  const guide = getGuide(slug);
  const navigate = useNavigate();
  const close = () => (window.history.length > 1 ? navigate(-1) : navigate("/marketplace"));
  const closeBtn = (
    <Button variant="outline" size="sm" className="h-9 shrink-0 gap-1.5 px-3 text-xs" onClick={close}>
      <X className="h-4 w-4" /> Close
    </Button>
  );

  if (!guide) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-3 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">How To</h1>
            <p className="text-sm text-muted-foreground">Short guides for every Marketplace tool and Best Friend AI.</p>
          </div>
          {closeBtn}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          {HOW_TO_GUIDES.map((g) => (
            <Link key={g.slug} to={`/how-to/${g.slug}`}>
              <Card className="h-full transition-colors hover:bg-muted/50">
                <CardContent className="flex gap-3 p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <g.icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{g.title}</p>
                    <p className="text-xs text-muted-foreground">{g.short}</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
        <a href={docUrl("")} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary">
          <BookOpen className="h-4 w-4" /> Developer documentation <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 p-3 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <Link to="/how-to" className="inline-flex items-center gap-1 text-sm text-muted-foreground">
          <ArrowLeft className="h-4 w-4" /> All guides
        </Link>
        {closeBtn}
      </div>
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          {guide.slug === "synapse-credits" ? <SynapseCreditIcon className="h-7 w-7" /> : <guide.icon className="h-6 w-6" />}
        </span>
        <div>
          <h1 className="text-xl font-semibold">{guide.title}</h1>
          <p className="text-sm text-muted-foreground">{guide.short}</p>
        </div>
      </div>
      {HOW_TO_SCREENS[guide.slug] && (
        <img src={HOW_TO_SCREENS[guide.slug]} alt={`${guide.title} screen`} className="mx-auto max-h-[28rem] rounded-xl border object-contain" />
      )}
      <ol className="space-y-2">
        {guide.steps.map((s, i) => (
          <li key={s.title} className="flex gap-3 rounded-lg border bg-card p-3">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground">{i + 1}</span>
            <div>
              <p className="text-sm font-medium">{s.title}</p>
              <p className="text-sm text-muted-foreground">{s.body}</p>
            </div>
          </li>
        ))}
      </ol>
      <Button asChild className="w-full sm:w-auto">
        <Link to={guide.appPath}>Open {guide.title.split(" ").slice(-2).join(" ")}</Link>
      </Button>
      <Card>
        <CardContent className="space-y-2 p-3">
          <p className="flex items-center gap-1 text-sm font-medium"><BookOpen className="h-4 w-4" /> Developer reference</p>
          <ul className="space-y-1">
            {guide.docs.map((d) => (
              <li key={d.path}>
                <a href={docUrl(d.path)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary">
                  {d.label} <ExternalLink className="h-3 w-3" />
                </a>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
};

export default HowToPage;
