import type { Metadata } from "next";
import { Claim } from "@/components/site/Claim";
import { HallDoor } from "@/components/site/HallDoor";
import { Hero } from "@/components/site/Hero";
import { Proof } from "@/components/site/Proof";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Steps } from "@/components/site/Steps";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default function Landing() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <Hero />
        <Claim />
        <Steps />
        <HallDoor />
        <Proof />
      </main>
    </>
  );
}
