import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, ChevronLeft } from "lucide-react";
import { MODULES } from "@/lib/modules";
import { sectionAnchor } from "@/lib/search/catalog";
import { ModuleSearch } from "@/components/search/module-search";

export function generateStaticParams() {
  return MODULES.map((m) => ({ slug: m.slug }));
}

export default async function ModuloPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const mod = MODULES.find((m) => m.slug === slug);
  if (!mod) notFound();
  const Icon = mod.icon;

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 p-4 md:p-6">
      <Link href="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="h-4 w-4" /> Panel de Desempeño PR
      </Link>
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-accent-subtle text-accent">
          <Icon className="h-6 w-6" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">{mod.title}</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">{mod.description}</p>
        </div>
      </div>

      <ModuleSearch moduleSlug={mod.slug} moduleShort={mod.short} />

      <div className="grid gap-4 md:grid-cols-2">
        {mod.sections.map((s) => (
          <section key={s.title} id={sectionAnchor(s.title)} className="scroll-mt-20 rounded-lg target:ring-2 target:ring-accent border border-border bg-surface p-4 shadow-sm">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{s.title}</h2>
            <ul className="divide-y divide-border">
              {s.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="group flex items-center gap-2 py-2 text-sm text-foreground hover:text-accent">
                    <span className="flex-1">
                      {l.label}
                      {l.hint && <span className="block text-xs text-muted-foreground">{l.hint}</span>}
                    </span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground transition group-hover:translate-x-0.5 group-hover:text-accent" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
