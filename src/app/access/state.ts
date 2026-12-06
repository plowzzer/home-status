/**
 * Resultado de uma ação de formulário.
 * `done` marca que salvou e não há mais nada a mostrar: dentro de um painel lateral, ele fecha sozinho.
 * Com aviso ou link para ler, `done` fica de fora e o painel continua aberto.
 */
export type FormState = { error?: string; warning?: string; link?: string; done?: boolean } | undefined;
