import { and, asc, eq, gt, lt } from "drizzle-orm";
import type { Db } from "@/db/client";
import { ajustePreco, bloqueio, canal, imovel, reserva, usuario, usuarioImovel } from "@/db/schema";
import { pode, type Papel } from "@/lib/acesso/politicas";
import { montarMes, type DiaDoCalendario } from "@/lib/dominio/calendario";
import { acharConflito, validarFaixa, type Ocupacao } from "@/lib/dominio/conflitos";
import { dataDoMes, diasDoMes, ehData, noitesEntre, somarDias, type Data, type Mes } from "@/lib/dominio/datas";
import { estadiaMinimaNaEntrada, valorSugerido, type Ajuste } from "@/lib/dominio/precos";

export type Quem = { id: number; papel: Papel };

export type Falha = {
  ok: false;
  motivo: "sem_permissao" | "invalido" | "conflito" | "nao_encontrado";
  mensagem: string;
};

const semPermissao: Falha = { ok: false, motivo: "sem_permissao", mensagem: "Você não tem permissão para isso." };
const naoEncontrado = (o: string): Falha => ({ ok: false, motivo: "nao_encontrado", mensagem: `${o} não encontrado.` });
const invalido = (mensagem: string): Falha => ({ ok: false, motivo: "invalido", mensagem });

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

// ---------- estado ----------

export function estadoDaReserva(r: { cancelada: boolean; saida: Data }, hoje: Data): "confirmada" | "concluida" | "cancelada" {
  if (r.cancelada) return "cancelada";
  return r.saida <= hoje ? "concluida" : "confirmada";
}

// ---------- imóveis ----------

export type ImovelVisivel = {
  id: number;
  nome: string;
  checkinPadrao: string;
  checkoutPadrao: string;
  ativo: boolean;
  /** Só vem para quem pode ver preços. */
  precoBaseCentavos?: number;
};

type LinhaImovel = typeof imovel.$inferSelect;

function paraVisivel(i: LinhaImovel, quem: Quem): ImovelVisivel {
  const v: ImovelVisivel = { id: i.id, nome: i.nome, checkinPadrao: i.checkinPadrao, checkoutPadrao: i.checkoutPadrao, ativo: i.ativo };
  if (pode(quem.papel, "precos", "ler")) v.precoBaseCentavos = i.precoBaseCentavos;
  return v;
}

export function imoveisDaEquipe(db: Db, usuarioId: number): number[] {
  return db.select({ id: usuarioImovel.imovelId }).from(usuarioImovel).where(eq(usuarioImovel.usuarioId, usuarioId)).all().map((l) => l.id);
}

/** Ponto único de visibilidade: Equipe só enxerga os imóveis liberados para ela. */
function imoveisPermitidos(db: Db, quem: Quem, incluirInativos = false): LinhaImovel[] {
  const todos = db.select().from(imovel).orderBy(asc(imovel.nome)).all().filter((i) => incluirInativos || i.ativo);
  if (!pode(quem.papel, "imovel", "ler")) return [];
  if (quem.papel !== "equipe") return todos;
  const liberados = new Set(imoveisDaEquipe(db, quem.id));
  return todos.filter((i) => liberados.has(i.id));
}

function imovelVisivel(db: Db, quem: Quem, id: number): LinhaImovel | null {
  return imoveisPermitidos(db, quem).find((i) => i.id === id) ?? null;
}

export function listarImoveis(db: Db, quem: Quem, opcoes: { incluirInativos?: boolean } = {}): ImovelVisivel[] {
  return imoveisPermitidos(db, quem, opcoes.incluirInativos).map((i) => paraVisivel(i, quem));
}

type DadosImovel = { nome: string; checkin: string; checkout: string; precoBaseCentavos: number };

function validarImovel(d: DadosImovel): string | null {
  if (!d.nome.trim()) return "Informe o nome do imóvel.";
  if (d.nome.trim().length > 120) return "O nome pode ter no máximo 120 caracteres.";
  if (!HORA.test(d.checkin) || !HORA.test(d.checkout)) return "Informe horários válidos (HH:MM).";
  if (!Number.isInteger(d.precoBaseCentavos) || d.precoBaseCentavos <= 0) return "Informe um preço-base maior que zero.";
  return null;
}

export function criarImovel(db: Db, quem: Quem, d: DadosImovel, agora = new Date()): { ok: true; id: number } | Falha {
  if (!pode(quem.papel, "imovel", "escrever")) return semPermissao;
  const erro = validarImovel(d);
  if (erro) return invalido(erro);
  const i = db
    .insert(imovel)
    .values({ nome: d.nome.trim(), checkinPadrao: d.checkin, checkoutPadrao: d.checkout, precoBaseCentavos: d.precoBaseCentavos, criadoEm: agora })
    .returning()
    .get();
  return { ok: true, id: i.id };
}

export function atualizarImovel(
  db: Db,
  quem: Quem,
  id: number,
  d: Partial<DadosImovel> & { ativo?: boolean },
): { ok: true } | Falha {
  if (!pode(quem.papel, "imovel", "escrever")) return semPermissao;
  const atual = db.select().from(imovel).where(eq(imovel.id, id)).get();
  if (!atual) return naoEncontrado("Imóvel");
  const junto: DadosImovel = {
    nome: d.nome ?? atual.nome,
    checkin: d.checkin ?? atual.checkinPadrao,
    checkout: d.checkout ?? atual.checkoutPadrao,
    precoBaseCentavos: d.precoBaseCentavos ?? atual.precoBaseCentavos,
  };
  const erro = validarImovel(junto);
  if (erro) return invalido(erro);
  db.update(imovel)
    .set({ nome: junto.nome.trim(), checkinPadrao: junto.checkin, checkoutPadrao: junto.checkout, precoBaseCentavos: junto.precoBaseCentavos, ativo: d.ativo ?? atual.ativo })
    .where(eq(imovel.id, id))
    .run();
  return { ok: true };
}

export function definirImoveisDaEquipe(db: Db, quem: Quem, usuarioId: number, imovelIds: number[]): { ok: true } | Falha {
  if (!pode(quem.papel, "usuarios", "escrever")) return semPermissao;
  const alvo = db.select().from(usuario).where(eq(usuario.id, usuarioId)).get();
  if (!alvo || alvo.papel !== "equipe") return invalido("Só usuários com papel Equipe têm imóveis liberados.");
  const existentes = new Set(db.select({ id: imovel.id }).from(imovel).all().map((i) => i.id));
  const ids = [...new Set(imovelIds)].filter((id) => existentes.has(id));
  db.transaction((tx) => {
    tx.delete(usuarioImovel).where(eq(usuarioImovel.usuarioId, usuarioId)).run();
    if (ids.length > 0) tx.insert(usuarioImovel).values(ids.map((imovelId) => ({ usuarioId, imovelId }))).run();
  });
  return { ok: true };
}

export function listarCanais(db: Db): { id: number; nome: string }[] {
  return db.select().from(canal).orderBy(asc(canal.id)).all();
}

// ---------- ocupação (conflitos) ----------

function ocupacoesQueTocam(db: Db, imovelId: number, entrada: Data, saida: Data): Ocupacao[] {
  const reservas = db
    .select()
    .from(reserva)
    .where(and(eq(reserva.imovelId, imovelId), lt(reserva.entrada, saida), gt(reserva.saida, entrada)))
    .all()
    .map((r): Ocupacao => ({ id: r.id, tipo: "reserva", entrada: r.entrada, saida: r.saida, cancelada: r.estado === "cancelada" }));
  const bloqueios = db
    .select()
    .from(bloqueio)
    .where(and(eq(bloqueio.imovelId, imovelId), lt(bloqueio.inicio, saida), gt(bloqueio.fim, entrada)))
    .all()
    .map((b): Ocupacao => ({ id: b.id, tipo: "bloqueio", entrada: b.inicio, saida: b.fim }));
  return [...reservas, ...bloqueios];
}

function descreverConflito(o: Ocupacao): string {
  const br = (d: Data) => d.split("-").reverse().join("/");
  return o.tipo === "reserva"
    ? `Já existe uma reserva de ${br(o.entrada)} a ${br(o.saida)} nesse imóvel.`
    : `Esse período tem um bloqueio de ${br(o.entrada)} a ${br(o.saida)}.`;
}

function ajustesDoImovel(db: Db, imovelId: number): Ajuste[] {
  return db
    .select()
    .from(ajustePreco)
    .where(eq(ajustePreco.imovelId, imovelId))
    .all()
    .map((a) => ({ id: a.id, inicio: a.inicio, fim: a.fim, precoCentavos: a.precoCentavos, estadiaMinima: a.estadiaMinima }));
}

// ---------- reservas ----------

export type DadosReserva = {
  imovelId: number;
  canalId: number;
  entrada: Data;
  saida: Data;
  hospedes: number;
  /** null: usa o valor sugerido pelo calendário. */
  valorBrutoCentavos: number | null;
};

export function criarReserva(db: Db, quem: Quem, d: DadosReserva, agora = new Date()): { ok: true; id: number; aviso?: string } | Falha {
  if (!pode(quem.papel, "reserva", "escrever")) return semPermissao;
  const im = imovelVisivel(db, quem, d.imovelId);
  if (!im) return db.select().from(imovel).where(eq(imovel.id, d.imovelId)).get() ? invalido("Esse imóvel está desativado.") : naoEncontrado("Imóvel");
  const erroFaixa = validarFaixa(d);
  if (erroFaixa) return invalido(erroFaixa);
  if (!Number.isInteger(d.hospedes) || d.hospedes < 1 || d.hospedes > 99) return invalido("Informe o número de hóspedes (1 a 99).");
  if (!db.select().from(canal).where(eq(canal.id, d.canalId)).get()) return invalido("Escolha um canal.");
  if (d.valorBrutoCentavos !== null && (!Number.isInteger(d.valorBrutoCentavos) || d.valorBrutoCentavos < 0)) return invalido("Informe um valor válido.");

  const ajustes = ajustesDoImovel(db, im.id);
  const valor = d.valorBrutoCentavos ?? valorSugerido(d.entrada, d.saida, im.precoBaseCentavos, ajustes);
  const minimo = estadiaMinimaNaEntrada(d.entrada, ajustes);
  const noites = noitesEntre(d.entrada, d.saida);
  const aviso = minimo !== null && noites < minimo ? `Atenção: nessa data a estadia mínima é de ${minimo} noites.` : undefined;

  // Conferir e gravar na mesma transação: o SQLite não tem restrição de exclusão por período.
  const r = db.transaction(
    (tx) => {
      const conflito = acharConflito({ tipo: "reserva", ...d }, ocupacoesQueTocam(tx as unknown as Db, im.id, d.entrada, d.saida));
      if (conflito) return { conflito };
      const nova = tx
        .insert(reserva)
        .values({ imovelId: im.id, canalId: d.canalId, entrada: d.entrada, saida: d.saida, hospedes: d.hospedes, valorBrutoCentavos: valor, criadaEm: agora })
        .returning()
        .get();
      return { id: nova.id };
    },
    { behavior: "immediate" },
  );
  if ("conflito" in r && r.conflito) return { ok: false, motivo: "conflito", mensagem: descreverConflito(r.conflito) };
  return { ok: true, id: r.id!, ...(aviso ? { aviso } : {}) };
}

export function cancelarReserva(db: Db, quem: Quem, id: number, agora = new Date()): { ok: true } | Falha {
  if (!pode(quem.papel, "reserva", "escrever")) return semPermissao;
  const r = db.select().from(reserva).where(eq(reserva.id, id)).get();
  if (!r || !imovelVisivel(db, quem, r.imovelId)) return naoEncontrado("Reserva");
  if (r.estado === "cancelada") return invalido("Essa reserva já está cancelada.");
  db.update(reserva).set({ estado: "cancelada", canceladaEm: agora }).where(eq(reserva.id, id)).run();
  return { ok: true };
}

// ---------- bloqueios e ajustes ----------

type DadosPeriodo = { imovelId: number; primeiraNoite: Data; ultimaNoite: Data };

/** Na tela o período é "primeira e última noite"; no banco vira [início, fim) como a Reserva. */
function faixaDoPeriodo(d: DadosPeriodo): { inicio: Data; fim: Data } | string {
  if (!ehData(d.primeiraNoite) || !ehData(d.ultimaNoite)) return "Informe datas válidas.";
  if (d.ultimaNoite < d.primeiraNoite) return "A última noite não pode ser antes da primeira.";
  return { inicio: d.primeiraNoite, fim: somarDias(d.ultimaNoite, 1) };
}

export function criarBloqueio(db: Db, quem: Quem, d: DadosPeriodo & { motivo: string }, agora = new Date()): { ok: true; id: number } | Falha {
  if (!pode(quem.papel, "calendario", "escrever")) return semPermissao;
  const im = imovelVisivel(db, quem, d.imovelId);
  if (!im) return naoEncontrado("Imóvel");
  const faixa = faixaDoPeriodo(d);
  if (typeof faixa === "string") return invalido(faixa);
  const r = db.transaction(
    (tx) => {
      const conflito = acharConflito({ tipo: "bloqueio", entrada: faixa.inicio, saida: faixa.fim }, ocupacoesQueTocam(tx as unknown as Db, im.id, faixa.inicio, faixa.fim));
      if (conflito) return { conflito };
      const b = tx.insert(bloqueio).values({ imovelId: im.id, inicio: faixa.inicio, fim: faixa.fim, motivo: d.motivo.trim().slice(0, 200), criadoEm: agora }).returning().get();
      return { id: b.id };
    },
    { behavior: "immediate" },
  );
  if ("conflito" in r && r.conflito) return { ok: false, motivo: "conflito", mensagem: descreverConflito(r.conflito) };
  return { ok: true, id: r.id! };
}

export function removerBloqueio(db: Db, quem: Quem, id: number): { ok: true } | Falha {
  if (!pode(quem.papel, "calendario", "escrever")) return semPermissao;
  const b = db.select().from(bloqueio).where(eq(bloqueio.id, id)).get();
  if (!b || !imovelVisivel(db, quem, b.imovelId)) return naoEncontrado("Bloqueio");
  db.delete(bloqueio).where(eq(bloqueio.id, id)).run();
  return { ok: true };
}

export function criarAjuste(
  db: Db,
  quem: Quem,
  d: DadosPeriodo & { precoCentavos: number; estadiaMinima: number | null },
  agora = new Date(),
): { ok: true; id: number } | Falha {
  if (!pode(quem.papel, "precos", "escrever")) return semPermissao;
  const im = imovelVisivel(db, quem, d.imovelId);
  if (!im) return naoEncontrado("Imóvel");
  const faixa = faixaDoPeriodo(d);
  if (typeof faixa === "string") return invalido(faixa);
  if (!Number.isInteger(d.precoCentavos) || d.precoCentavos <= 0) return invalido("Informe um preço maior que zero.");
  if (d.estadiaMinima !== null && (!Number.isInteger(d.estadiaMinima) || d.estadiaMinima < 1 || d.estadiaMinima > 365)) return invalido("A estadia mínima precisa ser de 1 noite ou mais.");
  const a = db
    .insert(ajustePreco)
    .values({ imovelId: im.id, inicio: faixa.inicio, fim: faixa.fim, precoCentavos: d.precoCentavos, estadiaMinima: d.estadiaMinima, criadoEm: agora })
    .returning()
    .get();
  return { ok: true, id: a.id };
}

export function removerAjuste(db: Db, quem: Quem, id: number): { ok: true } | Falha {
  if (!pode(quem.papel, "precos", "escrever")) return semPermissao;
  const a = db.select().from(ajustePreco).where(eq(ajustePreco.id, id)).get();
  if (!a || !imovelVisivel(db, quem, a.imovelId)) return naoEncontrado("Ajuste");
  db.delete(ajustePreco).where(eq(ajustePreco.id, id)).run();
  return { ok: true };
}

// ---------- leitura do calendário ----------

export type ReservaDoMes = {
  id: number;
  entrada: Data;
  saida: Data;
  hospedes: number;
  canal: string;
  cancelada: boolean;
  /** Só vem para quem pode ver valores. */
  valorBrutoCentavos?: number;
};

export type BloqueioDoMes = { id: number; entrada: Data; saida: Data; motivo: string };

function limitesDoMes(mes: Mes): { inicio: Data; fim: Data } {
  return { inicio: dataDoMes(mes, 1), fim: somarDias(dataDoMes(mes, diasDoMes(mes.ano, mes.mes)), 1) };
}

function lerDoMes(db: Db, quem: Quem, im: LinhaImovel, mes: Mes) {
  const { inicio, fim } = limitesDoMes(mes);
  const comValor = pode(quem.papel, "reserva_valores", "ler");
  const reservas: ReservaDoMes[] = db
    .select({ r: reserva, canal: canal.nome })
    .from(reserva)
    .innerJoin(canal, eq(canal.id, reserva.canalId))
    .where(and(eq(reserva.imovelId, im.id), lt(reserva.entrada, fim), gt(reserva.saida, inicio)))
    .orderBy(asc(reserva.entrada))
    .all()
    .map(({ r, canal: nomeCanal }) => {
      const base: ReservaDoMes = { id: r.id, entrada: r.entrada, saida: r.saida, hospedes: r.hospedes, canal: nomeCanal, cancelada: r.estado === "cancelada" };
      if (comValor) base.valorBrutoCentavos = r.valorBrutoCentavos;
      return base;
    });
  const bloqueios: BloqueioDoMes[] = db
    .select()
    .from(bloqueio)
    .where(and(eq(bloqueio.imovelId, im.id), lt(bloqueio.inicio, fim), gt(bloqueio.fim, inicio)))
    .orderBy(asc(bloqueio.inicio))
    .all()
    .map((b) => ({ id: b.id, entrada: b.inicio, saida: b.fim, motivo: b.motivo }));
  const verPrecos = pode(quem.papel, "precos", "ler");
  const ajustes = verPrecos ? ajustesDoImovel(db, im.id).filter((a) => a.inicio < fim && a.fim > inicio) : undefined;
  const dias: DiaDoCalendario[] = montarMes(
    mes,
    {
      precoBase: im.precoBaseCentavos,
      ajustes: verPrecos ? ajustesDoImovel(db, im.id) : [],
      reservas: reservas.map((r) => ({ id: r.id, entrada: r.entrada, saida: r.saida, cancelada: r.cancelada })),
      bloqueios: bloqueios.map((b) => ({ id: b.id, entrada: b.entrada, saida: b.saida })),
    },
    verPrecos,
  );
  return { imovel: paraVisivel(im, quem), dias, reservas, bloqueios, ajustes };
}

export function calendarioDoMes(db: Db, quem: Quem, imovelId: number, mes: Mes) {
  const im = imovelVisivel(db, quem, imovelId);
  if (!im) return naoEncontrado("Imóvel");
  return { ok: true as const, ...lerDoMes(db, quem, im, mes) };
}

export function reservasDoMes(db: Db, quem: Quem, imovelId: number, mes: Mes) {
  const c = calendarioDoMes(db, quem, imovelId, mes);
  return c.ok ? { ok: true as const, reservas: c.reservas } : c;
}

/** Vários imóveis lado a lado: só entram os que o usuário pode ver. */
export function linhaDoTempo(db: Db, quem: Quem, imovelIds: number[], mes: Mes) {
  const pedidos = new Set(imovelIds);
  const imoveis = imoveisPermitidos(db, quem)
    .filter((i) => pedidos.has(i.id))
    .sort((a, b) => imovelIds.indexOf(a.id) - imovelIds.indexOf(b.id))
    .map((im) => {
      const { imovel: v, dias, reservas, bloqueios } = lerDoMes(db, quem, im, mes);
      return { imovel: v, dias, reservas, bloqueios };
    });
  return { ok: true as const, imoveis };
}

