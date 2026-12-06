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

## Rodar com Docker

```bash
cp .env.example .env   # ajuste os valores
docker compose up -d --build
```

Um serviço, um volume (`dados`, montado em `/data`, onde fica `app.db`). Se a porta 3000 estiver ocupada, defina `APP_PORT` no `.env`. `GET /api/saude` responde o estado do banco.
