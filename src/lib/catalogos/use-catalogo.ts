"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api, codigoDeError, ErrorApi } from "@/lib/api-client";
import { mensajeError } from "@/lib/formato";
import { CATALOGOS, type ClaveCatalogo, type DatosCatalogo } from "./cache-catalogos";
import { decidirMontaje, derivarEstadoCatalogo, faltaEntrada, type FalloCatalogo, type Montaje } from "./estado-catalogo";
import { useDuenoCatalogos } from "./contexto";
import { cacheCatalogos } from "./instancia";

export type OpcionesCatalogo = {
  /** Pantallas dueñas del catálogo (Árbol, Catálogos): al montar siempre va a la red, aunque lo guardado esté fresco. */
  revalidarAlMontar?: boolean;
};

export type EstadoCatalogo<K extends ClaveCatalogo> = {
  datos: DatosCatalogo[K] | null;
  /** Sin datos de esta clave y con una lectura en curso (o sin la primera terminada), o con un `recargar()` en curso. */
  cargando: boolean;
  /** Con datos y releyendo. */
  actualizando: boolean;
  /** Los datos salen de una lectura terminada en esta visita o estaban dentro de su frescura (y no vencidos) al montar. */
  alDia: boolean;
  error: string | null;
  codigo: string | null;
  setError: (m: string | null) => void;
  /** Siempre a la red (`forzar`); actualiza la caché. Si falla, el error se muestra aunque haya datos. */
  recargar: () => Promise<void>;
};

/** El reloj, fuera del componente: la edad solo se juzga una vez por montaje y por clave (§3.3.2). */
const reloj = () => Date.now();
const sinInstantanea = () => undefined;

/**
 * Lecturas en curso de un gancho, como almacén externo: el efecto que pide lo actualiza y el gancho lo lee con `useSyncExternalStore`
 * (así no hay `setState` síncrono en los efectos).
 */
function crearVuelos() {
  const porLlave = new Map<string, number>();
  let explicitas = 0;
  const avisos = new Set<() => void>();
  const avisar = () => {
    for (const a of [...avisos]) a();
  };
  return {
    iniciar(llave: string, explicita: boolean): () => void {
      porLlave.set(llave, (porLlave.get(llave) ?? 0) + 1);
      if (explicita) explicitas++;
      avisar();
      let hecho = false;
      return () => {
        if (hecho) return;
        hecho = true;
        const n = (porLlave.get(llave) ?? 1) - 1;
        if (n <= 0) porLlave.delete(llave);
        else porLlave.set(llave, n);
        if (explicita) explicitas--;
        avisar();
      };
    },
    enCurso: (llave: string | null) => (llave === null ? 0 : (porLlave.get(llave) ?? 0)),
    explicitas: () => explicitas,
    suscribir(aviso: () => void) {
      avisos.add(aviso);
      return () => {
        avisos.delete(aviso);
      };
    },
  };
}

/**
 * Un catálogo de maestros de la lista cerrada (`CATALOGOS`), con la caché de la pestaña (ficha UX 6, §3.3.2). Misma forma que
 * `useLectura` más `actualizando` y `alDia`. Con `clave = null` no lee nada.
 *
 * - Lee lo guardado con `useSyncExternalStore` sobre `instantanea` (sin reloj): en el servidor y en la hidratación no hay nada guardado,
 *   y tras una navegación suave lo guardado sale en el primer pintado.
 * - Al montar (y al cambiar de clave o de dueño) decide una vez la edad: pasada la máxima, ignora lo guardado y pide con `forzar`.
 * - Un efecto pide al montar; otro (el `falta` de `use-mis-combinaciones.ts`) vuelve a pedir si con la pantalla montada la entrada
 *   desaparece (vaciar, borrar) o queda vencida (una escritura en la misma pestaña).
 * - Usa el valor con que resuelve su última lectura aunque la caché no lo guarde (generación vieja, fuera del proveedor).
 * - Errores: sin datos, se muestran; con datos, una relectura en segundo plano que falla no muestra nada y un `recargar()` sí. Un 401 o
 *   403 borra la entrada, suelta los datos y muestra el error siempre.
 */
export function useCatalogo<K extends ClaveCatalogo>(clave: K | null, opciones?: OpcionesCatalogo): EstadoCatalogo<K> {
  const dueno = useDuenoCatalogos();
  const duenoClave = dueno === null ? null : `${dueno.perfilId}|${dueno.rol}`;
  const llave = clave === null ? null : `${duenoClave ?? "-"}|${clave}`;
  const revalidarAlMontar = opciones?.revalidarAlMontar === true;

  const instantanea = useCallback(() => (dueno === null || clave === null ? undefined : cacheCatalogos.instantanea(dueno, clave)), [dueno, clave]);
  const entrada = useSyncExternalStore(cacheCatalogos.suscribir, instantanea, sinInstantanea);

  // Decisión de edad, una vez por montaje y por clave (estado derivado del render anterior, sin efecto).
  const [montaje, setMontaje] = useState<Montaje<K>>(() => decidirMontaje(llave, entrada, reloj()));
  let decision = montaje;
  if (montaje.llave !== llave) {
    decision = decidirMontaje(llave, entrada, reloj());
    setMontaje(decision);
  }

  const [vuelos] = useState(crearVuelos);
  const enCurso = useSyncExternalStore(
    vuelos.suscribir,
    () => vuelos.enCurso(llave),
    () => 0,
  );
  const recargas = useSyncExternalStore(vuelos.suscribir, vuelos.explicitas, () => 0);

  const [resuelto, setResuelto] = useState<{ llave: string; datos: DatosCatalogo[K] } | null>(null);
  const [fallo, setFallo] = useState<FalloCatalogo | null>(null);
  const [terminado, setTerminado] = useState<string | null>(null);
  const secuencia = useRef(0);

  const pedir = useCallback(
    (forzar: boolean, explicita: boolean): Promise<void> => {
      if (clave === null || llave === null) return Promise.resolve();
      const numero = ++secuencia.current;
      const fin = vuelos.iniciar(llave, explicita);
      const lectura: Promise<DatosCatalogo[K]> = dueno === null ? api.get<DatosCatalogo[K]>(CATALOGOS[clave]) : cacheCatalogos.obtener(dueno, clave, { forzar });
      return lectura
        .then((datos) => {
          if (numero !== secuencia.current) return;
          setResuelto({ llave, datos });
          setFallo(null);
        })
        .catch((e: unknown) => {
          const sinPermiso = e instanceof ErrorApi && (e.status === 401 || e.status === 403);
          if (sinPermiso && dueno !== null) cacheCatalogos.borrar(dueno, clave);
          if (numero !== secuencia.current) return;
          if (sinPermiso) setResuelto(null);
          setFallo({ llave, mensaje: mensajeError(e), codigo: codigoDeError(e), visible: explicita || sinPermiso, sinPermiso });
        })
        .finally(() => {
          fin();
          if (numero === secuencia.current) setTerminado(llave);
        });
    },
    [clave, llave, dueno, vuelos],
  );

  // Al montar y al cambiar de clave o de dueño: lo guardado fresco no se vuelve a pedir (salvo `revalidarAlMontar` o si pasó la edad máxima).
  const vieja = decision.ignorar !== null;
  useEffect(() => {
    void pedir(revalidarAlMontar || vieja, false);
  }, [pedir, revalidarAlMontar, vieja]);

  // Con la pantalla montada: si la entrada desaparece (borrar) o queda vencida (una escritura), se vuelve a pedir. Tras `vaciar` (salir,
  // otra cuenta, «Reintentar») la caché queda sin dueño y no se relee desde aquí: la pantalla se va a `/login`, cambia el dueño (y con él
  // la llave, que vuelve a pedir al montar) o se vuelve a montar; releer con la sesión que se cierra solo volvería a llenar la caché.
  const rechazada = fallo !== null && fallo.llave === llave && fallo.sinPermiso === true;
  const falta = faltaEntrada(dueno !== null, clave !== null, entrada, rechazada);
  useEffect(() => {
    if (!falta || cacheCatalogos.dueno() === null) return;
    void pedir(false, false);
  }, [pedir, falta]);

  const recargar = useCallback(() => pedir(true, true), [pedir]);
  const setError = useCallback((m: string | null) => setFallo(m === null || llave === null ? null : { llave, mensaje: m, codigo: null, visible: true }), [llave]);

  const estado = derivarEstadoCatalogo({ llave, entrada, montaje: decision, resuelto, fallo, terminado, enCurso, recargas });
  return { ...estado, setError, recargar };
}
