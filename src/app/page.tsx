import { Edits } from "@/components/home/Edits";
import { Featured } from "@/components/home/Featured";
import { Hero } from "@/components/home/Hero";
import { HowToOrder } from "@/components/home/HowToOrder";
import { Newsletter } from "@/components/home/Newsletter";
import { ShopByColour } from "@/components/home/ShopByColour";
import { ReelTheatre } from "@/components/reels/ReelTheatre";

export default function HomePage() {
  return (
    <>
      <Hero />
      <ShopByColour />
      <Featured />
      <Edits />
      <ReelTheatre />
      <HowToOrder />
      <Newsletter />
    </>
  );
}
