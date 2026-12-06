"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { Drawer, DrawerBackdrop, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle, DrawerTrigger } from "@ui-sdk/react/drawer";
import { X } from "lucide-react";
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
  size = "default",
  children,
}: {
  trigger: ReactNode;
  title: string;
  description?: string;
  variant?: "default" | "outline" | "ghost" | "secondary";
  size?: "default" | "sm" | "lg";
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Drawer side="right" open={open} onOpenChange={setOpen} preventEdgeSwipe>
      <DrawerTrigger className={buttonVariants({ variant, size })}>{trigger}</DrawerTrigger>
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
          <CloseDrawerContext.Provider value={() => setOpen(false)}>{children}</CloseDrawerContext.Provider>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
