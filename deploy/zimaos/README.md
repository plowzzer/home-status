# Instalar no ZimaOS

Este guia instala o app pelo painel do ZimaOS, usando o [`docker-compose.yml`](docker-compose.yml) desta pasta. Vale para ZimaBlade, ZimaBoard ou qualquer computador com ZimaOS, e o mesmo arquivo serve no CasaOS. A imagem é baixada pronta, não é preciso compilar nada.

## Antes de começar

- ZimaOS funcionando, com acesso à internet.
- O **IP do servidor** na sua rede (ex.: `192.168.0.10`). Vale a pena fixá-lo no roteador (reserva de DHCP), para o endereço não mudar.
- Um terminal no servidor: ligue o **modo desenvolvedor** nas configurações do ZimaOS e use o terminal web ou SSH (`ssh usuario@IP-DO-SERVIDOR`).

## 1. Criar a pasta de dados

O app roda sem privilégios de administrador (usuário `1000`). Se a pasta não existir com esse dono, ela é criada como `root` e o app não consegue gravar o banco. No terminal:

```bash
sudo mkdir -p /DATA/AppData/home-status/data
```

```bash
sudo chown -R 1000:1000 /DATA/AppData/home-status/data
```

## 2. Instalar pelo painel

1. Abra o painel do ZimaOS no navegador (`http://IP-DO-SERVIDOR`).
2. Clique no **+** acima dos apps e escolha **Install a customized app** (Instalar um app personalizado).
3. Clique em **Import** (Importar), abra a aba **Docker Compose**, cole o conteúdo inteiro do [`docker-compose.yml`](docker-compose.yml) e confirme.
4. Revise os campos preenchidos. Em **APP_URL**, troque `IP-DO-SERVIDOR` pelo IP real: `http://192.168.0.10:3000`.
5. Confira se o volume `/DATA/AppData/home-status/data` → `/data` veio preenchido.
6. Se a porta 3000 já estiver em uso, mude a porta publicada (ex.: `3010`) e use a mesma no `APP_URL` e na porta de abertura do app (**Web UI**).
7. Clique em **Install**.

Os nomes dos botões podem variar um pouco conforme a versão do ZimaOS.

## 3. Primeiro acesso

Abra `http://IP-DO-SERVIDOR:3000` e **crie logo a conta do Dono**: numa instalação nova, quem acessar primeiro fica com ela.

Para conferir se está tudo certo, `http://IP-DO-SERVIDOR:3000/api/saude` mostra o estado do banco.

## Variáveis

| Variável | Para quê |
| --- | --- |
| `APP_URL` | Endereço pelo qual você abre o app. Vai nos links de convite e de recuperação de senha. |
| `TZ` | Fuso usado para saber que dia é "hoje". |
| `SMTP_URL`, `SMTP_FROM` | Opcionais. Sem eles, o link de convite aparece na tela para você copiar. |

Para mudar uma variável depois, use o menu do app no painel → **Settings** (Configurações) e salve.

## Backup

Todos os dados ficam em `/DATA/AppData/home-status/data` (o banco e as fotos dos imóveis).

**Pela tela** (versões posteriores à 0.1.0): o Dono usa **Configurações → Backup** para baixar um arquivo com tudo e para importá-lo de volta. Guarde o arquivo fora do servidor: ele tem dados pessoais e códigos de acesso, sem criptografia.

**Pelo terminal:** pare o app antes de copiar, e copie a pasta inteira.

```bash
sudo docker stop home-status
sudo cp -a /DATA/AppData/home-status/data /DATA/AppData/home-status/backup-$(date +%F-%H%M%S)
sudo docker start home-status
```

Essa cópia fica no mesmo disco. Leve-a para outro computador ou disco de tempos em tempos.

Para restaurar, troque o nome pelo da sua cópia. Os dados atuais são renomeados, não apagados:

```bash
sudo docker stop home-status
sudo mv /DATA/AppData/home-status/data /DATA/AppData/home-status/antes-de-restaurar-$(date +%F-%H%M%S)
sudo cp -a /DATA/AppData/home-status/backup-AAAA-MM-DD-HHMMSS /DATA/AppData/home-status/data
sudo docker start home-status
```

## Atualizar

1. Faça um backup.
2. No painel, abra o menu do app → **Settings** (Configurações).
3. Troque a versão da imagem: de `latest` (ou do número atual) para o número da versão nova, por exemplo `ghcr.io/plowzzer/home-status:0.2.0`.
4. Salve. O ZimaOS baixa a imagem e recria o app, mantendo os dados.

As versões publicadas estão nos [pacotes do repositório](https://github.com/plowzzer/home-status/pkgs/container/home-status). O banco é atualizado sozinho na subida. Para voltar a uma versão anterior, restaure o backup feito antes de atualizar.

## Desinstalar

Se o ZimaOS perguntar se deve apagar também os dados do app, lembre que são as suas reservas e fotos. Faça um backup antes.

## Acesso fora de casa

Não abra a porta 3000 no roteador: por `http`, a senha trafega sem proteção. As opções são:

- **VPN** (Tailscale, por exemplo): instale no servidor e nos seus aparelhos, e use no `APP_URL` o endereço que a VPN der ao servidor.
- **Domínio com HTTPS**: um proxy na frente do app (ver a seção HTTPS do [README principal](../../README.md#https)). Só mude para `APP_URL=https://...` quando o HTTPS já funcionar, porque com ele o login não funciona por `http`.

## Problemas comuns

| Sintoma | O que fazer |
| --- | --- |
| O app reinicia sem parar | Veja `sudo docker logs home-status`. Se falar em permissão ou `unable to open database`, repita o passo 1 e reinicie o app. |
| Link de convite abre endereço errado | Corrija o `APP_URL`. |
| Login volta para a tela de entrada | O `APP_URL` começa com `https://` mas você está abrindo por `http://`. |
| Porta já em uso | Troque a porta publicada (passo 2). |
