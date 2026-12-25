"use client";
import { useState } from "react";
import { Button, IconButton } from "@/components/ui/Button";
import { Crest, PaddleMark } from "@/components/ui/Crest";
import { Dialog } from "@/components/ui/Dialog";
import { HallBackdrop } from "@/components/ui/HallBackdrop";
import { Icon, type IconName } from "@/components/ui/Icon";
import { LogoMark, Wordmark } from "@/components/ui/Logo";
import { Portrait } from "@/components/ui/Portrait";
import { Price } from "@/components/ui/Price";
import { Rating } from "@/components/ui/Rating";
import { Tabs } from "@/components/ui/Tabs";
import { Toaster, toast } from "@/components/ui/Toaster";
import { TEAM_IDS } from "@/lib/teams";
const icons: IconName[] = ["bat","ball","gloves","allround","plane","gavel","paddle","crown","bolt","copy","share","link","sound-on","sound-off","voice","play","pause","forward","search","filter","sort","check","warning","info","trophy","users","clock","chat","send","star","menu","refresh","eye","eye-off","robot","drag","download","external","door","calendar","pin"];
export default function Kit() {
  const [tab, setTab] = useState<"a" | "b">("a");
  const [open, setOpen] = useState(false);
  const buttons = (["violet", "ink", "gold", "paper", "line", "quiet", "stop"] as const).map((v) => <Button key={v} variant={v} icon="paddle">{v}</Button>);
  return (
    <div>
      <section className="p-8">
        <div className="hero-frame h-72 bg-sky" />
        <div className="mt-6 flex items-center gap-4"><LogoMark size={56} /><Wordmark className="text-7xl" /></div>
        <h1 className="mt-4 text-6xl">Raise the paddle. <span className="text-ghost">Build the side.</span></h1>
        <p className="mt-2 max-w-prose text-slate">Body copy in Saira. The purse is ₹120 Cr and the base price is ₹75 L.</p>
        <div className="mt-4 flex flex-wrap items-center gap-3">{buttons}<Button size="lg">Large</Button><Button size="sm">Small</Button><IconButton icon="menu" label="Menu" variant="ink" /></div>
        <div className="mt-6 flex flex-wrap gap-4 text-ink">{icons.map((i) => <Icon key={i} name={i} size={28} />)}</div>
      </section>
      <section className="hall relative isolate p-8">
        <HallBackdrop />
        <div className="edge cut-24 p-8 [--edge-w:3px] [--edge:linear-gradient(120deg,#9d86ff,#302a5c_45%,#5b35e8)]">
          <div className="flex flex-wrap items-end gap-4">{TEAM_IDS.map((t) => <div key={t} className="text-center"><Crest team={t} size={88} /><PaddleMark team={t} size={70} className="mx-auto mt-3" /></div>)}<Crest team="DCH" size={60} /></div>
          <div className="mt-6 flex flex-wrap items-center gap-3">{buttons}</div>
          <div className="mt-6 flex items-end gap-6"><Price lakh={1225} className="font-display text-6xl font-bold text-gold" /><Rating value={96} size="lg" /><Rating value={84} /><Rating value={72} size="sm" /><Rating value={null} /></div>
          <div className="mt-6"><Tabs label="Demo" items={[{ id: "a", label: "Bids" }, { id: "b", label: "Season stats" }]} value={tab} onChange={setTab}>
            <table className="font-narrow mt-3 w-full text-[0.95rem]"><tbody>{[["CSK", "₹12.25 Cr", "0:04"], ["MI", "₹11.75 Cr", "0:07"]].map((r) => <tr key={r[0]} className="border-b border-line">{r.map((c) => <td key={c} className="py-2">{c}</td>)}</tr>)}</tbody></table>
          </Tabs></div>
          <div className="mt-6 flex gap-4">{["IND","AUS","WI","SA","NZ","AFG"].map((cc, i) => <div key={cc} className="h-60 w-48 cut-tr-20 cut-bl-20"><Portrait player={{ id: "x" + i, cc, name: "Ravi Kumar", short: "R" }} className="size-full" /></div>)}</div>
          <div className="mt-6 flex gap-3"><Button onClick={() => setOpen(true)}>Dialog</Button><Button variant="quiet" onClick={() => toast("You already hold the top bid.", "bad")}>Toast</Button></div>
        </div>
      </section>
      <Dialog open={open} onClose={() => setOpen(false)} title="Right to match">Old franchise may match.</Dialog>
      <Toaster />
    </div>
  );
}
