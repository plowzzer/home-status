# Gestão de Imóveis de Temporada

Sistema self-hosted para quem aluga imóveis por temporada em vários canais (Airbnb, Booking, aluguel direto) e precisa controlar reservas, clientes, feedbacks e finanças num só lugar, inclusive o que acontece fora das plataformas.

## Language

### Imóveis e calendário

**Imóvel**:
A unidade alugável do sistema: sempre a propriedade inteira, nunca partes dela.
_Avoid_: Propriedade, unidade, anúncio, listing, quarto

**Ficha do imóvel**:
Tudo que se sabe sobre um **Imóvel** para responder uma pergunta sobre ele: capacidade e totais de cômodos e camas, **Comodidades**, textos (guia da casa, regras, chegada, região), acessos (senha do Wi-Fi, códigos) e **Fotos**.
_Avoid_: Anúncio, descrição, cadastro completo

**Comodidade**:
Algo que um **Imóvel** oferece a quem se hospeda, marcado como tem, não tem ou não informado, com observação opcional. Vem de uma lista pronta ou é acrescentada pelo **Usuário**. Não tem quantidade nem estado: isso é o **Item**.
_Avoid_: Amenidade, recurso

**Foto**:
Imagem de um **Imóvel**, com legenda opcional. Uma delas é a capa.
_Avoid_: Imagem, anexo

**ID do anúncio**:
O número que um **Canal** dá ao anúncio de um **Imóvel** (no Airbnb, o que aparece depois de `/rooms/`). Um por Canal, opcional.
_Avoid_: Listing id, código do imóvel

**Preço-base**:
O valor da noite de um **Imóvel** quando nenhum **Ajuste de preço** nem **Regra de preço** se aplica.
_Avoid_: Tarifa, diária padrão

**Ajuste de preço**:
Um valor de noite diferente do **Preço-base** para uma data ou período, com estadia mínima opcional. Vence a **Regra de preço** por inteiro.
_Avoid_: Temporada, override

**Regra de preço**:
O valor da noite de um **Imóvel** para certos dias da semana (o dia em que a noite começa), em preço fixo ou em porcentagem a mais ou a menos sobre o **Preço-base**. Um dia da semana tem no máximo uma regra por vez, e ela muda por vigência: vale a partir de uma data, para as reservas lançadas dali em diante.
_Avoid_: Tarifa de fim de semana, temporada

**Bloqueio**:
Período em que o **Imóvel** não aceita **Reserva**, com um motivo em texto livre e sem valor financeiro.
_Avoid_: Trava, indisponibilidade

**Feed iCal**:
O calendário de um **Imóvel** trocado com um **Canal**: importado (traz as ocupações do Canal) ou exportado (publica as do sistema).
_Avoid_: Sincronização, integração

### Reservas e clientes

**Canal**:
A origem de uma reserva: uma plataforma (Airbnb, Booking) ou aluguel direto/pessoal. Pode ser desativado no sistema ou desligado em um **Imóvel**; as reservas já lançadas continuam com ele.
_Avoid_: Plataforma, fonte, origem

**Reserva**:
A ocupação de um **Imóvel** por noites inteiras, da data de entrada à de saída, vinda de um **Canal**. Está Confirmada, Concluída ou Cancelada.
_Avoid_: Aluguel, booking, estadia

**Código da reserva**:
O identificador que o **Canal** dá a uma **Reserva** (no Airbnb, começa com HM). Opcional, e não se repete entre as reservas não canceladas do mesmo Canal.
_Avoid_: ID externo, número do pedido

**Reserva incompleta**:
**Reserva** criada por um **Feed iCal** importado, que traz só as datas e fica marcada até você informar cliente e valor. Se o evento some do feed, ela vai para revisão em vez de ser cancelada sozinha.
_Avoid_: Reserva provisória, pendente

**Desistência**:
O cancelamento de uma **Reserva**, que registra quem desistiu (hóspede, anfitrião ou plataforma), quando, e o valor retido, se houver. A **Reserva** permanece no histórico e libera as datas.
_Avoid_: Cancelamento (como conceito separado), no-show

**Cliente**:
Pessoa que aluga, e em geral também se hospeda: o titular da **Reserva**. Tem nome e, se quiser, os dados para contato, contrato e relacionamento, além de uma marca de "não aceitar de novo". Uma **Reserva** pode existir sem **Cliente**.
_Avoid_: Hóspede, contato

**Acompanhante**:
Pessoa que se hospeda numa **Reserva** sem ser o **Cliente** dela: nome e, se quiser, documento e nascimento. Existe só naquela Reserva; quem volta é anotado de novo, mesmo que copiado da estadia anterior.
_Avoid_: Dependente, convidado, hóspede

**Lista de hóspedes**:
Quem vai se hospedar numa **Reserva**: o **Cliente** (a menos que só tenha alugado) e os **Acompanhantes**, com documentos e o carro, para enviar à portaria. O número de hóspedes da Reserva nunca é menor que o de pessoas na lista.
_Avoid_: Lista de convidados, rooming list

**Anotação**:
Texto datado numa **Reserva**, com o que foi combinado com o **Cliente**.
_Avoid_: Mensagem, conversa

**Modelo de mensagem**:
Texto pronto de um **Imóvel**, preenchido com dados da **Reserva**, para você copiar e colar na plataforma.
_Avoid_: Template, resposta rápida

### Esteira

**Esteira**:
O fluxo de um **Imóvel** por onde cada **Reserva** passa, da hora em que é lançada até não restar nada a fazer. Cada **Imóvel** tem a sua, com as próprias **Etapas**.
_Avoid_: Kanban, funil, pipeline, quadro

**Etapa**:
Um passo da **Esteira**, com **Tarefas** e, se quiser, um **Modelo de mensagem**. A **Reserva** muda de Etapa quando alguém a move, e pode andar com Tarefas por marcar.
_Avoid_: Coluna, status, fase

**Tarefa**:
Algo a fazer numa **Etapa**, marcado como feito em cada **Reserva**.
_Avoid_: Checklist, item, to-do

### Feedback

**Feedback**:
A avaliação de uma **Reserva**: nota geral, texto e **Temas** marcados.
_Avoid_: Avaliação, review

**Tema**:
Um assunto avaliável (limpeza, localização, cama...) marcado num **Feedback** como positivo ou negativo.
_Avoid_: Tag, categoria

### Itens

**Item**:
Algo que existe num **Imóvel**, com quantidade, estado e nível mínimo.
_Avoid_: Utensílio, bem, estoque

**Lista de reposição**:
Os **Itens** de um **Imóvel** abaixo do nível mínimo.
_Avoid_: Lista de compras

### Finanças

**Lançamento**:
Uma entrada ou saída de dinheiro, contada na data em que o dinheiro entra ou sai. Pode ou não estar ligada a um **Imóvel** e a uma **Reserva**.
_Avoid_: Transação, despesa, receita (como entidades separadas)

**Valor bruto**:
O total da **Reserva** antes da **Taxa da plataforma**.
_Avoid_: Valor total

**Parcela**:
Uma parte do **Valor bruto** de uma **Reserva** com data de vencimento, para o que foi combinado em pagamentos mensais. Está paga, a vencer ou atrasada.
_Avoid_: Mensalidade, aluguel do mês, prestação

**Recebimento à parte**:
Dinheiro que o **Cliente** paga além do **Valor bruto** (luz, água, limpeza). Aparece na **Reserva**, mas não abate o **Saldo a receber**.
_Avoid_: Taxa extra, adicional

**Taxa da plataforma**:
A saída ligada a uma **Reserva** que representa o que o **Canal** reteve antes de repassar. O repasse líquido entra como outro **Lançamento**, e o bruto recebido é a soma dos dois.
_Avoid_: Comissão

**Devolução ao hóspede**:
A saída ligada a uma **Reserva** com o dinheiro que voltou para o **Cliente**. Abate a receita em vez de contar como despesa.
_Avoid_: Reembolso, estorno

**Saldo a receber**:
Quanto falta entrar de uma **Reserva**: o **Valor bruto** (numa **Desistência**, o valor retido) menos as entradas (fora os **Recebimentos à parte**) e a **Taxa da plataforma**, mais as devoluções. Negativo quer dizer que veio a mais.
_Avoid_: Pendência, dívida

### Acesso

**Usuário**:
Pessoa com login no sistema, com um **Papel**. Muda o próprio e-mail e senha na tela **Minha conta**.
_Avoid_: Conta (fora do nome dessa tela), membro

**Papel**:
O nível de acesso de um **Usuário**: Dono (tudo), Gestor (opera reservas e vê valores, sem financeiro nem usuários) ou Equipe (só calendário e dados operacionais dos **Imóveis** liberados, incluindo a **Lista de hóspedes** com documentos; sem valores, contato nem os demais dados de **Cliente**).
_Avoid_: Permissão, perfil, role

**Conexão do Claude**:
Autorização que o **Dono** dá ao Claude para ler, ou ler e gravar, os dados do sistema. O Dono pode desfazê-la a qualquer momento.
_Avoid_: Integração, chave de API, token

**Backup**:
Um arquivo com todas as informações do sistema, **Fotos** inclusive, que o Dono exporta e pode importar para substituir tudo.
_Avoid_: Dump, exportação

## Relationships

- Um **Imóvel** tem uma **Ficha do imóvel**, com muitas **Comodidades** e **Fotos**
- Um **Imóvel** tem muitas **Reservas**, **Bloqueios**, **Ajustes de preço**, **Regras de preço**, **Itens** e **Modelos de mensagem**
- Uma **Reserva** vem de exatamente um **Canal**, pertence a um **Imóvel** e pode ter um **Cliente**
- Uma **Reserva** tem muitos **Acompanhantes**, muitas **Anotações** e no máximo um **Feedback**
- Uma **Reserva** pode virar uma **Desistência**
- Uma **Reserva** pode ter muitas **Parcelas**
- Um **Imóvel** tem uma **Esteira** de muitas **Etapas**, cada uma com muitas **Tarefas**
- Uma **Reserva** está em uma **Etapa** por vez, até ser encerrada
- Um **Feedback** tem muitos **Temas**
- Um **Lançamento** pode se ligar a um **Imóvel** e a uma **Reserva**
- Um **Usuário** tem um **Papel** e, se for Equipe, acessa só alguns **Imóveis**
