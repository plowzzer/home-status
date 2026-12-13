# Gestão de Imóveis

Gestor de aluguéis por temporada (Airbnb, Booking, diretos e outros) para rodar no seu próprio servidor, com SQLite. Termos em [GLOSSARY.md](GLOSSARY.md), decisões em [docs/adr](docs/adr) e plano em [docs/PLANO-V1.md](docs/PLANO-V1.md).

## Instalar no seu servidor

No ZimaOS (ou CasaOS), siga o [guia do ZimaOS](deploy/zimaos/README.md).

Precisa de Docker com Compose. A imagem publicada vale para amd64 e arm64.

```bash
mkdir home-status && cd home-status
curl -fsSLO https://raw.githubusercontent.com/plowzzer/home-status/main/docker-compose.yml
curl -fsSL -o .env https://raw.githubusercontent.com/plowzzer/home-status/main/.env.example
# ajuste o .env (APP_BIND e APP_URL, ver abaixo)
docker compose up -d
```

Abra o app e **crie logo a conta do Dono**: numa instalação nova, quem acessar primeiro fica com ela.

Por padrão o app só responde no próprio servidor (`http://localhost:3000`). Conforme o caso, no `.env`:

- **Rede local, sem proxy:** `APP_BIND=0.0.0.0` e `APP_URL=http://IP-DO-SERVIDOR:3000` (os links de convite usam esse endereço).
- **Internet:** mantenha `APP_BIND=127.0.0.1` e siga a seção HTTPS. Para criar o Dono antes de o proxy existir, use um túnel (`ssh -L 3000:localhost:3000 usuario@servidor`) e abra `http://localhost:3000`.

Para compilar a partir do código em vez de baixar a imagem:

```bash
git clone https://github.com/plowzzer/home-status.git && cd home-status
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

Um serviço, um volume (`dados`, montado em `/data`, onde ficam `app.db` e as fotos dos imóveis em `photos/`). Se a porta 3000 estiver ocupada, defina `APP_PORT` no `.env`. `GET /api/saude` responde o estado do banco.

### HTTPS

Fora da sua rede local, coloque o app atrás de um proxy com HTTPS e, só quando ele estiver funcionando, mude para `APP_URL=https://...` e rode `docker compose up -d`. Com [Caddy](https://caddyserver.com), o `Caddyfile` é:

```
imoveis.seudominio.com {
    reverse_proxy localhost:3000
}
```

### Backup e restauração

**Pela tela:** o Dono usa **Configurações → Backup** para exportar um `.tar.gz` com todas as informações (`app.db` e `photos/`) e para importar um deles. Importar substitui tudo, inclusive usuários e senhas, e derruba as sessões; antes, os dados atuais são guardados em `/data/antes-de-importar.tar.gz` (a importação seguinte sobrescreve essa cópia). Backups de versões anteriores são atualizados na importação; de versões mais novas, recusados. O arquivo tem dados pessoais e os códigos de acesso dos imóveis, sem criptografia.

**Pelo servidor:** o backup é a pasta `/data` inteira (banco e fotos, ver [ADR 0005](docs/adr/0005-fotos-em-arquivos-ao-lado-do-banco.md)). Copie sempre a pasta toda (parte dos dados fica em `app.db-wal`, não só em `app.db`) e pare o app antes, para o banco não ser lido no meio de uma gravação:

```bash
docker compose stop
docker compose cp app:/data ./backup-$(date +%F-%H%M%S)
docker compose start
```

Para restaurar (apaga os dados atuais; troque o nome pelo da pasta do seu backup):

```bash
docker compose stop
docker compose run --rm --no-deps -u root -v "$PWD/backup-AAAA-MM-DD-HHMMSS:/backup:ro" app sh -c 'test -f /backup/app.db && rm -rf /data/* && cp -a /backup/. /data/ && chown -R node:node /data'
docker compose start
```

### Atualizar

Faça um backup e depois:

```bash
docker compose pull
docker compose up -d
```

Quem compilou do código usa `git pull` e repete o comando com os dois arquivos `-f` da instalação. Para escolher quando mudar de versão, fixe `APP_VERSION` no `.env` (ex.: `0.1.0`).

As migrações do banco são aplicadas sozinhas na subida. Voltar para uma versão anterior depois de uma migração pede a restauração do backup.

## Acesso e papéis

No primeiro acesso o app pede para criar a conta do **Dono**. Depois, em **Configurações → Usuários**, o Dono convida Gestor e Equipe por link (7 dias). Com `SMTP_URL` configurado o convite também vai por e-mail; sem ele, o link aparece na tela para o Dono copiar. Quem esquece a senha pede um link em "Esqueci minha senha" ou o Dono gera um na lista de usuários. Cada pessoa troca o próprio e-mail e senha em **Minha conta** (clicando no nome, no menu), e o Dono pode pedir que outra troque a senha: até trocar, ela não acessa o resto do app.

O que cada **Papel** vê está numa tabela só, em `src/lib/access/policies.ts` (com teste de cada papel × recurso). Recurso novo sem linha nessa tabela fica negado para todos.

## Claude (MCP)

O Claude pode ler e atualizar o sistema por um servidor MCP em `APP_URL/mcp`. Só o Dono conecta, e na tela de autorização escolhe:

- **Só ler:** imóveis, fichas (inclusive Wi-Fi e fechadura), calendário, preços, reservas com o nome do hóspede, anotações, esteira e modelos de mensagem. Contatos, documentos, carro e valores de reserva ou do financeiro não saem por aqui. Texto livre (ficha, anotações, modelos) vai como foi escrito.
- **Ler e gravar:** cria e altera imóveis, fichas, reservas, bloqueios, preços, clientes, hóspedes, lançamentos, modelos e esteira. Não apaga, não registra desistência e não mexe em usuários, canais, fotos nem backup.

Para conectar:

- **claude.ai, celular e Desktop:** o app precisa estar na internet com HTTPS e `APP_URL` com esse endereço. No Claude, **Configurações → Conectores → Adicionar conector personalizado** e cole `https://seu-endereco/mcp`.
- **Claude Code:** `claude mcp add --transport http imoveis https://seu-endereco/mcp` e depois `/mcp` para autorizar.

As conexões aparecem em **Configurações → Claude**, onde se desconecta. Trocar ou redefinir a senha, e importar um backup, desconectam. Um proxy ou firewall na frente do app precisa deixar passar os servidores da Anthropic em `/mcp`, `/oauth/` e `/.well-known/`.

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
