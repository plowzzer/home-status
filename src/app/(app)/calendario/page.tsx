import { Suspense } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getDb } from "@/db/client";
import { buttonVariants } from "@/components/ui/button";
import { pode, type Papel } from "@/lib/acesso/politicas";
import { exigirPode } from "@/lib/acesso/sessao";
import { calendarioDoMes, linhaDoTempo, listarCanais, listarImoveis } from "@/lib/calendario/servico";
import { deslocarMes, ehData, hojeEm, mesDaData, mesDe, textoDoMes, type Data, type Mes } from "@/lib/dominio/datas";
import { GradeMes } from "./grade-mes";
import { LinhaDoTempo } from "./linha-tempo";
import { ListasDoMes, Paineis, type Papeis } from "./paineis";

// Depende de sessão e banco e pode redirecionar: não há navegação "instantânea" a validar.
export const instant = false;

const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

export default function Calendario({ searchParams }: PageProps<"/calendario">) {
  return (
    <Suspense>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

function href(mes: Mes, imovel: number | "todos", dia?: Data): string {
  const p = new URLSearchParams({ mes: textoDoMes(mes), imovel: String(imovel) });
  if (dia) p.set("dia", dia);
  return `/calendario?${p}`;
}

async function Conteudo({ searchParams }: Pick<PageProps<"/calendario">, "searchParams">) {
  const u = await exigirPode("calendario");
  const papel = u.papel as Papel;
  const db = getDb();
  const sp = await searchParams;
  const valor = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);

  const hoje = hojeEm(process.env.TZ ?? "America/Sao_Paulo");
  const diaParam = valor("dia") && ehData(valor("dia")!) ? valor("dia")! : undefined;
  const mes = mesDe(valor("mes")) ?? (diaParam ? mesDaData(diaParam) : mesDaData(hoje));

  const imoveis = listarImoveis(db, u);
  if (imoveis.length === 0) {
    return (
      <div className="flex max-w-xl flex-col gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight">Calendário</h1>
        <p className="text-muted-foreground">
          {pode(papel, "imovel", "escrever") ? (
            <>
              Cadastre um imóvel em <Link className="text-primary font-semibold underline" href="/imoveis">Imóveis</Link> para começar.
            </>
          ) : (
            "Nenhum imóvel liberado para você ainda. Peça ao Dono."
          )}
        </p>
      </div>
    );
  }

  const todos = valor("imovel") === "todos";
  const escolhido = imoveis.find((i) => i.id === Number(valor("imovel"))) ?? imoveis[0];
  const papeis: Papeis = {
    reservar: pode(papel, "reserva", "escrever"),
    bloquear: pode(papel, "calendario", "escrever"),
    ajustar: pode(papel, "precos", "escrever"),
    verValores: pode(papel, "reserva_valores", "ler"),
  };
  const canais = listarCanais(db);
  const alvo: number | "todos" = todos ? "todos" : escolhido.id;
  const unico = todos ? null : calendarioDoMes(db, u, escolhido.id, mes);
  const varios = todos ? linhaDoTempo(db, u, imoveis.map((i) => i.id), mes) : null;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-extrabold tracking-tight capitalize">
          {NOMES_MES[mes.mes - 1]} {mes.ano}
        </h1>
        <nav aria-label="Mês" className="flex gap-1">
          <Link aria-label="Mês anterior" className={buttonVariants({ variant: "outline", size: "icon" })} href={href(deslocarMes(mes, -1), alvo)}>
            <ChevronLeft aria-hidden />
          </Link>
          <Link className={buttonVariants({ variant: "outline" })} href={href(mesDaData(hoje), alvo)}>
            Hoje
          </Link>
          <Link aria-label="Próximo mês" className={buttonVariants({ variant: "outline", size: "icon" })} href={href(deslocarMes(mes, 1), alvo)}>
            <ChevronRight aria-hidden />
          </Link>
        </nav>
      </div>

      <nav aria-label="Imóveis" className="flex flex-wrap gap-2">
        {imoveis.length > 1 ? (
          <Link
            href={href(mes, "todos")}
            aria-current={todos ? "page" : undefined}
            className={buttonVariants({ variant: todos ? "default" : "outline" })}
          >
            Todos lado a lado
          </Link>
        ) : null}
        {imoveis.map((i) => (
          <Link
            key={i.id}
            href={href(mes, i.id)}
            aria-current={!todos && i.id === escolhido.id ? "page" : undefined}
            className={buttonVariants({ variant: !todos && i.id === escolhido.id ? "default" : "outline" })}
          >
            {i.nome}
          </Link>
        ))}
      </nav>

      {varios ? (
        <LinhaDoTempo
          linhas={varios.imoveis.map((l) => ({ id: l.imovel.id, nome: l.imovel.nome, dias: l.dias }))}
          hoje={hoje}
          hrefDoDia={(id, d) => href(mes, id, d)}
        />
      ) : unico && unico.ok ? (
        <>
          <GradeMes
            dias={unico.dias}
            reservas={unico.reservas}
            bloqueios={unico.bloqueios}
            hoje={hoje}
            selecionado={diaParam}
            hrefDoDia={(d) => href(mes, escolhido.id, d)}
          />
          <ListasDoMes reservas={unico.reservas} bloqueios={unico.bloqueios} ajustes={unico.ajustes} papeis={papeis} />
        </>
      ) : null}

      {papeis.reservar || papeis.bloquear || papeis.ajustar ? (
        <Paineis imoveis={imoveis} imovelAtual={escolhido.id} canais={canais} dia={diaParam} papeis={papeis} />
      ) : null}
    </div>
  );
}
