import { site } from "@/lib/site";
import { SHOP_ON } from "@/lib/shop-api";
import type { Metadata } from "next";
import { PolicyPage } from "@/components/ui/PolicyPage";
import { Placeholder } from "@/components/ui/SectionHeading";

export const metadata: Metadata = {
  title: "Privacy Policy",
  alternates: { canonical: "/privacy-policy" },
};

export default function PrivacyPage() {
  return (
    <PolicyPage title="Privacy Policy">
      {site.showPlaceholderNotes && (
        <p>
          <Placeholder>Template outline only — must be completed and legally reviewed (incl. India&rsquo;s DPDP Act, 2023) before launch</Placeholder>
        </p>
      )}
      <h2>What this site stores</h2>
      <p>
        Your bag and wishlist are saved only in your own browser (local storage) so they are still there when you return.
        They are not sent to us until you choose to place an order{SHOP_ON ? "" : " on WhatsApp"}.
      </p>
      {SHOP_ON && (
        <>
          <h2>Counting visits</h2>
          <p>
            We count how many people visit, which website they came from and which sarees are looked at. We keep only daily totals: no cookies, and nothing that shows who you are. Cloudflare, which hosts this website, also measures how fast pages open, without cookies.
          </p>
          <h2>When you place an order</h2>
          <p>
            We save your name, phone number, delivery address, email (if you give it), what you ordered and the payments we receive for it.
            We use these to confirm, deliver and keep a record of your order. Only SAAJ&rsquo;s own staff can see them, and we share your name,
            address and phone number with the courier so your parcel can reach you. We don&rsquo;t sell your details.
          </p>
          <p>Orders are stored with Cloudflare, the company that hosts this website. Staff may use Google&rsquo;s Gemini assistant to look up and update orders and customer details.</p>
          <h2>Your account</h2>
          <p>
            An account is optional. It keeps your name, mobile number, delivery address and past orders together, so you can see them and order faster.
            Your PIN is stored scrambled, so nobody at SAAJ can read it. If you choose Continue with Google, Google gives us your name and email address, nothing else.
          </p>
          <h2>Offers and news</h2>
          <p>
            We send these by email or WhatsApp only if you said yes. You can stop them at any time in your account, with the link at the bottom of every email, or by telling us on WhatsApp.
          </p>
          <h2>Seeing a saree on yourself</h2>
          <p>
            If you use the preview on a saree&rsquo;s page, your photo is sent to Cloudflare&rsquo;s AI service to make the picture. We don&rsquo;t save your photo or the picture. Use only
            your own photo, and only if you are 18 or older. If you choose to make the picture in your own Gemini app instead, Google&rsquo;s privacy policy applies.
          </p>
          <h2>Seeing or removing your details</h2>
          <p>
            Email <a href={`mailto:${site.email}`} className="text-navy-800 underline underline-offset-4">{site.email}</a> to see, correct or delete what we hold about you.
          </p>
        </>
      )}
      <h2>Information you send us</h2>
      <p>
        When you contact us on WhatsApp, Instagram or by email, we receive the details you share (such as your name, phone
        number and delivery address) and use them only to answer your enquiry and fulfil your order.
      </p>
      {site.showPlaceholderNotes && (
        <>
          <h2>Newsletter</h2>
          <p>
            <Placeholder>Describe the email provider, what is stored, and how to unsubscribe</Placeholder>
          </p>
        </>
      )}
      <h2>Third-party services</h2>
      <p>
        This site links to WhatsApp and Instagram and may embed Instagram content, which is governed by Meta&rsquo;s own privacy
        policies. <Placeholder>List analytics / payment providers once connected</Placeholder>
      </p>
      {site.showPlaceholderNotes && (
        <>
          <h2>Contact</h2>
          <p>
            <Placeholder>Add grievance officer / privacy contact details</Placeholder>
          </p>
        </>
      )}
    </PolicyPage>
  );
}
