import Link from "next/link";

export default function NotFound() {
  return (
    <section className="container-saaj min-h-[55vh] pt-16 pb-24 md:pt-24">
      <h1 className="max-w-xl text-[2.25rem] leading-[1.06] md:text-[3.5rem]">
        This page <em className="text-rose-600">isn&rsquo;t here</em>
      </h1>
      <p className="mt-4 max-w-md leading-relaxed text-ink-soft md:text-lg">The link may be old, or the saree may have sold.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link href="/shop" className="btn-primary">
          See all sarees
        </Link>
        <Link href="/" className="btn-outline">
          Go to the home page
        </Link>
      </div>
    </section>
  );
}
