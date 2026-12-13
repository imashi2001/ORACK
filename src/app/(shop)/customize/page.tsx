import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/shop/container";
import { CustomizeForm } from "@/features/customization/components/customize-form";
import { getCustomizerOptions } from "@/features/customization/queries";

export const metadata: Metadata = {
  alternates: { canonical: "/customize" },
  title: "Custom designs",
  description: "Design your own ORACK T-shirt. Pick a colour, size and print areas, upload your art or sketch it, and get a quote on WhatsApp.",
};

export default function CustomizePage() {
  return (
    <>
      <section className="relative overflow-hidden bg-ink text-white">
        <div aria-hidden="true" className="display text-outline pointer-events-none absolute -top-[2vw] -right-[2vw] text-[clamp(140px,22vw,320px)] whitespace-nowrap">
          Studio
        </div>
        <Container className="relative flex flex-col gap-4.5 py-[clamp(48px,6vw,80px)]">
          <span className="eyebrow text-xs text-[#a3a3a3]">Custom studio</span>
          <h1 className="display text-[clamp(60px,9vw,132px)]">Make it yours.</h1>
          <p className="max-w-[620px] text-lg leading-relaxed text-[#c9c9c9]">
            Pick your T-shirt colour and size, choose where to print, and add your own art or a quick sketch. We&apos;ll review your request and send a quotation on WhatsApp. This is a request, not an order: nothing is printed or charged until you accept the quote.
          </p>
        </Container>
      </section>
      <Container className="pt-12 pb-24">
        <Suspense fallback={<div className="aspect-[16/9] bg-mist" aria-hidden="true" />}>
          <CustomizeContent />
        </Suspense>
      </Container>
    </>
  );
}

async function CustomizeContent() {
  return <CustomizeForm options={await getCustomizerOptions()} />;
}
