# Evento do iCal importado vira Reserva incompleta

Cada evento novo de um **Feed iCal** importado cria uma **Reserva** Confirmada, no **Canal** daquela URL, marcada como incompleta até você informar cliente e valor. Se o evento some do feed, a Reserva vai para uma fila de revisão e não é cancelada sozinha.

Considerado e descartado: importar como **Bloqueio** separado. Isso deixaria a mesma estadia existindo duas vezes (bloqueio e reserva digitada) e o financeiro por canal não fecharia. Também descartado: remover em silêncio o que some do feed, porque esconde cancelamentos reais.

Isso foge do "controle 100% manual" do pedido original. É a única integração da v1, aceita porque evita overbooking entre Airbnb e Booking.
