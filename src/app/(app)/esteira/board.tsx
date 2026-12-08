"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { ArrowRight, Check, ListChecks, MessageSquareText } from "lucide-react";
import { CopyButton } from "@/app/access/copy-button";
import { moveCardAction, setCardClosedAction, setTaskDoneAction } from "@/app/pipeline-actions/actions";
import { ChannelIcon } from "@/components/channel-icon";
import { FormDrawer } from "@/components/form-drawer";
import { Button } from "@/components/ui/button";
import { formatShortPeriod } from "@/lib/domain/reservation-summary";
import type { Card, Stage } from "@/lib/pipeline/service";

/** As colunas da esteira. O cartão anda arrastando (mouse) ou pelos botões (toque e teclado). */
export function Board({ stages, cards, stageTools }: { stages: Stage[]; cards: Card[]; /** O botão de editar de cada Etapa, quando o Papel permite. */ stageTools: Record<number, ReactNode> }) {
  const [over, setOver] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const move = (reservationId: number, stageId: number) => startTransition(() => moveCardAction(reservationId, stageId));

  return (
    <div className="relative -mx-1 flex snap-x items-start gap-3 overflow-x-auto px-1 pb-3" aria-busy={pending}>
      {stages.map((stage, index) => {
        const here = cards.filter((c) => c.stageId === stage.id);
        return (
          <section
            key={stage.id}
            aria-label={stage.name}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(stage.id);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const id = Number(e.dataTransfer.getData("text/reservation"));
              if (id && cards.some((c) => c.reservationId === id && c.stageId !== stage.id)) move(id, stage.id);
            }}
            className={`bg-secondary/60 flex w-72 shrink-0 snap-start flex-col gap-2 rounded-2xl border p-2 ${over === stage.id ? "border-primary" : ""}`}
          >
            <header className="flex min-h-9 items-center gap-2 px-1">
              <h2 className="min-w-0 flex-1 truncate font-bold">{stage.name}</h2>
              <span className="text-muted-foreground text-sm">{here.length}</span>
              {stageTools[stage.id]}
            </header>
            {here.length === 0 ? <p className="text-muted-foreground px-1 pb-2 text-sm">Nenhuma reserva.</p> : null}
            <ul className="flex flex-col gap-2">
              {here.map((card) => (
                <CardItem key={card.reservationId} card={card} stage={stage} stages={stages} next={stages[index + 1]} move={move} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function CardItem({ card, stage, stages, next, move }: { card: Card; stage: Stage; stages: Stage[]; next?: Stage; move: (reservationId: number, stageId: number) => void }) {
  const [pending, startTransition] = useTransition();
  const done = stage.tasks.filter((t) => card.doneTaskIds.includes(t.id)).length;
  const name = card.customerName ?? "Sem cliente";
  const period = formatShortPeriod(card.checkIn, card.checkOut);
  const close = () => startTransition(() => setCardClosedAction(card.reservationId, true));

  return (
    <li
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/reservation", String(card.reservationId))}
      className="bg-card flex cursor-grab flex-col gap-2 rounded-xl border p-2 shadow-sm"
    >
      <FormDrawer
        title={name}
        description={`${period} · ${card.guests} ${card.guests === 1 ? "hóspede" : "hóspedes"} · ${card.channel.name}`}
        triggerClassName="hover:bg-secondary focus-visible:ring-ring/40 flex w-full flex-col items-start gap-1 rounded-md p-1.5 text-left text-sm outline-none focus-visible:ring-4"
        trigger={
          <>
            <span className="w-full truncate font-semibold">{name}</span>
            <span className="text-muted-foreground flex items-center gap-1.5">
              <ChannelIcon icon={card.channel.icon} className="size-3.5" /> {period}
            </span>
            <span className="text-muted-foreground flex items-center gap-3 text-xs">
              {stage.tasks.length > 0 ? (
                <span className="flex items-center gap-1">
                  <ListChecks aria-hidden className="size-3.5" /> {done} de {stage.tasks.length}
                </span>
              ) : null}
              {card.message ? (
                <span className="flex items-center gap-1">
                  <MessageSquareText aria-hidden className="size-3.5" /> mensagem
                </span>
              ) : null}
            </span>
          </>
        }
      >
        <div className="flex flex-col gap-6">
          <section className="flex flex-col gap-2">
            <h3 className="font-bold">Tarefas de “{stage.name}”</h3>
            {stage.tasks.length === 0 ? <p className="text-muted-foreground text-sm">Esta etapa não tem tarefas.</p> : null}
            {stage.tasks.map((t) => (
              <Task key={t.id} reservationId={card.reservationId} task={t} done={card.doneTaskIds.includes(t.id)} />
            ))}
          </section>
          {card.message ? (
            <section className="flex flex-col gap-2">
              <div className="flex items-center gap-2">
                <h3 className="min-w-0 flex-1 font-bold">{card.message.title}</h3>
                <CopyButton text={card.message.text} />
              </div>
              <p className="bg-muted rounded-md p-3 text-sm whitespace-pre-wrap">{card.message.text}</p>
            </section>
          ) : null}
          <section className="flex flex-col gap-2">
            <h3 className="font-bold">Mover para</h3>
            <div className="flex flex-wrap gap-2">
              {stages.map((s) => (
                <Button key={s.id} type="button" size="sm" variant={s.id === stage.id ? "default" : "outline"} disabled={s.id === stage.id} onClick={() => move(card.reservationId, s.id)}>
                  {s.name}
                </Button>
              ))}
            </div>
          </section>
          <div className="flex flex-wrap items-center gap-3 border-t pt-4">
            <Link href={`/reservas/${card.reservationId}`} className="text-primary flex-1 text-sm font-semibold underline-offset-4 hover:underline">
              Abrir a reserva
            </Link>
            <Button type="button" size="sm" variant="outline" disabled={pending} onClick={close}>
              <Check aria-hidden /> Encerrar
            </Button>
          </div>
        </div>
      </FormDrawer>
      <Button type="button" size="sm" variant="ghost" className="justify-end" disabled={pending} onClick={next ? () => move(card.reservationId, next.id) : close}>
        {next ? (
          <>
            {next.name} <ArrowRight aria-hidden />
          </>
        ) : (
          <>
            Encerrar <Check aria-hidden />
          </>
        )}
        <span className="sr-only"> ({name})</span>
      </Button>
    </li>
  );
}

function Task({ reservationId, task, done }: { reservationId: number; task: { id: number; title: string }; done: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <label className="flex min-h-9 items-center gap-3 text-sm">
      <input
        type="checkbox"
        defaultChecked={done}
        disabled={pending}
        onChange={(e) => {
          const checked = e.target.checked;
          startTransition(() => setTaskDoneAction(reservationId, task.id, checked));
        }}
        className="accent-primary size-4 shrink-0"
      />
      {task.title}
    </label>
  );
}
