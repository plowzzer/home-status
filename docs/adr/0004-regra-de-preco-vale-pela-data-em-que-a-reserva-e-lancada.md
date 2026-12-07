# Regra de preço muda por vigência, pela data em que a reserva é lançada

A **Regra de preço** (valor da noite por dia da semana) guarda versões, cada uma com uma data "a partir de". O preço de uma noite usa a versão vigente no dia em que a **Reserva** é lançada, não a vigente na noite em si. O calendário mostra o preço que valeria para uma reserva lançada hoje, e o **Valor bruto** de reservas já lançadas não muda.

Considerado e descartado: vigência pela noite (as noites a partir da data usam o valor novo, qualquer que seja o dia em que a reserva é lançada). Seria mais previsível para quem olha o calendário, mas não é o que o dono pediu ("a partir daquele dia, os novos pedidos mudam o valor") nem o que o Airbnb faz ao mudar o preço. Também descartado: uma regra sem histórico, que reescreveria o preço mostrado no passado.

Consequência: o preço de uma noite depende do dia em que se consulta. Mudar a regra com data futura altera o calendário só quando essa data chega.
