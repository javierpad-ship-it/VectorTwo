"use client";

import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api-client";
import { useColeccion } from "@/lib/use-coleccion";
import { DESCRIPCION_ROL, ETIQUETA_ROL, ROLES, normalizarRol, puedeSerResponsableGm, type Rol } from "@/lib/auth/roles";
import type { Tables } from "@/lib/supabase/database.types";
import { avisoResponsabilidades } from "@/lib/responsables/reglas";
import { nombreVisible } from "@/lib/responsables/pantalla";
import type { EliminarUsuarioRespuesta } from "@/lib/responsables/tipos-api";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";
import { DataTable, type Columna } from "@/components/ui/data-table";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { useConfirmar } from "@/components/ui/use-confirmar";
import { EnlaceBoton } from "@/components/ui/enlace-boton";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import { usePestanaUrl } from "@/lib/url/use-parametros-url";
import { cuerpoCambioClave } from "@/lib/usuarios/clave-nueva";
import { MAX_PASSWORD } from "@/lib/usuarios/esquemas";
import { DialogoClave } from "./dialogo-clave";
import { HistorialUsuarios } from "./historial-usuarios";

/** `responsabilidades` (M1b): combinaciones género-mundo asignadas al usuario, vigentes o no. */
type Perfil = Tables<"perfiles"> & { responsabilidades?: number };

const nCombinaciones = (n: number) => `${n} ${n === 1 ? "combinación" : "combinaciones"}`;

const FORM_INICIAL = { email: "", nombre: "", password: "", rol: "planner" as Rol };

/** SEG 1 (§4.3): «Usuarios» y, solo para el admin, «Historial» (`?pestana=historial`). El gerente de compras no ve la barra. */
type PestanaUsuarios = "usuarios" | "historial";
const PESTANAS_ADMIN: readonly PestanaUsuarios[] = ["usuarios", "historial"];
const PESTANAS_LECTURA: readonly PestanaUsuarios[] = ["usuarios"];

/**
 * `soloLectura` (00b, decisión 277): el gerente de compras ve la lista completa, pero sin alta ni controles de rol, estado, clave o eliminar
 * (no se renderizan; la API los rechaza igual con 403). Tampoco ve la pestaña «Historial» (SEG 1, decisión de Javier).
 *
 * SEG 1 (§4.2): en la fila propia no hay «Clave» sino el enlace «Mi cuenta» (el admin cambia su contraseña ahí; la API responde
 * `409 usar_mi_cuenta`), y el diálogo de los demás manda solo `{ password }`.
 */
export function UsuariosPanel({ actorId, soloLectura = false }: { actorId: string; soloLectura?: boolean }) {
  const { datos, cargando, error, setError, recargar } = useColeccion<Perfil>("/api/usuarios");
  const { pestana, cambiarPestana } = usePestanaUrl<PestanaUsuarios>({ visibles: soloLectura ? PESTANAS_LECTURA : PESTANAS_ADMIN, porDefecto: "usuarios" });
  const [form, setForm] = useState(FORM_INICIAL);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  /** Usuario al que se le cambia la contraseña (diálogo abierto), o `null`. */
  const [cambiandoClave, setCambiandoClave] = useState<Perfil | null>(null);
  const { confirmar, dialogo: dialogoConfirmar } = useConfirmar();

  function fallo(e: unknown) {
    setError(e instanceof Error ? e.message : "Error inesperado");
  }

  async function crear(e: React.FormEvent) {
    e.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      await api.post("/api/usuarios", { ...form, nombre: form.nombre || null });
      setForm(FORM_INICIAL);
      setAviso(`Usuario ${form.email} creado.`);
      await recargar();
    } catch (err) {
      fallo(err);
    } finally {
      setGuardando(false);
    }
  }

  async function cambiarRol(p: Perfil, rol: Rol) {
    // M1b y 00b: quien puede tener GM (comprador o gerente de compras) y pasa a un rol que no puede las conserva como faltantes; se avisa,
    // nunca se bloquea. De comprador a gerente (o al revés) sigue siendo asignable: no avisa.
    if (puedeSerResponsableGm(normalizarRol(p.rol)) && !puedeSerResponsableGm(rol)) {
      const advertencia = avisoResponsabilidades("cambiar_rol", p.responsabilidades ?? 0, nombreVisible(p));
      if (advertencia && !(await confirmar({ titulo: "Cambiar el rol", mensaje: advertencia, confirmar: "Cambiar el rol", peligro: false }))) return;
    }
    setError(null);
    try {
      await api.patch(`/api/usuarios/${p.id}`, { rol });
      await recargar();
    } catch (err) {
      fallo(err);
    }
  }

  async function alternarActivo(p: Perfil) {
    const accion = p.activo ? "desactivar" : "reactivar";
    const advertencia = p.activo ? avisoResponsabilidades("desactivar", p.responsabilidades ?? 0, nombreVisible(p)) : null;
    const verbo = accion.charAt(0).toUpperCase() + accion.slice(1);
    if (!(await confirmar({ titulo: `${verbo} usuario`, mensaje: advertencia ?? `¿${verbo} a ${p.email}?`, confirmar: verbo, peligro: p.activo }))) return;
    setError(null);
    try {
      await api.patch(`/api/usuarios/${p.id}`, { activo: !p.activo });
      await recargar();
    } catch (err) {
      fallo(err);
    }
  }

  /** Lo llama `DialogoClave`; si la API falla, el error se muestra dentro del diálogo, que sigue abierto. */
  async function guardarClave(p: Perfil, nueva: string) {
    setError(null);
    await api.patch(`/api/usuarios/${p.id}`, cuerpoCambioClave(nueva));
    setCambiandoClave(null);
    setAviso(`Contraseña de ${p.email} actualizada.`);
  }

  async function eliminar(p: Perfil) {
    const advertencia = avisoResponsabilidades("eliminar", p.responsabilidades ?? 0, nombreVisible(p));
    const base = `¿Eliminar definitivamente a ${p.email}? Esta acción no se puede deshacer.`;
    if (!(await confirmar({ titulo: "Eliminar usuario", mensaje: advertencia ? `Esta acción no se puede deshacer.\n\n${advertencia}` : base, confirmar: "Eliminar" }))) return;
    setError(null);
    try {
      const r = await api.delete<EliminarUsuarioRespuesta>(`/api/usuarios/${p.id}`);
      const liberadas = r?.combinaciones_liberadas ?? 0;
      setAviso(
        liberadas > 0
          ? `Usuario eliminado. ${nCombinaciones(liberadas)} ${liberadas === 1 ? "quedó" : "quedaron"} sin responsable.`
          : "Usuario eliminado."
      );
      await recargar();
    } catch (err) {
      fallo(err);
    }
  }

  const columnas: Columna<Perfil>[] = [
    {
      clave: "usuario",
      titulo: "Usuario",
      render: (p) => (
        <div>
          <div className="font-medium">
            {p.nombre || <span className="text-tinta-suave">Sin nombre</span>}
            {p.id === actorId && <span className="ml-2 text-xs text-tinta-suave">(tú)</span>}
          </div>
          <div className="text-xs text-tinta-suave">{p.email}</div>
        </div>
      ),
    },
    {
      clave: "rol",
      titulo: "Rol",
      render: (p) =>
        soloLectura ? (
          <span>{ETIQUETA_ROL[normalizarRol(p.rol)]}</span>
        ) : (
          <Select
            value={normalizarRol(p.rol)}
            onChange={(e) => cambiarRol(p, e.target.value as Rol)}
            className="h-8 w-40"
            aria-label={`Rol de ${p.email}`}
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {ETIQUETA_ROL[r]}
              </option>
            ))}
          </Select>
        ),
    },
    {
      clave: "responsabilidades",
      titulo: "Responsable de",
      render: (p) => {
        const n = p.responsabilidades ?? 0;
        if (n <= 0) return <span className="text-tinta-suave">—</span>;
        return (
          <Link
            href={`/maestros/responsables?responsable=${p.id}`}
            className="text-marca-oscura underline-offset-2 hover:underline"
            title="Ver sus combinaciones en la matriz de responsables"
          >
            {nCombinaciones(n)}
          </Link>
        );
      },
    },
    {
      clave: "estado",
      titulo: "Estado",
      render: (p) => <Badge tono={p.activo ? "exito" : "alerta"}>{p.activo ? "Activo" : "Desactivado"}</Badge>,
    },
  ];
  if (!soloLectura) {
    columnas.push({
      clave: "acciones",
      titulo: "Acciones", tituloOculto: true,
      className: "text-right",
      render: (p) => (
        <div className="flex justify-end gap-1">
          {p.id === actorId ? (
            // SEG 1 (§4.2): la propia contraseña se cambia en «Mi cuenta», que pide la actual y conserva la sesión de este equipo.
            <EnlaceBoton href="/cuenta" variante="fantasma" tamano="sm" className="whitespace-nowrap" title="Tu propia contraseña se cambia en Mi cuenta">
              Mi cuenta
            </EnlaceBoton>
          ) : (
            <Button variante="fantasma" tamano="sm" onClick={() => setCambiandoClave(p)} aria-label={`Cambiar la clave de ${p.email}`}>
              Clave
            </Button>
          )}
          <Button variante="fantasma" tamano="sm" onClick={() => alternarActivo(p)} disabled={p.id === actorId} aria-label={`${p.activo ? "Desactivar" : "Reactivar"} a ${p.email}`}>
            {p.activo ? "Desactivar" : "Reactivar"}
          </Button>
          <Button variante="peligro" tamano="sm" onClick={() => eliminar(p)} disabled={p.id === actorId} aria-label={`Eliminar a ${p.email}`}>
            Eliminar
          </Button>
        </div>
      ),
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Usuarios</h1>
        <p className="mt-1 text-sm text-tinta-suave">
          Quién entra a Vector2 y con qué rol. La ven los administradores y los gerentes de compras; solo un administrador la gestiona.
        </p>
      </div>

      {soloLectura && <Alert tono="info">Vista de solo lectura: solo un administrador gestiona usuarios.</Alert>}

      {!soloLectura && (
        <Tabs<PestanaUsuarios>
          idBase="usuarios"
          etiqueta="Secciones de Usuarios"
          items={[
            { id: "usuarios", label: "Usuarios" },
            { id: "historial", label: "Historial" },
          ]}
          activa={pestana}
          onCambiar={cambiarPestana}
        />
      )}

      {error && <Alert onCerrar={() => setError(null)}>{error}</Alert>}
      {aviso && (
        <Alert tono="exito" onCerrar={() => setAviso(null)}>
          {aviso}
        </Alert>
      )}

      {pestana === "historial" ? (
        <TabPanel idBase="usuarios" activa={pestana}>
          <HistorialUsuarios perfiles={datos} />
        </TabPanel>
      ) : (
        <EnvolturaPestana conPestanas={!soloLectura} activa={pestana}>
          {!soloLectura && (
            <Card titulo="Nuevo usuario" descripcion="Se crea con la contraseña indicada y puede entrar de inmediato.">
              <form onSubmit={crear} className="grid gap-4 md:grid-cols-4">
                <Field label="Correo">
                  <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </Field>
                <Field label="Nombre">
                  <Input value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} />
                </Field>
                <Field label="Contraseña" hint="Mínimo 8 caracteres.">
                  <Input
                    type="password"
                    required
                    minLength={8}
                    maxLength={MAX_PASSWORD}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </Field>
                <Field label="Rol" hint={DESCRIPCION_ROL[form.rol]}>
                  <Select value={form.rol} onChange={(e) => setForm({ ...form, rol: e.target.value as Rol })}>
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ETIQUETA_ROL[r]}
                      </option>
                    ))}
                  </Select>
                </Field>
                <div className="md:col-span-4">
                  <Button type="submit" disabled={guardando}>
                    {guardando ? "Creando…" : "Crear usuario"}
                  </Button>
                </div>
              </form>
            </Card>
          )}

          <Card titulo="Usuarios registrados">
            <DataTable etiqueta="Usuarios registrados" columnas={columnas} filas={datos} claveFila={(p) => p.id} cargando={cargando} />
            <p className="mt-3 text-xs text-tinta-suave">
              El sistema conserva siempre al menos un administrador activo y nadie puede desactivarse o eliminarse a sí mismo.
            </p>
          </Card>
        </EnvolturaPestana>
      )}
      {cambiandoClave && <DialogoClave email={cambiandoClave.email} onGuardar={(clave) => guardarClave(cambiandoClave, clave)} onCerrar={() => setCambiandoClave(null)} />}
      {dialogoConfirmar}
    </div>
  );
}

/** La lista de usuarios: dentro del panel de la pestaña cuando hay barra (admin); suelta para el gerente de compras, que no la tiene. */
function EnvolturaPestana({ conPestanas, activa, children }: { conPestanas: boolean; activa: PestanaUsuarios; children: React.ReactNode }) {
  if (!conPestanas) return <div className="space-y-6">{children}</div>;
  return (
    <TabPanel idBase="usuarios" activa={activa} className="space-y-6">
      {children}
    </TabPanel>
  );
}
