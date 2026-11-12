import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Check, Copy, KeyRound, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "sonner";

interface Props {
  idiaKey: string;
  accountLabel?: string;
}

const ShareIdiaKeyDialog = ({ idiaKey, accountLabel }: Props) => {
  const [copied, setCopied] = useState(false);
  const label = accountLabel || "IDIA KEY";

  const copy = async () => {
    console.info("[PHASE_START] ShareIdiaKey.copy");
    try {
      await navigator.clipboard.writeText(idiaKey);
      setCopied(true);
      toast.success("IDIA KEY copied");
      setTimeout(() => setCopied(false), 1500);
      console.info("[PHASE_END] ShareIdiaKey.copy");
    } catch (e) {
      console.error("[PHASE_ERROR] ShareIdiaKey.copy", e, (e as Error)?.stack);
      toast.error("Copy failed");
    }
  };

  const saveToPasswords = async () => {
    console.info("[PHASE_START] ShareIdiaKey.savePassword");
    try {
      const PC = (window as any).PasswordCredential;
      if (PC && navigator.credentials?.store) {
        const cred = new PC({ id: label, password: idiaKey, name: "IDIA KEY" });
        await navigator.credentials.store(cred);
        toast.success("Check your device prompt to save your IDIA KEY");
        console.info("[PHASE_END] ShareIdiaKey.savePassword (credential api)");
        return;
      }
      if (navigator.share) {
        await navigator.share({ title: "IDIA KEY", text: idiaKey });
        console.info("[PHASE_END] ShareIdiaKey.savePassword (share sheet)");
        return;
      }
      const csv = `name,url,username,password\nIDIA KEY,https://hub.thebigidia.com,"${label}",${idiaKey}\n`;
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "idia-key-passwords.csv";
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Import this file into your password manager, then delete it");
      console.info("[PHASE_END] ShareIdiaKey.savePassword (csv)");
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return;
      console.error("[PHASE_ERROR] ShareIdiaKey.savePassword", e, (e as Error)?.stack);
      toast.error("Couldn't open your password manager");
    }
  };

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="mt-1.5 h-7 gap-1.5 border-primary/30 text-primary text-xs">
          <Share2 className="h-3.5 w-3.5" /> Share IDIA KEY
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Your IDIA KEY</DialogTitle>
          <DialogDescription>Scan, copy, or save your key to your phone's passwords.</DialogDescription>
        </DialogHeader>
        <div className="flex justify-center">
          <div className="rounded-lg bg-background p-3 ring-1 ring-border">
            <QRCodeSVG value={idiaKey} size={192} bgColor="transparent" fgColor="currentColor" className="text-foreground" />
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
          <code className="flex-1 break-all font-mono text-xs text-primary">{idiaKey}</code>
          <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={copy} aria-label="Copy IDIA KEY">
            {copied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>
        <Button onClick={saveToPasswords} className="w-full gap-2">
          <KeyRound className="h-4 w-4" /> Add to Passwords
        </Button>
      </DialogContent>
    </Dialog>
  );
};

export default ShareIdiaKeyDialog;
