# Gestão de Imóveis

Gestor de aluguéis por temporada (Airbnb, Booking, diretos e outros) para rodar no seu próprio servidor, com SQLite. Termos em [GLOSSARY.md](GLOSSARY.md), decisões em [docs/adr](docs/adr) e plano em [docs/PLANO-V1.md](docs/PLANO-V1.md).

## Instalar no seu servidor

Precisa de Docker com Compose. A imagem publicada vale para amd64 e arm64.

```bash
mkdir home-status && cd home-status
curl -fsSLO https://raw.githubusercontent.com/plowzzer/home-status/main/docker-compose.yml
curl -fsSL -o .env https://raw.githubusercontent.com/plowzzer/home-status/main/.env.example
# ajuste o .env (principalmente APP_URL)
docker compose up -d
```

Abra o endereço do app e **crie logo a conta do Dono**: numa instalação nova, quem acessar primeiro fica com ela. Só exponha o app à internet depois disso.

Para compilar a partir do código em vez de baixar a imagem:

```bash
git clone https://github.com/plowzzer/home-status.git && cd home-status
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

Um serviço, um volume (`dados`, montado em `/data`, onde ficam `app.db` e as fotos dos imóveis em `photos/`). Se a porta 3000 estiver ocupada, defina `APP_PORT` no `.env`. `GET /api/saude` responde o estado do banco.

### HTTPS

Fora da sua rede local, coloque o app atrás de um proxy com HTTPS e use `APP_URL=https://...`. Com [Caddy](https://caddyserver.com), o `Caddyfile` é:

```
imoveis.seudominio.com {
    reverse_proxy localhost:3000
}
```

### Backup e restauração

O backup é a pasta `/data` inteira (banco e fotos, ver [ADR 0005](docs/adr/0005-fotos-em-arquivos-ao-lado-do-banco.md)). Pare o app antes de copiar, para o banco não ser lido no meio de uma gravação:

```bash
docker compose stop
docker compose cp app:/data ./backup-$(date +%F)
docker compose start
```

Para restaurar (apaga os dados atuais; troque a data pela do seu backup):

```bash
docker compose stop
docker compose run --rm --no-deps -u root -v "$PWD/backup-AAAA-MM-DD:/backup:ro" app sh -c 'test -f /backup/app.db && rm -rf /data/* && cp -a /backup/. /data/ && chown -R node:node /data'
docker compose start
```

### Atualizar

Faça um backup e depois:

```bash
docker compose pull
docker compose up -d
```

As migrações do banco são aplicadas sozinhas na subida. Voltar para uma versão anterior depois de uma migração pede a restauração do backup.

## Acesso e papéis

No primeiro acesso o app pede para criar a conta do **Dono**. Depois, em **Configurações → Usuários**, o Dono convida Gestor e Equipe por link (7 dias). Com `SMTP_URL` configurado o convite também vai por e-mail; sem ele, o link aparece na tela para o Dono copiar. Quem esquece a senha pede um link em "Esqueci minha senha" ou o Dono gera um na lista de usuários.

O que cada **Papel** vê está numa tabela só, em `src/lib/access/policies.ts` (com teste de cada papel × recurso). Recurso novo sem linha nessa tabela fica negado para todos.

## Desenvolvimento

```bash
pnpm install      # Node 24
pnpm dev          # http://localhost:3000 (o banco fica em ./data/app.db)
pnpm test         # Vitest
pnpm typecheck    # num clone novo, rode antes: pnpm exec next typegen
pnpm lint
```

Depois de mudar `src/db/schema.ts`, gere a migração com `pnpm db:generate`. As migrações são aplicadas sozinhas na subida do servidor.

**Idioma:** nomes no código (funções, variáveis, tipos, arquivos, tabelas e colunas) em inglês; textos da tela, URLs e o glossário em português. O GLOSSARY traz o termo do domínio; no código use o equivalente em inglês (Reserva = `reservation`, Imóvel = `property`, Cliente = `customer`, Desistência = `cancellation`).

## Licença

[GNU AGPL v3.0](LICENSE). Você pode instalar, usar e modificar, inclusive no seu negócio. Se distribuir uma versão modificada, ou oferecê-la pela rede a outras pessoas, precisa disponibilizar o código dela sob a mesma licença.
