# Fotos em arquivos ao lado do banco

Os arquivos das **Fotos** ficam numa pasta `photos` ao lado do banco SQLite (no Docker, `/data/photos`); o banco guarda só o nome do arquivo, o tipo e a legenda. Assim o deploy continua com um serviço e um volume, sem armazenamento externo.

Considerado e descartado: gravar a imagem dentro do SQLite (o banco cresceria rápido e cada backup copiaria todas as fotos) e um serviço de armazenamento de objetos (mais um serviço para quem hospeda).

Consequência: **o backup precisa copiar o banco e a pasta de fotos**. Copiar só o `app.db` perde as imagens.
