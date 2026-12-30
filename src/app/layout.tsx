import type { Metadata, Viewport } from "next";
import { Figtree, Fraunces } from "next/font/google";
import "./globals.css";
import { RELOAD_IF_FILES_ARE_MISSING } from "@/lib/fresh-start";
import { site } from "@/lib/site";
import { SHOP_ON } from "@/lib/shop-api";
import { StoreProvider } from "@/components/store/StoreProvider";
import { AnnouncementBar } from "@/components/layout/AnnouncementBar";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { SearchDialog } from "@/components/layout/SearchDialog";
import { FloatingActions } from "@/components/layout/FloatingActions";
import { ShopOnly } from "@/components/layout/ShopOnly";
import { NoticePopup } from "@/components/layout/NoticePopup";
import { MobileTabBar } from "@/components/layout/MobileTabBar";
import { CountVisit } from "@/components/layout/CountVisit";
import { CartDrawer } from "@/components/cart/CartDrawer";
import { QuickView } from "@/components/product/QuickView";
import { ReelViewerProvider } from "@/components/reels/ReelViewer";
import { getReels } from "@/lib/reels.server";

const fraunces = Fraunces({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-fraunces", display: "swap" });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: `Handloom Sarees Online | ${site.fullName}`,
    template: `%s | ${site.fullName}`,
  },
  description: site.description,
  keywords: ["handloom sarees", "SAAJ", "Threads of Tradition", "Indian sarees", "zari border saree", "buy sarees online India"],
  openGraph: {
    type: "website",
    siteName: site.fullName,
    locale: "en_IN",
    images: [{ url: "/site/share.jpg", width: 1200, height: 630, alt: "Rani pink handloom saree by SAAJ" }],
  },
  twitter: { card: "summary_large_image" },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  themeColor: "#1d2a4f",
};

const store = {
  "@type": "OnlineStore",
  "@id": `${site.url}/#store`,
  name: site.fullName,
  alternateName: site.name,
  description: site.description,
  // As the shop's own policy says: all sales are final.
  hasMerchantReturnPolicy: { "@type": "MerchantReturnPolicy", applicableCountry: "IN", returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted" },
  url: site.url,
  logo: `${site.url}/brand/saaj-logo.jpg`,
  sameAs: [site.instagram.url],
  email: site.email,
  address: { "@type": "PostalAddress", addressLocality: "Sanquelim", addressRegion: "Goa", addressCountry: "IN" },
  contactPoint: {
    "@type": "ContactPoint",
    telephone: `+${site.whatsappNumber}`,
    email: site.email,
    contactType: "customer service",
    areaServed: "IN",
  },
};
const organizationJsonLd = {
  "@context": "https://schema.org",
  // The second part tells Google which name to show above the shop's results.
  "@graph": [store, { "@type": "WebSite", "@id": `${site.url}/#website`, url: `${site.url}/`, name: site.name, alternateName: [site.fullName, "SAAJ Sarees", "shopsaaj.com"], inLanguage: "en-IN", publisher: { "@id": `${site.url}/#store` } }],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${fraunces.variable} ${figtree.variable}`}>
      {/* Ask for live prices early, before the page's scripts have loaded. */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: RELOAD_IF_FILES_ARE_MISSING }} />
        {SHOP_ON && <link rel="preload" href="/api/catalogue" as="fetch" crossOrigin="anonymous" />}
      </head>
      <body className="flex min-h-dvh flex-col pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
        <a
          href="#main"
          className="sr-only z-[100] bg-navy-800 px-4 py-3 text-ivory-50 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, "\\u003c") }}
        />
        <StoreProvider>
          <ReelViewerProvider reels={getReels()}>
            <ShopOnly>
              <AnnouncementBar />
              <Header />
            </ShopOnly>
            <main id="main" className="flex-1">
              {children}
            </main>
            <ShopOnly>
              <Footer />
              <CartDrawer />
              <SearchDialog />
              <QuickView />
              <FloatingActions />
              <NoticePopup />
              <MobileTabBar />
              <CountVisit />
            </ShopOnly>
          </ReelViewerProvider>
        </StoreProvider>
      </body>
    </html>
  );
}
