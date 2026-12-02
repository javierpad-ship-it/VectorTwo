import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";

/**
 * «Migración del prototipo (una vez)» (ficha E1c «Láminas desde Vector2», §4.2). Mientras el frontend rehace la pantalla para el archivo de
 * decisiones, solo explica el orden: el servidor ya importa «solo decisiones» (`POST /api/mesa/importar/previsualizar` e `/api/mesa/importar`).
 */
export function Importador() {
  return (
    <Card titulo="Migración del prototipo (una vez)" descripcion="Importa solo las decisiones del prototipo: las láminas salen de Vector2.">
      <Alert tono="info">
        Primero crea las láminas desde Vector2 (pestaña Láminas de la mesa) y recalcula Claudio. La pantalla para subir el archivo de decisiones llega en la próxima entrega.
      </Alert>
    </Card>
  );
}
