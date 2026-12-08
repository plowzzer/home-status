# Gestão de Imóveis

Gestor de aluguéis por temporada (Airbnb, Booking, diretos e outros) para rodar no seu próprio servidor, com SQLite. Termos em [GLOSSARY.md](GLOSSARY.md), decisões em [docs/adr](docs/adr) e plano em [docs/PLANO-V1.md](docs/PLANO-V1.md).

## Desenvolvimento

```bash
pnpm install
pnpm dev          # http://localhost:3000 (o banco fica em ./data/app.db)
pnpm test         # Vitest
pnpm typecheck
pnpm lint
```

Depois de mudar `src/db/schema.ts`, gere a migração com `pnpm db:generate`. As migrações são aplicadas sozinhas na subida do servidor.

**Idioma:** nomes no código (funções, variáveis, tipos, arquivos, tabelas e colunas) em inglês; textos da tela, URLs e o glossário em português. O GLOSSARY traz o termo do domínio; no código use o equivalente em inglês (Reserva = `reservation`, Imóvel = `property`, Cliente = `customer`, Desistência = `cancellation`).

## Rodar com Docker

```bash
cp .env.example .env   # ajuste os valores
docker compose up -d --build
```

Um serviço, um volume (`dados`, montado em `/data`, onde ficam `app.db` e as fotos dos imóveis em `photos/`; o backup precisa dos dois, ver [ADR 0005](docs/adr/0005-fotos-em-arquivos-ao-lado-do-banco.md)). Se a porta 3000 estiver ocupada, defina `APP_PORT` no `.env`. `GET /api/saude` responde o estado do banco.

## Acesso e papéis

No primeiro acesso o app pede para criar a conta do **Dono**. Depois, em **Configurações → Usuários**, o Dono convida Gestor e Equipe por link (7 dias). Com `SMTP_URL` configurado o convite também vai por e-mail; sem ele, o link aparece na tela para o Dono copiar. Quem esquece a senha pede um link em "Esqueci minha senha" ou o Dono gera um na lista de usuários.

O que cada **Papel** vê está numa tabela só, em `src/lib/access/policies.ts` (com teste de cada papel × recurso). Recurso novo sem linha nessa tabela fica negado para todos.
