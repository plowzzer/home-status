"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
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
  children,
}: {
  trigger: ReactNode;
  title: string;
  description?: string;
  variant?: "default" | "outline" | "ghost" | "secondary";
  size?: "pill" | "sm";
  /** Para um gatilho que não é um botão comum (um cartão, um ícone): troca o estilo inteiro. */
  triggerClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const inHeaderMenu = useHeaderMenuItem(useCallback(() => setOpen(true), []));
  return (
    <Drawer side="right" open={open} onOpenChange={setOpen} preventEdgeSwipe>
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
            <CloseDrawerContext.Provider value={() => setOpen(false)}>{children}</CloseDrawerContext.Provider>
          </HeaderMenuContext.Provider>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
