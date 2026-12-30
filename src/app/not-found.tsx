import Image from "next/image";
import Link from "next/link";

export default function NotFound() {
  return (
    <section className="container-saaj grid min-h-[60vh] gap-8 pt-10 pb-[clamp(70px,9vw,120px)] md:pt-16 lg:grid-cols-[1.2fr_1fr] lg:items-center">
      <div>
        <h1 className="max-w-3xl text-[2.25rem] md:text-[clamp(3rem,4.4vw,4.25rem)]">This page isn&rsquo;t here</h1>
        <p className="mt-4 max-w-md text-lg leading-relaxed text-ink-soft">The link may be old, or the saree may have sold.</p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link href="/shop" className="btn-primary">
            See all sarees
          </Link>
          <Link href="/" className="btn-outline">
            Go to the home page
          </Link>
        </div>
      </div>
      <div className="relative aspect-[3/2] overflow-hidden rounded-lg bg-ivory-200">
        <Image src="/site/h-line.webp" alt="Handloom sarees drying on a line between two palms" fill sizes="(min-width: 1024px) 45vw, 94vw" className="object-cover" />
      </div>
    </section>
  );
}
