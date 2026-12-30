import { Edits } from "@/components/home/Edits";
import { Hero } from "@/components/home/Hero";
import { HowToOrder } from "@/components/home/HowToOrder";
import { MeetUs } from "@/components/home/MeetUs";
import { JoinUs } from "@/components/home/JoinUs";
import { ShopByColour } from "@/components/home/ShopByColour";
import { ReelTheatre } from "@/components/reels/ReelTheatre";

export default function HomePage() {
  return (
    <>
      <Hero />
      <ShopByColour />
      <MeetUs />
      <Edits />
      <ReelTheatre />
      <HowToOrder />
      <JoinUs />
    </>
  );
}
