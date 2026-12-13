import React from "react";
import { useNavigate } from "react-router-dom";
import { ToolShell } from "@/components/ToolShell";
import DownloadCTA from "@/components/DownloadCTA";
import SEO from "@/components/SEO";
import { PageFaq } from "@/components/PageFaq";
import { FillMyContainer } from "@/components/container/FillMyContainer";
import { STORE_KEY, PENDING_KEY, loadSaved } from "@/lib/containerFill";

const FAQ = [
  { q: "How many cartons fit in a 20ft container?",
    a: "It depends on the carton size. A 20ft standard container is about 5.9 m long, 2.35 m wide and 2.39 m high inside, which is roughly 33 cubic metres. Type your carton's length, width and height and the tool shows the exact count, kept upright and stacked in full rows." },
  { q: "What is the difference between a 20ft, 40ft and 40ft high cube container?",
    a: "A 40ft container is twice as long as a 20ft but carries about the same weight, so it suits light, bulky goods. A high cube is about 30 cm taller than a standard 40ft, which often adds one more layer of cartons." },
  { q: "Why does the tool stop loading before the container looks full?",
    a: "Every container has a weight limit as well as a space limit. If you add the weight of one package, the tool stops at whichever limit is reached first and tells you which one it was." },
  { q: "Can I load more than one product in the same container?",
    a: "Yes, up to five products. Each one is loaded behind the last, in its own colour, and you can go back and edit any of them. The container type is fixed once you add a second product." },
  { q: "When should I use a reefer, open top, flat rack or tank?",
    a: "A reefer is for chilled or frozen goods such as fruit, vegetables, meat and medicines. Open top and flat rack are for tall or heavy cargo loaded by crane. A tank is for liquids and is filled by litres rather than by packages." },
];

export default function FillMyContainerPage() {
  const nav = useNavigate();
  const save = (s) => localStorage.setItem(STORE_KEY, JSON.stringify(s));
  return (
    <>
      <SEO title="Fill My Container: Container Loading Calculator | Vametra AI"
        description="Free container loading calculator. Enter your carton, box, bag, pallet or drum size and watch a 20ft, 40ft, high cube, reefer, open top, flat rack or tank container fill up in 3D."
        path="/tools/fill-my-container"
        keywords="container loading calculator, how many cartons in 20ft container, 40ft container capacity, CBM calculator, container stuffing plan"
        breadcrumbs={[{ name: "Home", path: "/" }, { name: "Tools", path: "/tools" }, { name: "Fill My Container", path: "/tools/fill-my-container" }]}
        faqs={FAQ}
        schema={{ "@context": "https://schema.org", "@type": "WebApplication", name: "Vametra AI Fill My Container", applicationCategory: "BusinessApplication", operatingSystem: "Web", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } }}
      />
      <ToolShell testIdPrefix="fmc" label="Fill My Container"
        title="Fill My Container — see how much fits before you book."
        sub="Pick a container, type the size of one package and watch it load on the ship. Add up to five products, then take the plan straight into your costing and packing list.">
        <FillMyContainer initial={loadSaved()} onChange={save} doneLabel="Check your profit and costing"
          onDone={(s) => { save(s); localStorage.setItem(PENDING_KEY, "1"); nav("/command-center"); }} />
      </ToolShell>
      <PageFaq items={FAQ} testIdPrefix="fmc-faq" />
      <section className="max-w-7xl mx-auto px-6 sm:px-10 pt-12 pb-12"><DownloadCTA /></section>
    </>
  );
}
