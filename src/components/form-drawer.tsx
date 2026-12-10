"use client";

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@ui-sdk/react/drawer";
import { X } from "lucide-react";
import { HeaderMenuContext, useHeaderMenuItem } from "@/components/header-actions";
import { buttonVariants } from "@/components/ui/button";

const CloseDrawerContext = createContext<(() => void) | null>(null);

/** Quem está dentro de um FormDrawer pode fechá-lo (o Form fecha sozinho ao salvar). Fora de um drawer devolve null. */
export function useCloseDrawer(): (() => void) | null {
  return useContext(CloseDrawerContext);
}

/**
 * Painel lateral para criar ou editar algo sem sair da página.
 * O conteúdo só existe enquanto o painel está aberto: cada abertura começa com o formulário limpo.
 */
export function FormDrawer({
  trigger,
  title,
  description,
  variant = "default",
  size = "pill",
  triggerClassName,
  openParam,
  children,
}: {
  trigger: ReactNode;
  title: string;
  description?: string;
  variant?: "default" | "outline" | "ghost" | "secondary" | "destructive";
  size?: "pill" | "sm";
  /** Para um gatilho que não é um botão comum (um cartão, um ícone): troca o estilo inteiro. */
  triggerClassName?: string;
  /** Parâmetro do endereço que abre o painel já na chegada (atalho vindo de outra tela). Sai do endereço ao fechar. */
  openParam?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- o endereço só existe no navegador
    if (openParam && new URLSearchParams(window.location.search).has(openParam)) setOpen(true);
  }, [openParam]);
  // Com Cache Components a página só é escondida ao navegar, com o estado guardado: o painel aberto pelo atalho
  // fecha aqui, para o Voltar não deixar um painel modal escondido e ainda aberto.
  useLayoutEffect(() => {
    if (!openParam) return;
    return () => setOpen(false);
  }, [openParam]);
  const changeOpen = (next: boolean) => {
    setOpen(next);
    if (next || !openParam) return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has(openParam)) return;
    url.searchParams.delete(openParam);
    window.history.replaceState(null, "", url);
  };
  const inHeaderMenu = useHeaderMenuItem(useCallback(() => setOpen(true), []));
  return (
    <Drawer side="right" open={open} onOpenChange={changeOpen} preventEdgeSwipe>
      <DrawerTrigger className={triggerClassName ?? buttonVariants({ variant, size, className: inHeaderMenu ? "max-sm:hidden" : undefined })}>{trigger}</DrawerTrigger>
      <DrawerBackdrop className="bg-black/30" />
      <DrawerContent className="bg-card flex h-dvh w-[min(30rem,100vw)] flex-col border-l shadow-xl outline-none">
        <div className="flex items-start gap-3 border-b p-5">
          <div className="min-w-0 flex-1">
            <DrawerTitle className="text-lg font-extrabold tracking-tight">{title}</DrawerTitle>
            {description ? <DrawerDescription className="text-muted-foreground mt-1 text-sm">{description}</DrawerDescription> : null}
          </div>
          <DrawerClose aria-label="Fechar" className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <X aria-hidden />
          </DrawerClose>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {/* Painéis abertos daqui de dentro não são botões do cabeçalho. */}
          <HeaderMenuContext.Provider value={null}>
            <CloseDrawerContext.Provider value={() => changeOpen(false)}>{children}</CloseDrawerContext.Provider>
          </HeaderMenuContext.Provider>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
