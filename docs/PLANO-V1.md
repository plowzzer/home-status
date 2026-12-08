# Plano de implementação da v1

Baseado em [GLOSSARY.md](../GLOSSARY.md) e nos ADRs em [docs/adr/](adr/). Os termos em **negrito** seguem o glossário.

## Princípios

- **Fatias verticais.** Cada fase termina com algo que você usa de ponta a ponta no navegador (tela, regra, banco), não com uma camada pronta.
- **Regras de domínio isoladas e testadas primeiro (TDD).** Conflito de datas, saldo da **Reserva**, reconciliação do **Feed iCal** e visibilidade por **Papel** ficam em módulos puros, sem Next.js nem banco nas assinaturas, testados com Vitest. As telas só chamam esses módulos.
- **Um único ponto de autorização.** Toda leitura de dados passa por uma camada que conhece o **Papel** do **Usuário** e devolve só o que ele pode ver (Equipe nunca recebe valores nem contato de **Cliente**). Filtrar na tela não basta.
- **Dinheiro em centavos inteiros (BRL).** Datas de estadia como data simples `AAAA-MM-DD`, sem hora nem fuso. Um fuso configurável só serve para "hoje".
- **Intervalo meio aberto.** Uma **Reserva** ocupa `[entrada, saída)`: saída e entrada no mesmo dia não conflitam, igual ao iCal.

## Interface: ui-sdk e gráficos do shadcn

Fontes lidas em 2026-12-06: [ui-sdk.dev/docs](https://ui-sdk.dev/docs) e [shadcn chart](https://ui.shadcn.com/docs/components/base/chart).

**ui-sdk (componentes e comportamento):**

- Pacotes `@ui-sdk/react` e `@ui-sdk/core` (o core é peer dependency). Exige React 19 e `@types/react` 19.2.10 ou mais novo. A documentação está em **beta**: as APIs podem mudar.
- Sem provider obrigatório. Cada componente é importado do próprio caminho (`@ui-sdk/react/dialog`, `@ui-sdk/react/tabs`...), não existe import raiz. Os módulos já trazem `"use client"`, então podem ser renderizados direto de uma página de servidor; só os nossos componentes que guardam estado ou callbacks precisam da diretiva.
- Os componentes vêm **sem estilo**. Cada parte tem `data-slot` e expõe o estado em atributos (`data-*`, `aria-*`), então o estilo é nosso, com Tailwind e variantes de atributo. Com Tailwind, o CSS padrão opcional `@ui-sdk/core/web.css` é importado depois do Tailwind, numa camada (a ordem exata está na página de instalação).
- Cobre quase tudo que as telas pedem: Calendar, Date Picker, Dialog, Drawer, Combobox, Select, Tabs, Menu, Toast, Field, Input, Timeline, Tree, Pagination, Segmented Control, Progress, Rating, Meter.
- A documentação lida não cita shadcn/ui, e não há página dedicada ao Next.js: a integração com o App Router é inferida das páginas de instalação e de renderização no servidor.

**Gráficos (shadcn chart):** `ChartContainer`, `ChartTooltip` e `ChartLegend` sobre o **Recharts v3**, que o shadcn não encapsula. As cores vêm de variáveis CSS (`--chart-1`...) ligadas por `ChartConfig`. O `ChartContainer` exige altura mínima. Usado em: resultado por mês e por canal (Fase 4), nota ao longo do tempo e temas (Fase 6) e ocupação no calendário.

**Conferido na Fase 0 (2026-12-06):**

- `shadcn init` é necessário (cria `components.json`, `src/lib/utils.ts` e as variáveis de tema), e a CLI aceita `--base ui-sdk`, que gera os componentes do shadcn em cima do ui-sdk. Usamos essa base. O `shadcn add chart` instalou o Recharts 3.8.0 e os arquivos `chart.tsx` e `card.tsx`.
- Origem do `@ui-sdk/*`: o README oficial do repositório `vercel-labs/ui` traz o mesmo comando de instalação, o registro lista o mesmo repositório e a procedência (atestado SLSA) aponta para o workflow de release desse repositório. O `cn`, que a CLI do shadcn adicionou no lugar de clsx + tailwind-merge, é do mesmo mantenedor, com atestado.
- Next.js 16 com Cache Components ligado: leitura de banco é dinâmica e precisa de `await connection()` (rotas) ou de um limite `Suspense` (páginas), senão o build tenta pré-renderizar e falha.
- Contraste e teclado dos componentes sem estilo continuam por nossa conta; entram nas fases das telas.

## Fase 0 — Esqueleto e deploy

**Entrega:** uma tela vazia protegida servida de um container, com o banco num volume.

- Next.js (App Router) + TypeScript, Drizzle + better-sqlite3, SQLite em modo WAL, migrações aplicadas na subida do container.
- Tailwind, `@ui-sdk/react` + `@ui-sdk/core` e o componente `chart` do shadcn (Recharts v3), conforme a seção Interface, com uma tela de teste que renderiza um componente de cada.
- `Dockerfile` e `docker-compose.yml` de exemplo: um serviço, um volume (`/data`), variáveis por ambiente (URL pública, SMTP, segredo de sessão).
- Vitest configurado; um teste de fumaça no CI local.
- Antes de escrever código Next.js, ler a documentação versionada dentro do pacote instalado, em vez de confiar na memória.

**Pronto quando:** `docker compose up` sobe o app, o banco persiste depois de `down`/`up`.

## Fase 1 — Acesso (Usuários, Papéis, convites)

**Entrega:** primeiro acesso cria o Dono; o Dono convida Gestor e Equipe por link e e-mail.

- Login por e-mail e senha (hash forte), sessão por cookie, limite de tentativas.
- Convite por link com expiração, enviado por SMTP; recuperação de senha pelo mesmo caminho. Sem SMTP configurado, o app mostra o link do convite para o Dono copiar, para o deploy não travar.
- Matriz **Papel** × recurso numa única tabela de políticas (Dono, Gestor, Equipe) e a lista de **Imóveis** liberados por Equipe.
- Testes: tabela de políticas inteira (cada papel × cada recurso × ler/escrever).

**Pronto quando:** uma conta Equipe de teste não consegue ver valores nem por URL direta nem pela API.

**Conferido na Fase 1:** login, primeiro acesso, convite por link, recuperação de senha e gestão de usuários funcionando; conta Equipe recebe 403 em `/api/financeiro` e "não encontrado" em `/financeiro` e `/usuarios`. A lista de **Imóveis** liberados por Equipe entrou na Fase 2. Decisões: senha com scrypt (sem dependência), sessão guardada no banco com o hash do token, bloqueio de 15 min após 5 falhas por e-mail, convite vale 7 dias e recuperação 1 hora, e só existe um Dono (os convites criam Gestor ou Equipe).

## Fase 2 — Imóveis, calendário e Reservas (núcleo)

**Entrega:** o calendário que você pediu, com preços, bloqueios e reservas manuais.

- CRUD de **Imóvel** (nome, horários padrão de check-in e check-out, **Preço-base**).
- **Ajuste de preço** por data ou período, com estadia mínima opcional.
- **Bloqueio** com motivo livre.
- **Reserva** manual: imóvel, **Canal**, entrada, saída, número de hóspedes, **Valor bruto** (sugerido pelo preço do calendário, editável).
- Calendário mensal por imóvel e visão de vários imóveis lado a lado: reservas, bloqueios e preço por dia.
- Regra de conflito (módulo puro): nenhuma **Reserva** ou **Bloqueio** sobrepõe outra Reserva. A checagem e a gravação acontecem na mesma transação, porque o SQLite não tem restrição de exclusão.
- Estados Confirmada, Concluída (derivada da saída) e Cancelada.

**Testes primeiro:** sobreposição, saída e entrada no mesmo dia, reserva que cruza mês, bloqueio sobre reserva existente, cancelada liberando datas.

**Pronto quando:** você lança suas reservas atuais de um imóvel e o calendário bate com o do app da Airbnb.

**Conferido na Fase 2 (2026-12-06):** cadastro de imóveis, calendário mensal por imóvel e visão de todos lado a lado, reservas, bloqueios e ajustes de preço funcionando pela tela. Virada no mesmo dia aceita, sobreposição recusada com a data do conflito, aviso (sem bloquear) de estadia mínima. Equipe só vê os imóveis liberados pelo Dono e nenhum valor (nem no HTML). Decisões: bloqueios podem se sobrepor entre si; reserva sobre bloqueio é recusada; ajustes sobrepostos valem pelo mais recente; em bloqueio e ajuste a tela pede "primeira e última noite" e o banco guarda `[início, fim)`; canais iniciais Airbnb, Booking e Direto (a tela de canais vem com as finanças). Ainda sem editar uma reserva: por ora cancela-se e lança-se de novo.

## Fase 3 — Clientes, Desistência, Anotações e Modelos

**Entrega:** o histórico de quem se hospedou e o que foi combinado.

- **Cliente** opcional e leve (nome, contato, documento, observação, marca "não aceitar de novo"), ligado à **Reserva**; busca por nome ao criar a reserva, sem detecção automática de duplicados.
- **Desistência**: quem desistiu, quando, valor retido; a **Reserva** fica no histórico e libera as datas.
- **Anotações** datadas na **Reserva**.
- **Modelo de mensagem** por **Imóvel**, com campos da **Reserva** (nome, datas, horário), e botão de copiar o texto já preenchido.
- Equipe nunca vê contato nem documento do **Cliente** (política da Fase 1).

**Pronto quando:** uma reserva cancelada mostra quem desistiu e o valor retido, e o cliente marcado "não aceitar de novo" aparece com aviso ao criar nova reserva.

**Conferido na Fase 3 (2026-12-06):** clientes (cadastro, busca por nome sem acento, ficha com histórico), reserva com cliente existente ou novo criado na hora, aviso "não aceitar de novo" ao escolher o cliente, desistência (quem, data, valor retido) que libera as datas, anotações datadas com autor e modelos de mensagem por imóvel com botão de copiar. Telas novas: Clientes, Reserva (`/reservas/[id]`) e Modelos. Equipe vê só o nome do cliente: contato, documento, desistência, anotações e modelos nem chegam ao HTML. Decisões: campos dos modelos ficam em português (`{nome}`, `{entrada}`...) porque quem os escreve é o usuário; campo desconhecido avisa ao salvar e aparece como está na mensagem.

**Convenção de nomes (adotada nesta fase):** identificadores no código (funções, ações, variáveis, tipos, arquivos, tabelas e colunas) em inglês; textos da tela, URLs e o GLOSSARY em português. A migração `0004_english_names` renomeou o que já existia das fases 0 a 2; comentários e títulos de teste continuam em português.

**Regras de preço (2026-12-06):** além do **Preço-base** e dos **Ajustes de preço** por data, o **Imóvel** ganha **Regras de preço** por dia da semana (como o "Ajuste de fim de semana" do Airbnb, mas com checkboxes dos dias e preço fixo ou porcentagem de −90% a +500%). Mudam por vigência, "a partir de" uma data, valendo pela data em que a reserva é lançada (ver ADR 0004). O Ajuste de preço da data vence a regra; um dia da semana só está em uma regra por vez; sem estadia mínima na regra; o calendário não destaca as noites de regra.

**Ajuste de interface (2026-12-06), seguindo o fluxo de telas do desenho:** o **Calendário** é da conta toda (todos os imóveis, com filtro de vários imóveis), em **Quinzena** (uma linha por imóvel, preço da noite abaixo das faixas) ou **Mês** (semanas de segunda a domingo; com um imóvel só mostra o preço de cada noite). Reservas e bloqueios são faixas coloridas por canal; reserva abre o detalhe. Criar e editar abre em **painel lateral** (drawer): Nova reserva, Bloquear datas, imóvel, ajuste de preço, cliente, desistência, anotação, modelo, convite. **Reservas** ganhou lugar próprio (`/reservas`: próximas, passadas e canceladas) e a reserva só é lançada pelo painel "Nova reserva" (botão no Calendário e em Reservas). Ajustes de preço passaram para **Imóveis e preços**. Ainda fora desta fase, como no plano: Esta semana, Revisar iCal, Feedbacks, Itens.

**Ficha do imóvel e Fotos (2026-12-07):** cada **Imóvel** ganhou uma página (`/imoveis/[id]`) com o básico (tipo, endereço, capacidade, totais de quartos, camas e banheiros), **Comodidades** (lista pronta nas categorias do Airbnb mais acessibilidade, com itens próprios), textos, acessos e **Fotos** com capa e legenda (ADR 0005). "Copiar ficha" gera o texto completo, inclusive senhas e códigos, para colar numa IA externa; IA integrada ficou para depois. Cômodos não são cadastrados um a um. Só o Dono edita; Gestor e Equipe liberada veem tudo.

**Esteira (2026-12-07):** área nova (`/esteira`), uma **Esteira** por **Imóvel** em que cada **Reserva** é um cartão que o Dono ou o Gestor move entre **Etapas** (arrastando ou por botão). Etapas, **Tarefas** e o **Modelo de mensagem** de cada uma são editados só pelo Dono; há uma sugestão pronta para começar. Sem prazos nem movimento automático, sem cartões antes da reserva e sem acesso da Equipe. A tela mostra as reservas não canceladas com saída nos últimos 30 dias ou no futuro, mais as que já foram movidas e não encerradas.

## Fase 4 — Financeiro

**Entrega:** o livro de entradas e saídas com relatórios por imóvel, mês e canal. Ver [ADR 0003](adr/0003-caixa-com-taxa-da-plataforma-como-saida.md).

- **Lançamento**: data, valor, entrada ou saída, categoria, **Imóvel** opcional, **Reserva** opcional, observação.
- Categorias iniciais (limpeza, utensílios, manutenção, condomínio, impostos, serviços, taxa de plataforma, outros), editáveis pelo Dono.
- Atalho "recebi o repasse" na **Reserva**: cria a entrada líquida e a saída da **Taxa da plataforma** de uma vez.
- Saldo a receber da **Reserva** derivado dos lançamentos ligados a ela, descontando a taxa. Regra definida em módulo puro, com testes (repasse líquido + taxa = bruto fecha em zero; repasse parcial; desistência com valor retido).
- Relatórios: resultado por mês, por **Imóvel** e por **Canal** (bruto, taxa, líquido), despesas por categoria. Despesa sem imóvel aparece como "geral", sem rateio.
- Só o Dono acessa o financeiro.

**Pronto quando:** o resultado de um mês fechado que você já conhece bate com o relatório.

**Conferido na Fase 4 (2026-12-07):** livro de **Lançamentos** por mês e imóvel (criar, editar, remover), categorias de entrada e de saída editáveis pelo Dono, "recebi o repasse" e outros lançamentos na tela da **Reserva**, saldo a receber derivado, relatórios por mês, **Imóvel**, **Canal** e categoria (com gráficos) e a tela de canais que a Fase 2 deixou para cá, em Financeiro → Categorias e canais. Conferido no navegador com um banco de rascunho: repasse com taxa fecha em zero, desistência com devolução fecha em zero, e Gestor e Equipe recebem "não encontrado" em `/financeiro` e 403 em `/api/financeiro`. O "pronto quando" (bater com um mês fechado real) ainda depende de você lançar esse mês.

Decisões:

- A **Taxa da plataforma** é sempre o que o canal reteve antes de repassar. Ela soma na receita (bruto = repasse + taxa) e conta como saída, então o resultado é o que de fato entrou e saiu da conta (ADR 0003). Comissão cobrada depois, em fatura, não é tratada.
- **Devolução ao hóspede** é uma categoria própria: abate a receita (e o bruto do canal), reabre o saldo da reserva e não aparece nas despesas por categoria.
- Entradas têm categorias próprias, começando com "Aluguel" (a do repasse) e "Outras receitas". Toda entrada ligada à reserva abate o saldo; outras saídas ligadas a ela (limpeza) não.
- Numa desistência o saldo parte do valor retido, não do **Valor bruto**.
- Taxa e devolução exigem uma reserva. Com reserva, o imóvel do lançamento é o dela.
- Categorias do repasse, da taxa e da devolução podem ser renomeadas, não removidas. Categoria ou canal em uso não é removido.
- O **Gestor** vê só o saldo a receber na reserva, sem lançamentos nem relatórios.

## Fase 5 — Feed iCal (exportar e importar)

**Entrega:** fim do overbooking entre canais. Ver [ADR 0002](adr/0002-ical-importado-vira-reserva-incompleta.md).

- **Exportar:** uma URL pública por **Imóvel** com token aleatório (regenerável), só com datas ocupadas, sem dados de **Cliente**. Única rota pública do app; o resto exige login.
- **Importar:** URL do feed por **Imóvel** e por **Canal**, lida em intervalo regular por um agendador dentro do próprio processo (sem serviço extra no container).
- Reconciliação (módulo puro, testada com feeds reais anonimizados): evento novo cria **Reserva incompleta**; evento que sumiu vai para a fila "revisar"; evento que conflita com uma reserva já existente é marcado como conflito e nunca é descartado em silêncio.
- Tela "revisar": completar a reserva incompleta (cliente, valor), confirmar o desaparecimento como **Desistência** ou manter.
- Estado da última sincronização por feed, com erro visível quando a URL falha.

**Risco a verificar antes de começar:** confirmar com a documentação oficial de cada plataforma como o iCal funciona (Airbnb e Booking), quais campos o feed traz e com que frequência a plataforma lê o seu feed exportado. Faço isso como pesquisa curta no início da fase, não de memória.

**Pronto quando:** um feed real da Airbnb importa suas reservas e a Airbnb lê o seu feed exportado.

## Fase 6 — Feedbacks e Itens

**Entrega:** o "o que melhorar" e o inventário.

- **Feedback** da **Reserva**: nota, texto, **Temas** positivos ou negativos; lista de **Temas** editável.
- Painel por **Imóvel**: nota média no tempo, ranking de **Temas** negativos e positivos.
- **Item** por **Imóvel**: nome, quantidade, estado (bom, gasto, quebrado), nível mínimo, ligação opcional ao **Lançamento** da compra.
- **Lista de reposição**: itens abaixo do mínimo, por imóvel e geral.

**Pronto quando:** o painel de um imóvel mostra os três temas mais citados como negativos.

## Fase 7 — Endurecimento e documentação de deploy

- Backup consistente do SQLite (comando de backup online, não cópia do arquivo em uso) e da pasta de fotos, com script de restauração.
- Exportar e apagar os dados de um **Cliente** (LGPD).
- Cabeçalhos de segurança, cookies seguros, limites de taxa na rota pública do iCal.
- Documentação de deploy: `docker-compose` com Caddy (domínio e HTTPS automático), variáveis, backup agendado.
- Testes ponta a ponta (Playwright) dos fluxos principais: primeiro acesso, criar reserva, conflito, repasse, importar iCal, acesso de Equipe.

## Ordem e dependências

```
0 Esqueleto → 1 Acesso → 2 Núcleo (calendário/reservas)
                              ├→ 3 Clientes e mensagens
                              ├→ 4 Financeiro ──────────┐
                              ├→ 5 iCal (depende de 2; usa 3 e 4 ao completar)
                              └→ 6 Feedbacks e Itens (itens usam 4 se ligar compra)
                                                        → 7 Endurecimento
```

As fases 3, 4, 5 e 6 só dependem da 2 (e da 1), então podem andar em paralelo depois dela. A 5 só fica totalmente útil depois das 3 e 4, porque completar uma reserva incompleta pede cliente e valor.

## Fora da v1

Quartos ou unidades internas, previstos e recorrências no financeiro, competência, rateio automático de despesas, preço por canal e por temporada, conversa completa de mensagens, multi-moeda, multi-idioma, e qualquer integração por API das plataformas.
