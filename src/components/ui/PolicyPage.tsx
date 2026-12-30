import { PageHeader } from "./PageHeader";

export function PolicyPage({ title, updated, children }: { title: string; updated?: string; children: React.ReactNode }) {
  return (
    <>
      <PageHeader title={title} crumbs={[{ label: title }]} />
      <article className="container-saaj prose-saaj max-w-4xl pb-24 text-lg">
        {updated && <p className="!text-sm">Last updated: {updated}</p>}
        {children}
      </article>
    </>
  );
}
