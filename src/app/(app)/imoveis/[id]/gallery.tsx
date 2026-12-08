"use client";

import { useState } from "react";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious, CarouselViewport } from "@ui-sdk/react/carousel";
import { Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { ChevronLeft, ChevronRight, Pencil, Trash2, X } from "lucide-react";
import { Form } from "@/app/access/form";
import { removePhotoAction, updatePhotoAction } from "@/app/property-actions/actions";
import { FormDrawer } from "@/components/form-drawer";
import { Button, buttonVariants } from "@/components/ui/button";
import { Field, TextInput } from "@/components/ui/field";
import { MAX_CAPTION } from "@/lib/photos/limits";
import type { Photo } from "@/lib/photos/service";

const src = (p: Photo) => `/api/fotos/${p.id}`;
const alt = (p: Photo) => p.caption || "Foto do imóvel";

function EditPhoto({ photo }: { photo: Photo }) {
  return (
    <FormDrawer
      trigger={
        <>
          <Pencil aria-hidden /> <span className="sr-only">Editar foto {photo.caption}</span>
        </>
      }
      title="Editar foto"
      variant="secondary"
      size="sm"
    >
      <div className="flex flex-col gap-6">
        <Form action={updatePhotoAction.bind(null, photo.id)} buttonLabel="Salvar">
          <Field label="Legenda" hint="Opcional. Diga o que a foto mostra: a legenda vai na ficha copiada.">
            <TextInput name="caption" defaultValue={photo.caption} maxLength={MAX_CAPTION} />
          </Field>
          {photo.cover ? (
            <p className="text-muted-foreground text-sm">Esta é a capa do imóvel. Para trocar, edite outra foto e marque-a como capa.</p>
          ) : (
            <label className="flex min-h-8 items-center gap-2 text-sm">
              <input type="checkbox" name="cover" className="size-4" /> Usar como capa
            </label>
          )}
        </Form>
        <form action={removePhotoAction.bind(null, photo.id)} className="border-t pt-4">
          <Button type="submit" variant="destructive" size="sm">
            <Trash2 aria-hidden /> Apagar foto
          </Button>
        </form>
      </div>
    </FormDrawer>
  );
}

const arrowClass = `${buttonVariants({ variant: "secondary", size: "icon-lg" })} absolute top-1/2 z-10 -translate-y-1/2 aria-disabled:opacity-30`;

/** A foto inteira, sem corte, com as outras ao lado: setas, teclado ou arrastar. */
function Viewer({ photos, start, onClose }: { photos: Photo[]; start: number; onClose: () => void }) {
  const [page, setPage] = useState(start);
  const current = photos[page - 1];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogBackdrop className="fixed inset-0 bg-black/80" />
      <DialogContent className="bg-card fixed top-1/2 left-1/2 flex w-[min(64rem,calc(100vw-1.5rem),calc((100dvh-8rem)*16/9))] -translate-x-1/2 -translate-y-1/2 flex-col gap-3 rounded-lg p-3 shadow-xl outline-none">
        <div className="flex items-center gap-3">
          <DialogTitle className="min-w-0 flex-1 text-sm font-bold">
            Foto {page} de {photos.length}
          </DialogTitle>
          <DialogClose aria-label="Fechar" className={buttonVariants({ variant: "ghost", size: "icon" })}>
            <X aria-hidden />
          </DialogClose>
        </div>
        <Carousel aria-label="Fotos do imóvel" page={page} onPageChange={setPage} className="relative">
          <CarouselViewport className="rounded-md bg-black [scrollbar-width:none]">
            <CarouselContent>
              {photos.map((p) => (
                <CarouselItem key={p.id} className="basis-full">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a foto exige sessão; o otimizador do Next não a alcança */}
                  <img src={src(p)} alt={alt(p)} draggable={false} className="aspect-video w-full object-contain" />
                </CarouselItem>
              ))}
            </CarouselContent>
          </CarouselViewport>
          {photos.length > 1 ? (
            <>
              <CarouselPrevious aria-label="Foto anterior" className={`${arrowClass} left-2`}>
                <ChevronLeft aria-hidden />
              </CarouselPrevious>
              <CarouselNext aria-label="Próxima foto" className={`${arrowClass} right-2`}>
                <ChevronRight aria-hidden />
              </CarouselNext>
            </>
          ) : null}
        </Carousel>
        <p className="min-h-5 text-sm break-words">{current?.caption}</p>
      </DialogContent>
    </Dialog>
  );
}

export function Gallery({ photos, canEdit }: { photos: Photo[]; canEdit: boolean }) {
  // Página (a partir de 1) em que a galeria abriu; null = fechada.
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {photos.map((p, i) => (
          <li key={p.id} className="flex flex-col gap-1.5">
            <div className="relative">
              <button type="button" onClick={() => setOpen(i + 1)} className="focus-visible:ring-ring/60 block w-full cursor-zoom-in rounded-md outline-none focus-visible:ring-4">
                {/* eslint-disable-next-line @next/next/no-img-element -- a foto exige sessão; o otimizador do Next não a alcança */}
                <img src={src(p)} alt={alt(p)} loading="lazy" className="aspect-video w-full rounded-md border object-cover" />
              </button>
              {p.cover ? <span className="bg-card pointer-events-none absolute bottom-1.5 left-1.5 rounded px-1.5 py-0.5 text-xs font-bold shadow">Capa</span> : null}
              {canEdit ? (
                <div className="absolute top-1.5 right-1.5">
                  <EditPhoto photo={p} />
                </div>
              ) : null}
            </div>
            {p.caption ? <p className="text-sm break-words">{p.caption}</p> : null}
          </li>
        ))}
      </ul>
      {open !== null ? <Viewer photos={photos} start={open} onClose={() => setOpen(null)} /> : null}
    </>
  );
}
