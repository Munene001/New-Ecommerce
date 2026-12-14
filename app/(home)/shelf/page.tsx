import type { Metadata } from "next";
import HomeWhatsApp from "../components/homeWhatsapp";
import SimpleFooter from "../components/footer";
import ShelfHero from "./components/shelfHero";
import WaitlistForm from "./components/waitlistForm";

export const metadata: Metadata = {
  title: "PaziaTech for Shelf Shops | Join the waitlist",
  description:
    "Run your shelf-rental shop on PaziaTech: an online shop for every vendor, walk-in sales recorded per vendor, and every order in one place. Join the waitlist.",
};

export default function ShelfPage() {
  return (
    <>
      <ShelfHero />
      <WaitlistForm />
      <HomeWhatsApp />
      <SimpleFooter />
    </>
  );
}
