"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, EllipsisVertical, Pencil, Trash2 } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

const itemClass = "min-h-11 gap-2 px-3 font-semibold";

/** O menu de ações de um cartão de modelo: editar, duplicar e remover. */
export function TemplateMenu({ id, title, remove }: { id: number; title: string; remove: () => Promise<void> }) {
  const router = useRouter();
  const [removing, startTransition] = useTransition();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={`Ações do modelo ${title}`} disabled={removing} className={buttonVariants({ variant: "ghost", size: "icon" })}>
        <EllipsisVertical aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-auto min-w-40">
        <DropdownMenuItem className={itemClass} onSelect={() => router.push(`/modelos/${id}`)}>
          <Pencil aria-hidden /> Editar
        </DropdownMenuItem>
        <DropdownMenuItem className={itemClass} onSelect={() => router.push(`/modelos/novo?de=${id}`)}>
          <Copy aria-hidden /> Duplicar
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" className={itemClass} onSelect={() => startTransition(remove)}>
          <Trash2 aria-hidden /> Remover
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
