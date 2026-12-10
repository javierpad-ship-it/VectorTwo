"use client";

import { useState, type ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/form";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { ETIQUETA_ROL, normalizarRol } from "@/lib/auth/roles";
import type { AprobadorApi, AprobadoresApi, AprobadorExternoApi } from "@/lib/compras/tipos-api";
import { agregarExternoSa, guardarAprobadores, quitarExternoSa, useAccion, useAprobadores } from "@/lib/compras/use-compras";
import { avisosSinAprobador, candidatosDePaso, ETIQUETA_PASO, idsDePaso, nombreDeAprobador, textoConfirmarQuitarAprobador, textoSaPorCorreo } from "@/components/compras/vista-etapas";
import { errorExternoSa, externosElegibles, textoConfirmarQuitarExterno, textoEnvioAutomatico } from "@/components/compras/vista-correo-sa";
import { IntroPantalla } from "@/components/ui/intro-pantalla";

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
  // Dónde se muestra el error de la última escritura: arriba (usuarios de un paso) o junto al formulario de externos.
  const [origenError, setOrigenError] = useState<"paso" | "externo">("paso");
  // Lo último que respondió el PUT manda sobre la lectura hasta que se relee.
  const datos = guardados ?? lectura.datos;

  async function guardar(paso: "jpa" | "sa", ids: string[], texto: string) {
    setAviso(null);
    setOrigenError("paso");
    const r = await accion.ejecutar(() => guardarAprobadores({ paso, perfil_ids: ids }));
    if (!r.ok) return;
    setGuardados(r.valor);
    setAviso(texto);
  }

  async function quitar(a: AprobadoresApi, paso: "jpa" | "sa", x: AprobadorApi) {
    if (!(await confirmar({ titulo: `Quitar aprobador ${ETIQUETA_PASO[paso]}`, mensaje: textoConfirmarQuitarAprobador(a, paso, x), confirmar: "Quitar" }))) return;
    await guardar(paso, idsDePaso(a, paso, { quitar: x.perfil_id }), `${nombreDeAprobador(x)} ya no aprueba como ${ETIQUETA_PASO[paso]}.`);
  }

  /** 08h §12.6: alta de un SA externo (sin usuario: aprueba por correo). Devuelve si quedó, para que el formulario se limpie. */
  async function agregarExterno(nombre: string, email: string): Promise<boolean> {
    setAviso(null);
    setOrigenError("externo");
    const r = await accion.ejecutar(() => agregarExternoSa({ paso: "sa", nombre: nombre.trim(), email: email.trim() }));
    if (!r.ok) return false;
    setGuardados(r.valor);
    setAviso(`${nombre.trim()} aprueba como SA por correo: al aprobar JPA recibe el correo de cada compra.`);
    return true;
  }

  async function quitarExterno(a: AprobadoresApi, x: AprobadorExternoApi) {
    const quedan = a.sa.filter((y) => y.activo).length + externosElegibles(a.externos_sa).filter((y) => y.id !== x.id).length;
    if (!(await confirmar({ titulo: "Quitar SA externo", mensaje: textoConfirmarQuitarExterno(x, quedan), confirmar: "Quitar" }))) return;
    setAviso(null);
    setOrigenError("externo");
    const r = await accion.ejecutar(() => quitarExternoSa(x.id));
    if (!r.ok) return;
    setGuardados(r.valor);
    setAviso(`${x.nombre} ya no aprueba como SA por correo.`);
  }

  return (
    <div className="space-y-5">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-semibold">Aprobadores de compras</h1>
        <IntroPantalla pantalla="administracion.aprobadores" resumen="Antes de emitir la OC, cada compra pasa por la aprobación de JPA y después por la de SA.">
          Aquí se designa quién aprueba cada paso. Puede haber más de una persona por paso (titular y suplente): basta con que apruebe una. Ser aprobador no cambia el rol de nadie.
        </IntroPantalla>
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
      {accion.error && origenError === "paso" && <Alert onCerrar={accion.limpiar}>{accion.error.mensaje}</Alert>}
      {datos && avisosSinAprobador(datos).map((t) => (
        <Alert key={t} tono="aviso">
          {t}
        </Alert>
      ))}
      {datos && textoSaPorCorreo(datos) && <Alert tono="info">{textoSaPorCorreo(datos)}</Alert>}

      {!datos && lectura.cargando && <p className="py-8 text-center text-sm text-tinta-suave">Cargando…</p>}
      {datos && (
        <div className="grid gap-5 lg:grid-cols-2">
          {(["jpa", "sa"] as const).map((paso) => (
            <PasoAprobadores key={paso} paso={paso} datos={datos} soloLectura={soloLectura} ocupado={accion.ocupado} onQuitar={(x) => void quitar(datos, paso, x)} onAgregar={(id, nombre) => void guardar(paso, idsDePaso(datos, paso, { agregar: id }), `${nombre} aprueba como ${ETIQUETA_PASO[paso]}.`)}>
              {paso === "sa" && <ExternosSa datos={datos} soloLectura={soloLectura} ocupado={accion.ocupado} error={origenError === "externo" ? (accion.error?.mensaje ?? null) : null} onCerrarError={accion.limpiar} onAgregar={agregarExterno} onQuitar={(x) => void quitarExterno(datos, x)} />}
            </PasoAprobadores>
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
  children,
}: {
  paso: "jpa" | "sa";
  datos: AprobadoresApi;
  soloLectura: boolean;
  ocupado: boolean;
  onQuitar: (x: AprobadorApi) => void;
  onAgregar: (perfilId: string, nombre: string) => void;
  /** 08h §12.6: lo que va al final de la tarjeta (en SA, los externos que aprueban por correo). */
  children?: ReactNode;
}) {
  const [elegido, setElegido] = useState("");
  const lista = datos[paso];
  const candidatos = candidatosDePaso(datos, paso);
  const candidato = candidatos.find((c) => c.id === elegido) ?? null;
  return (
    <Card titulo={`Aprobación ${ETIQUETA_PASO[paso]}`} descripcion={DESCRIPCION_PASO[paso]}>
      <div className="space-y-4">
        {lista.length === 0 ? (
          paso === "sa" && externosElegibles(datos.externos_sa).length > 0 ? (
            <p className="rounded-md bg-neutro-suave px-3 py-2 text-sm text-tinta-suave">Ningún usuario designado: SA aprueba por correo (abajo).</p>
          ) : (
            <EmptyState titulo="Nadie designado" detalle={`Sin aprobadores ${ETIQUETA_PASO[paso]}, solo el administrador puede aprobar este paso en sustitución.`} />
          )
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
        {children}
      </div>
    </Card>
  );
}

/**
 * 08h §12.6: los SA externos (sin usuario de Vector2: aprueban por correo). El admin ve nombre y correo, los quita con confirmación y agrega
 * otros (nombre de 2 a 120 y correo; la API lo guarda en minúsculas y rechaza el de un usuario). Ve además si el envío automático está
 * encendido. El gerente de compras ve los nombres, sin correos ni controles (la API no le manda los correos).
 */
export function ExternosSa({
  datos,
  soloLectura,
  ocupado,
  error = null,
  onCerrarError,
  onAgregar,
  onQuitar,
}: {
  datos: AprobadoresApi;
  soloLectura: boolean;
  ocupado: boolean;
  /** El rechazo de la última alta o baja de un externo (p. ej. «Ese correo es de un usuario de Vector2: desígnalo como usuario.»). */
  error?: string | null;
  onCerrarError?: () => void;
  onAgregar: (nombre: string, email: string) => Promise<boolean>;
  onQuitar: (x: AprobadorExternoApi) => void;
}) {
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [intento, setIntento] = useState(false);
  const externos = datos.externos_sa ?? [];
  const errores = errorExternoSa(nombre, email);
  const envio = textoEnvioAutomatico(datos.envio_automatico);

  async function agregar() {
    setIntento(true);
    if (ocupado || errores.nombre || errores.email) return;
    if (await onAgregar(nombre, email)) {
      setNombre("");
      setEmail("");
      setIntento(false);
    }
  }

  return (
    <section aria-label="SA externos" className="space-y-3 border-t border-borde pt-4">
      <div>
        <h3 className="text-sm font-semibold text-tinta">SA externos (aprueban por correo)</h3>
        <p className="mt-0.5 text-xs text-tinta-suave">
          Personas sin usuario de Vector2. Al aprobar JPA, les llega el correo de la compra con copia al comprador y a quien aprobó JPA; su respuesta la anota un gestor en el detalle de la compra.
        </p>
      </div>
      {!soloLectura && envio && (
        <p data-envio-automatico="" className={`rounded-md px-3 py-2 text-sm ${envio.tono === "exito" ? "bg-exito-suave text-exito" : "bg-neutro-suave text-tinta-suave"}`}>
          {envio.texto}
        </p>
      )}
      {externos.length === 0 ? (
        <p className="text-sm text-tinta-suave">Ningún SA externo.</p>
      ) : (
        <ul className="divide-y divide-borde rounded-lg border border-borde">
          {externos.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0">
                <p className="break-words text-sm font-medium text-tinta">
                  {x.nombre} <Badge tono="neutro">Por correo</Badge>{" "}
                  {!x.activo && <Badge tono="alerta">Desactivado: no aprueba</Badge>}{" "}
                  {x.externo_con_cuenta && <Badge tono="aviso">Ya tiene usuario: designa su usuario y quita el externo</Badge>}
                </p>
                {/* El correo solo llega al admin (seguridad B1): el gerente ve el nombre. */}
                {x.email && <p className="break-all text-xs text-tinta-suave">{x.email}</p>}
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
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
          <Field label="Nombre" error={intento ? errores.nombre : undefined}>
            <Input value={nombre} maxLength={120} autoComplete="off" onChange={(e) => setNombre(e.target.value)} disabled={ocupado} />
          </Field>
          <Field label="Correo" error={intento ? errores.email : undefined}>
            <Input type="email" inputMode="email" value={email} maxLength={254} autoComplete="off" onChange={(e) => setEmail(e.target.value)} disabled={ocupado} />
          </Field>
          <Button className="h-11! sm:mt-6 sm:h-10!" onClick={() => void agregar()} disabled={ocupado}>
            {ocupado ? "Guardando…" : "Agregar externo"}
          </Button>
        </div>
      )}
      {error && <Alert onCerrar={onCerrarError}>{error}</Alert>}
    </section>
  );
}
