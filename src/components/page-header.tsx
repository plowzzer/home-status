import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { HeaderActions, type HeaderAction } from "@/components/header-actions";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";

export type Crumb = { label: string; href?: string };

/**
 * O cabeçalho de toda página: trilha, título, descrição e ações.
 * A trilha sempre começa em "Início"; `trail` traz o caminho até a página atual (vazio na própria inicial).
 */
export function PageHeader({
  title,
  trail,
  description,
  actions = [],
}: {
  title: ReactNode;
  trail: Crumb[];
  description?: ReactNode;
  actions?: (HeaderAction | false | null | undefined)[];
}) {
  const crumbs: Crumb[] = [{ label: "Início", href: "/" }, ...trail];
  const shown = actions.filter((a): a is HeaderAction => Boolean(a));
  return (
    <header className="flex flex-col gap-2">
      <Breadcrumb aria-label="Você está em" className={trail.length < 2 ? "max-md:hidden" : undefined}>
        <BreadcrumbList>
          {crumbs.map((c, i) => (
            <Fragment key={`${i}-${c.label}`}>
              {i > 0 ? <BreadcrumbSeparator /> : null}
              <BreadcrumbItem>
                {i === crumbs.length - 1 || !c.href ? (
                  <BreadcrumbPage>{c.label}</BreadcrumbPage>
                ) : (
                  <BreadcrumbLink render={<Link href={c.href} />}>{c.label}</BreadcrumbLink>
                )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1">
          {/* No celular, a barra do topo já diz o nome das páginas principais. */}
          <h1 className={`text-2xl font-extrabold tracking-tight wrap-break-word sm:text-3xl ${trail.length === 1 ? "max-md:sr-only" : ""}`}>{title}</h1>
          {description ? <div className="text-muted-foreground">{description}</div> : null}
        </div>
        {shown.length > 0 ? <HeaderActions actions={shown} /> : null}
      </div>
    </header>
  );
}
