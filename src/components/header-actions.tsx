"use client";

import { createContext, useCallback, useContext, useEffect, useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";

export type HeaderAction = {
  /** Texto do item no menu do celular. */
  label: string;
  icon: ReactNode;
  /** O botão mostrado em telas largas. Sem `href`, precisa ser um FormDrawer (é ele que o menu abre). */
  element: ReactNode;
  href?: string;
  /** Ação que desfaz algo: o item do menu do celular fica em vermelho. */
  destructive?: boolean;
};

/** Presente quando o botão deve sumir no celular e ser aberto pelo menu "Ações". */
export const HeaderMenuContext = createContext<((open: () => void) => void) | null>(null);

/** Registra como o menu abre este botão. Devolve true quando o botão deve se esconder no celular. */
export function useHeaderMenuItem(open: () => void): boolean {
  const register = useContext(HeaderMenuContext);
  useEffect(() => register?.(open), [register, open]);
  return register !== null;
}

function Slot({ index, onRegister, children }: { index: number; onRegister: (index: number, open: () => void) => void; children: ReactNode }) {
  const register = useCallback((open: () => void) => onRegister(index, open), [index, onRegister]);
  return <HeaderMenuContext.Provider value={register}>{children}</HeaderMenuContext.Provider>;
}

/** Os botões do cabeçalho. No celular, com mais de um, viram um menu só. */
export function HeaderActions({ actions }: { actions: HeaderAction[] }) {
  const router = useRouter();
  const openers = useRef(new Map<number, () => void>());
  const onRegister = useCallback((index: number, open: () => void) => void openers.current.set(index, open), []);
  const collapse = actions.length > 1;

  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.map((a, index) =>
        !collapse ? (
          <div key={a.label}>{a.element}</div>
        ) : a.href ? (
          <div key={a.label} className="max-sm:hidden">
            {a.element}
          </div>
        ) : (
          <Slot key={a.label} index={index} onRegister={onRegister}>
            {a.element}
          </Slot>
        ),
      )}
      {collapse ? (
        <DropdownMenu>
          <DropdownMenuTrigger className={buttonVariants({ variant: "outline", size: "pill", className: "sm:hidden" })}>
            Ações <ChevronDown aria-hidden />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto min-w-52">
            {actions.map((a, index) => (
              <DropdownMenuItem
                key={a.label}
                variant={a.destructive ? "destructive" : "default"}
                className="min-h-11 gap-2 px-3 font-semibold"
                onSelect={() => (a.href ? router.push(a.href) : openers.current.get(index)?.())}
              >
                {a.icon}
                {a.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  );
}
