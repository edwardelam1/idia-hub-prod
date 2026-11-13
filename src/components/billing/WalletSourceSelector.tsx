import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import type { PayCenterOption } from "@/lib/credit-source";

export function WalletSourceSelector({ centers, value, onChange, disabled }: { centers: PayCenterOption[]; value: string; onChange: (value: string) => void; disabled?: boolean }) {
  if (!centers.length) return null;
  const company = value !== "personal";
  return <div className="min-w-0 space-y-3">
    <Tabs value={company ? "pay_center" : "personal"} onValueChange={(v) => onChange(v === "personal" ? "personal" : centers[0].id)}>
      <TabsList className="grid w-full grid-cols-2"><TabsTrigger value="personal" disabled={disabled}>Personal</TabsTrigger><TabsTrigger value="pay_center" disabled={disabled}>Pay Center</TabsTrigger></TabsList>
    </Tabs>
    {company && <div className="space-y-1.5"><Label>Pay Center</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}><SelectTrigger className="w-full min-w-0 [&>span]:truncate"><SelectValue placeholder="Select a pay center" /></SelectTrigger>
        <SelectContent className="max-w-[calc(100vw-2rem)]">{centers.map((p) => <SelectItem key={p.id} value={p.id}><span className="break-words">{p.name} · {Number(p.balance).toLocaleString(undefined, { maximumFractionDigits: 2 })} CR</span></SelectItem>)}</SelectContent>
      </Select></div>}
  </div>;
}