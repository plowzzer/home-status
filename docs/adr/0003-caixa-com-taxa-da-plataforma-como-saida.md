# Regime de caixa, com a taxa da plataforma como saída separada

O financeiro é um livro de **Lançamentos** realizados, contados na data em que o dinheiro entra ou sai. A **Reserva** guarda o **Valor bruto**. O repasse líquido do **Canal** entra como um Lançamento de entrada e a **Taxa da plataforma** como um Lançamento de saída ligado à Reserva. Não há lançamentos previstos nem recorrência.

Considerado e descartado: competência (receita no mês da estadia) e só o valor líquido. A competência exigiria estado de pagamento e projeção. O líquido sozinho esconde o custo de cada Canal, e comparar Airbnb, Booking e direto é um dos motivos do sistema.

O saldo a receber de uma Reserva é derivado dos Lançamentos ligados a ela, sem estado próprio.

Como a taxa é retida antes do repasse, ela nunca passa pela conta: somar entradas e subtrair saídas a descontaria duas vezes. Os totais e relatórios contam a taxa dos dois lados, na receita (repasse + taxa) e nas saídas, e o resultado fica igual ao que de fato entrou menos o que saiu. A devolução ao hóspede faz o contrário de uma entrada: abate a receita. Comissão cobrada depois, em fatura, fica fora desse modelo.
