export function Article({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <article className="mx-auto max-w-3xl px-6 py-14">
      <h1 className="font-serif text-5xl">{title}</h1>
      <div className="mt-6 space-y-4 text-[var(--muted)]">{children}</div>
    </article>
  );
}
