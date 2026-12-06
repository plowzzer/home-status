"use server";

import { revalidatePath } from "next/cache";
import { getDb } from "@/db/client";
import { lerReais } from "@/lib/dominio/dinheiro";
import { exigirUsuario } from "@/lib/acesso/sessao";
import * as servico from "@/lib/calendario/servico";
import type { EstadoForm } from "@/app/acesso/estado";

const texto = (d: FormData, campo: string) => String(d.get(campo) ?? "").trim();
const inteiro = (d: FormData, campo: string) => {
  const t = texto(d, campo);
  return /^\d+$/.test(t) ? Number(t) : NaN;
};

async function quem(): Promise<servico.Quem> {
  const u = await exigirUsuario();
  return { id: u.id, papel: u.papel };
}

function resposta(r: { ok: true } | servico.Falha, aviso: string): EstadoForm {
  if (!r.ok) return { erro: r.mensagem };
  revalidatePath("/", "layout");
  return { aviso };
}

// ---- Imóveis ----

function lerImovel(d: FormData) {
  const preco = lerReais(texto(d, "preco"));
  return { nome: texto(d, "nome"), checkin: texto(d, "checkin"), checkout: texto(d, "checkout"), precoBaseCentavos: preco ?? 0 };
}

export async function acaoCriarImovel(_: EstadoForm, d: FormData): Promise<EstadoForm> {
  const r = servico.criarImovel(getDb(), await quem(), lerImovel(d));
  return resposta(r, "Imóvel cadastrado.");
}

export async function acaoAtualizarImovel(id: number, _: EstadoForm, d: FormData): Promise<EstadoForm> {
  const q = await quem();
  // Quem não vê preços não envia o campo; nesse caso o preço-base fica como está.
  const dados: Partial<ReturnType<typeof lerImovel>> = lerImovel(d);
  if (!d.has("preco")) delete dados.precoBaseCentavos;
  return resposta(servico.atualizarImovel(getDb(), q, id, dados), "Imóvel atualizado.");
}

export async function acaoAlternarImovel(id: number, ativo: boolean): Promise<void> {
  servico.atualizarImovel(getDb(), await quem(), id, { ativo });
  revalidatePath("/", "layout");
}

export async function acaoLiberarImoveis(usuarioId: number, _: EstadoForm, d: FormData): Promise<EstadoForm> {
  const ids = d.getAll("imovel").map((v) => Number(v)).filter(Number.isInteger);
  return resposta(servico.definirImoveisDaEquipe(getDb(), await quem(), usuarioId, ids), "Imóveis liberados atualizados.");
}

// ---- Reservas, bloqueios e preços ----

export async function acaoCriarReserva(_: EstadoForm, d: FormData): Promise<EstadoForm> {
  const valorTexto = texto(d, "valor");
  const valor = valorTexto === "" ? null : lerReais(valorTexto);
  if (valorTexto !== "" && valor === null) return { erro: "Informe o valor no formato 1.234,56." };
  const r = servico.criarReserva(getDb(), await quem(), {
    imovelId: inteiro(d, "imovel"),
    canalId: inteiro(d, "canal"),
    entrada: texto(d, "entrada"),
    saida: texto(d, "saida"),
    hospedes: inteiro(d, "hospedes"),
    valorBrutoCentavos: valor,
  });
  if (!r.ok) return { erro: r.mensagem };
  revalidatePath("/", "layout");
  return { aviso: r.aviso ? `Reserva lançada. ${r.aviso}` : "Reserva lançada." };
}

export async function acaoCancelarReserva(id: number): Promise<void> {
  servico.cancelarReserva(getDb(), await quem(), id);
  revalidatePath("/", "layout");
}

export async function acaoCriarBloqueio(_: EstadoForm, d: FormData): Promise<EstadoForm> {
  const r = servico.criarBloqueio(getDb(), await quem(), {
    imovelId: inteiro(d, "imovel"),
    primeiraNoite: texto(d, "primeira"),
    ultimaNoite: texto(d, "ultima"),
    motivo: texto(d, "motivo"),
  });
  return resposta(r, "Período bloqueado.");
}

export async function acaoRemoverBloqueio(id: number): Promise<void> {
  servico.removerBloqueio(getDb(), await quem(), id);
  revalidatePath("/", "layout");
}

export async function acaoCriarAjuste(_: EstadoForm, d: FormData): Promise<EstadoForm> {
  const preco = lerReais(texto(d, "preco"));
  if (preco === null) return { erro: "Informe o preço da noite no formato 350,00." };
  const minimoTexto = texto(d, "minimo");
  const r = servico.criarAjuste(getDb(), await quem(), {
    imovelId: inteiro(d, "imovel"),
    primeiraNoite: texto(d, "primeira"),
    ultimaNoite: texto(d, "ultima"),
    precoCentavos: preco,
    estadiaMinima: minimoTexto === "" ? null : inteiro(d, "minimo"),
  });
  return resposta(r, "Ajuste de preço salvo.");
}

export async function acaoRemoverAjuste(id: number): Promise<void> {
  servico.removerAjuste(getDb(), await quem(), id);
  revalidatePath("/", "layout");
}
