// Descarta respuestas tardías: solo la última petición iniciada puede actualizar la pantalla (evita que una respuesta lenta pise a otra más reciente).
export class Latest {
  private ticket = 0;

  next(): number {
    return ++this.ticket;
  }

  isCurrent(ticket: number): boolean {
    return ticket === this.ticket;
  }
}
