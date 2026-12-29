import Link from "next/link";

export function PageHeader({ title, intro, crumbs = [] }: { title: React.ReactNode; intro?: React.ReactNode; crumbs?: { label: string; href?: string }[] }) {
  return (
    <header className="container-saaj pt-5 pb-6 md:pt-8 md:pb-10">
      {crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="mb-3 md:mb-5">
          <ol className="flex flex-wrap gap-2 text-sm text-ink-soft">
            <li>
              <Link href="/" className="hover:text-navy-800">
                Home
              </Link>
            </li>
            {crumbs.map((c) => (
              <li key={c.label} className="flex gap-2">
                <span aria-hidden>/</span>
                {c.href ? (
                  <Link href={c.href} className="hover:text-navy-800">
                    {c.label}
                  </Link>
                ) : (
                  <span aria-current="page" className="text-navy-800">
                    {c.label}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}
      <h1 className="max-w-3xl text-[2.25rem] leading-[1.06] md:text-[3.5rem]">{title}</h1>
      {intro && <p className="mt-3 max-w-xl leading-relaxed text-ink-soft md:mt-5 md:text-lg">{intro}</p>}
    </header>
  );
}
