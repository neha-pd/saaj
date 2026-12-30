import Link from "next/link";

export function PageHeader({ title, intro, crumbs = [] }: { title: React.ReactNode; intro?: React.ReactNode; crumbs?: { label: string; href?: string }[] }) {
  return (
    <header className="container-saaj pt-5 pb-6 md:pt-8 md:pb-10">
      {crumbs.length > 0 && (
        <nav aria-label="Where you are" className="mb-3 md:mb-4">
          <ol className="flex flex-wrap gap-2 font-medium text-ink-soft">
            <li>
              <Link href="/" className="hover:text-rose-600">
                Home
              </Link>
            </li>
            {crumbs.map((c) => (
              <li key={c.label} className="flex gap-2">
                <span aria-hidden>/</span>
                {c.href ? (
                  <Link href={c.href} className="hover:text-rose-600">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page">{c.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <h1 className="max-w-4xl text-[2.25rem] md:text-[clamp(3rem,4.4vw,4.25rem)]">{title}</h1>
      {intro && <p className="mt-3 max-w-xl text-lg leading-relaxed text-ink-soft md:mt-4 md:text-xl">{intro}</p>}
    </header>
  );
}
