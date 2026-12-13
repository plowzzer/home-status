# O Claude conecta por MCP, autorizado pelo próprio app

O claude.ai e o celular só aceitam servidores MCP remotos com OAuth, então o app é ao mesmo tempo o servidor MCP (`/mcp`) e o servidor de autorização, sem depender de um serviço de identidade externo (ele roda no servidor de quem instala). Não guardamos cadastro de clientes: o código de autorização só é entregue nos endereços do Claude ou no próprio computador, e só é trocado com PKCE. Também não buscamos documentos de cliente por URL (CIMD), para o servidor não fazer requisições a endereços vindos de fora.

A permissão é escolhida na hora de autorizar (só ler, ou ler e gravar). A leitura é uma lista fechada de campos montada para o MCP, sem contato, documento ou dinheiro, porque o que o Claude lê sai do servidor. A gravação usa os mesmos serviços das telas e não tem como apagar.

Uma chave fixa copiada na configuração seria mais simples, mas não funciona no claude.ai nem no celular.
