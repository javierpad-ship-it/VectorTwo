"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Select } from "@/components/ui/form";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { ETIQUETA_ROL, normalizarRol } from "@/lib/auth/roles";
import type { AprobadorApi, AprobadoresApi } from "@/lib/compras/tipos-api";
import { guardarAprobadores, useAccion, useAprobadores } from "@/lib/compras/use-compras";
import { avisosSinAprobador, candidatosDePaso, ETIQUETA_PASO, idsDePaso, nombreDeAprobador, textoConfirmarQuitarAprobador } from "@/components/compras/vista-etapas";

const DESCRIPCION_PASO: Record<"jpa" | "sa", string> = {
  jpa: "Aprueban las compras en Propuesta. Con su aprobación la compra pasa a «Aprobación JPA».",
  sa: "Aprueban las compras ya aprobadas por JPA. Con su aprobación la compra pasa a «Aprobación SA» y queda lista para emitir la OC. Quien aprobó como JPA una compra no puede aprobarla como SA.",
};

/**
 * Administración → Aprobadores de compras (ficha 08h §4.3, decisión 286). Dos listas, JPA y SA: el admin agrega con un `Select` de perfiles
 * activos y quita con confirmación; el gerente de compras ve las mismas listas sin controles y sin correos (la API no se los manda). Avisa si un paso no tiene ningún aprobador activo
 * (las compras se quedarían esperando). Cada cambio reemplaza el conjunto del paso (`PUT /api/compras/aprobadores`) y la pantalla muestra lo
 * que devuelve la API.
 */
export function AprobadoresPanel({ soloLectura }: { soloLectura: boolean }) {
  const lectura = useAprobadores(true);
  const accion = useAccion();
  const { confirmar, dialogo } = useConfirmar();
  const [guardados, setGuardados] = useState<AprobadoresApi | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Lo último que respondió el PUT manda sobre la lectura hasta que se relee.
  const datos = guardados ?? lectura.datos;

  async function guardar(paso: "jpa" | "sa", ids: string[], texto: string) {
    setAviso(null);
    const r = await accion.ejecutar(() => guardarAprobadores({ paso, perfil_ids: ids }));
    if (!r.ok) return;
    setGuardados(r.valor);
    setAviso(texto);
  }

  async function quitar(a: AprobadoresApi, paso: "jpa" | "sa", x: AprobadorApi) {
    if (!(await confirmar({ titulo: `Quitar aprobador ${ETIQUETA_PASO[paso]}`, mensaje: textoConfirmarQuitarAprobador(a, paso, x), confirmar: "Quitar" }))) return;
    await guardar(paso, idsDePaso(a, paso, { quitar: x.perfil_id }), `${nombreDeAprobador(x)} ya no aprueba como ${ETIQUETA_PASO[paso]}.`);
  }

  return (
    <div className="space-y-5">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">Aprobadores de compras</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Antes de emitir la OC, cada compra pasa por la aprobación de JPA y después por la de SA. Aquí se designa quién aprueba cada paso. Puede haber más de una persona por paso
          (titular y suplente): basta con que apruebe una. Ser aprobador no cambia el rol de nadie.
        </p>
      </div>

      {soloLectura && <Alert tono="info">Solo un administrador designa aprobadores.</Alert>}
      {aviso && (
        <Alert tono="exito" onCerrar={() => setAviso(null)}>
          {aviso}
        </Alert>
      )}
      {lectura.error && (
        <Alert onCerrar={() => lectura.setError(null)} onReintentar={() => void lectura.recargar()}>
          {lectura.error}
        </Alert>
      )}
      {accion.error && <Alert onCerrar={accion.limpiar}>{accion.error.mensaje}</Alert>}
      {datos && avisosSinAprobador(datos).map((t) => (
        <Alert key={t} tono="aviso">
          {t}
        </Alert>
      ))}

      {!datos && lectura.cargando && <p className="py-8 text-center text-sm text-tinta-suave">Cargando…</p>}
      {datos && (
        <div className="grid gap-5 lg:grid-cols-2">
          {(["jpa", "sa"] as const).map((paso) => (
            <PasoAprobadores key={paso} paso={paso} datos={datos} soloLectura={soloLectura} ocupado={accion.ocupado} onQuitar={(x) => void quitar(datos, paso, x)} onAgregar={(id, nombre) => void guardar(paso, idsDePaso(datos, paso, { agregar: id }), `${nombre} aprueba como ${ETIQUETA_PASO[paso]}.`)} />
          ))}
        </div>
      )}
      {dialogo}
    </div>
  );
}

export function PasoAprobadores({
  paso,
  datos,
  soloLectura,
  ocupado,
  onQuitar,
  onAgregar,
}: {
  paso: "jpa" | "sa";
  datos: AprobadoresApi;
  soloLectura: boolean;
  ocupado: boolean;
  onQuitar: (x: AprobadorApi) => void;
  onAgregar: (perfilId: string, nombre: string) => void;
}) {
  const [elegido, setElegido] = useState("");
  const lista = datos[paso];
  const candidatos = candidatosDePaso(datos, paso);
  const candidato = candidatos.find((c) => c.id === elegido) ?? null;
  return (
    <Card titulo={`Aprobación ${ETIQUETA_PASO[paso]}`} descripcion={DESCRIPCION_PASO[paso]}>
      <div className="space-y-4">
        {lista.length === 0 ? (
          <EmptyState titulo="Nadie designado" detalle={`Sin aprobadores ${ETIQUETA_PASO[paso]}, solo el administrador puede aprobar este paso en sustitución.`} />
        ) : (
          <ul className="divide-y divide-borde rounded-lg border border-borde">
            {lista.map((x) => (
              <li key={x.perfil_id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-tinta">
                    {nombreDeAprobador(x)}{" "}
                    {!x.activo && (
                      <span title="Un usuario desactivado no aprueba: reactívalo en Usuarios o quítalo de aquí.">
                        <Badge tono="alerta">Desactivado: no aprueba</Badge>
                      </span>
                    )}
                  </p>
                  {/* El correo solo llega al admin (seguridad B1): el gerente ve la lista sin correos. */}
                  {x.nombre && x.email && <p className="break-all text-xs text-tinta-suave">{x.email}</p>}
                </div>
                {!soloLectura && (
                  <Button variante="peligro" tamano="sm" className="tactil:min-h-11" onClick={() => onQuitar(x)} disabled={ocupado}>
                    Quitar
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!soloLectura && (
          <div className="flex flex-wrap items-end gap-2">
            <Field label={`Agregar aprobador ${ETIQUETA_PASO[paso]}`} className="min-w-56 flex-1">
              <Select value={elegido} onChange={(e) => setElegido(e.target.value)} disabled={ocupado || candidatos.length === 0}>
                <option value="">{candidatos.length === 0 ? "No hay más usuarios activos" : "Elige un usuario…"}</option>
                {candidatos.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre ?? c.email} · {ETIQUETA_ROL[normalizarRol(c.rol)]}
                  </option>
                ))}
              </Select>
            </Field>
            <Button
              className="h-11! sm:h-10!"
              disabled={ocupado || candidato === null}
              onClick={() => {
                if (!candidato) return;
                onAgregar(candidato.id, candidato.nombre ?? candidato.email);
                setElegido("");
              }}
            >
              Agregar
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
