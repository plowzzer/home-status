"use client";

import { useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";
import { ImageOff, ImagePlus, X } from "lucide-react";
import { Attachment, AttachmentAction, AttachmentActions, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle, AttachmentTrigger } from "@/components/ui/attachment";
import { MAX_PHOTO_BYTES, PHOTO_ACCEPT, PHOTO_TOO_BIG } from "@/lib/photos/limits";

type Upload = { key: string; name: string; preview: string; state: "idle" | "uploading" | "processing" | "error"; progress: number; error: string };

/** XMLHttpRequest, e não fetch, porque só ele informa quanto do arquivo já subiu. Devolve a mensagem de erro, ou "". */
function post(url: string, file: File, onProgress: (percent: number) => void): Promise<string> {
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open("POST", url);
    request.setRequestHeader("Content-Type", file.type || "image/jpeg");
    request.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    request.onerror = () => resolve("Sem conexão com o servidor.");
    request.onload = () => {
      if (request.status === 201) return resolve("");
      try {
        resolve((JSON.parse(request.responseText) as { error?: string }).error ?? "Não foi possível enviar.");
      } catch {
        resolve("Não foi possível enviar.");
      }
    };
    request.send(file);
  });
}

const status = (u: Upload) =>
  u.state === "error" ? u.error : u.state === "idle" ? "Na fila" : u.state === "processing" ? "Salvando…" : `Enviando · ${u.progress}%`;

/** Envia uma foto por requisição, para uma que falhe não derrubar as outras. A enviada sai da lista e aparece na galeria. */
export function PhotoUpload({ propertyId }: { propertyId: number }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);

  const change = (key: string, data: Partial<Upload>) => setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...data } : u)));

  function discard(upload: Upload) {
    URL.revokeObjectURL(upload.preview);
    setUploads((list) => list.filter((u) => u.key !== upload.key));
  }

  async function send(files: File[]) {
    if (sending || files.length === 0) return;
    setSending(true);
    const batch = files.map((file) => ({ file, upload: { key: crypto.randomUUID(), name: file.name, preview: URL.createObjectURL(file), state: "idle", progress: 0, error: "" } as Upload }));
    setUploads((list) => [...list, ...batch.map((b) => b.upload)]);
    for (const { file, upload } of batch) {
      let error = file.size > MAX_PHOTO_BYTES ? PHOTO_TOO_BIG : "";
      if (!error) {
        change(upload.key, { state: "uploading" });
        error = await post(`/api/imoveis/${propertyId}/fotos`, file, (progress) => change(upload.key, { progress, state: progress === 100 ? "processing" : "uploading" }));
      }
      if (error) {
        change(upload.key, { state: "error", error });
      } else {
        router.refresh();
        discard(upload);
      }
    }
    setSending(false);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault(); // sem isto o navegador abre o arquivo no lugar da página
    setDragging(false);
    void send([...e.dataTransfer.files]);
  }

  return (
    <div className="flex flex-col gap-2">
      <input
        ref={input}
        type="file"
        accept={PHOTO_ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = ""; // escolher o mesmo arquivo de novo volta a disparar
          void send(files);
        }}
      />
      <Attachment
        state="idle"
        className={`w-full ${dragging ? "border-primary bg-muted" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <AttachmentMedia>
          <ImagePlus aria-hidden />
        </AttachmentMedia>
        <AttachmentContent>
          <AttachmentTitle>Enviar fotos</AttachmentTitle>
          <AttachmentDescription className="whitespace-normal">Clique ou arraste. JPG, PNG ou WebP de até 10 MB.</AttachmentDescription>
        </AttachmentContent>
        <AttachmentTrigger aria-label="Enviar fotos" disabled={sending} onClick={() => input.current?.click()} className="cursor-pointer disabled:cursor-wait" />
      </Attachment>
      {uploads.length > 0 ? (
        <ul aria-live="polite" className="grid gap-2 sm:grid-cols-2">
          {uploads.map((u) => (
            <li key={u.key} className="min-w-0">
              <Attachment state={u.state} className="w-full">
                {/* O arquivo recusado pode nem ser imagem: mostra um ícone, não uma miniatura quebrada. */}
                {u.state === "error" ? (
                  <AttachmentMedia>
                    <ImageOff aria-hidden />
                  </AttachmentMedia>
                ) : (
                  <AttachmentMedia variant="image">
                    {/* eslint-disable-next-line @next/next/no-img-element -- prévia local do arquivo escolhido */}
                    <img src={u.preview} alt="" />
                  </AttachmentMedia>
                )}
                <AttachmentContent>
                  <AttachmentTitle>{u.name}</AttachmentTitle>
                  <AttachmentDescription className="whitespace-normal">{status(u)}</AttachmentDescription>
                </AttachmentContent>
                {u.state === "error" ? (
                  <AttachmentActions>
                    <AttachmentAction aria-label={`Tirar ${u.name} da lista`} onClick={() => discard(u)}>
                      <X aria-hidden />
                    </AttachmentAction>
                  </AttachmentActions>
                ) : null}
              </Attachment>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
