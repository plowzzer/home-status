# Parcela é uma agenda de recebimento, sem estado próprio

Um contrato de vários meses é uma **Reserva** só. As **Parcelas** dizem quanto vence em que data, e o **Valor bruto** é a soma delas. Nenhuma Parcela guarda "paga": o que já entrou na Reserva quita da mais antiga em diante, e a situação (paga, a vencer, atrasada) é calculada na hora. O [ADR 0003](0003-caixa-com-taxa-da-plataforma-como-saida.md) continua valendo: o financeiro só tem **Lançamentos** realizados, e Parcela não entra em total nem em relatório.

Considerado e descartado: ligar cada Lançamento a uma Parcela. Permitiria pagar um mês adiantado deixando outro em aberto, mas obrigaria a escolher a Parcela em todo pagamento e a tratar à parte o pagamento parcial ou de dois meses juntos. Também descartado: uma Reserva por mês, que partiria a estadia em pedaços no calendário, na Esteira e na Lista de hóspedes.

Consequência: um pagamento sempre abate o mês mais antigo em aberto, mesmo que a intenção fosse outra. Dinheiro que não é aluguel (luz, água, limpeza) entra como **Recebimento à parte**, que fica fora do saldo e, portanto, não quita Parcela.
