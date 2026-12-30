import type { Metadata } from "next";
import { PolicyPage } from "@/components/ui/PolicyPage";
import { Placeholder } from "@/components/ui/SectionHeading";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <PolicyPage title="Terms and conditions">
      {site.showPlaceholderNotes && (
        <p>
          <Placeholder>Template outline only — complete with the legal business name and have it reviewed before launch</Placeholder>
        </p>
      )}
      <h2>About these terms</h2>
      <p>
        These terms apply to purchases from {site.fullName}. By placing an order you agree to them.
      </p>
      <h2>Orders</h2>
      <ul>
        <li>Orders are confirmed personally via WhatsApp or Instagram DM.</li>
        <li>An order is accepted only once we confirm availability and receive full payment.</li>
        <li>You pay before we send. There is no cash on delivery.</li>
      </ul>
      <h2>Photos and colour</h2>
      <p>
        Colours look a little different on every screen, and handloom naturally varies in weave and shade. Each saree&rsquo;s page has a
        photo marked &ldquo;Our own photo&rdquo;. Ask us for more photos or a video before you order.
      </p>
      <h2>Returns</h2>
      <p>All sales are final and we don&rsquo;t take returns. The details are on the shipping and returns page.</p>
      {site.showPlaceholderNotes && (
        <>
          <h2>Governing law</h2>
          <p>
            <Placeholder>Add jurisdiction, legal entity name &amp; registered address</Placeholder>
          </p>
        </>
      )}
    </PolicyPage>
  );
}
