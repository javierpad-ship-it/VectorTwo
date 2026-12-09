"use client";

import { useState, type MouseEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button, clasesBoton } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import type { CompraApi, CorreoSaApi } from "@/lib/compras/tipos-api";
import { declararEnvioSa, enviarCorreoSa, useAccion, useCorreoSa } from "@/lib/compras/use-compras";
import { AlertaErrorCompra } from "./alerta-error-compra";
import { copiarTexto } from "./portapapeles";
import { avisoRevisionDistinta, htmlVistaPrevia, TEXTO_AVISO_CORREO_SA, textoDestinatario, textoEnvioDeclarado, textoEnvioHecho, textoTrasRespaldo, textoUltimoEnvio } from "./vista-correo-sa";

type Pestana = "html" | "texto";

/**
 * Diálogo «Enviar {numero} a SA» (ficha 08h §12.6; `GET …/correo-sa`, solo gestores). Muestra Para y CC con sus correos, el asunto y el correo
 * SA-1 tal como sale: la versión HTML en un `iframe` con `sandbox` vacío (sin scripts, sin formularios, sin red: `srcdoc`) y la de texto en
 * otra pestaña.
 *
 *  - Con el servicio configurado, **«Enviar ahora»** (`POST …/correo-sa/enviar`). Si el proveedor falla (`200` con `resultado: "fallido"`) o el
 *    servicio está apagado (`409 correo_no_configurado`) o falló demasiadas veces (`429 demasiados_fallos`), el diálogo lo dice y pasa al
 *    respaldo. Un `429 reenvio_muy_seguido` se muestra tal cual.
 *  - El respaldo, siempre disponible: **«Abrir en mi correo»** (el `mailto:` ya armado por la API) y **«Copiar todo»**. Si el texto no cabe
 *    en el enlace, el MISMO clic que abre el correo copia el texto completo al portapapeles (el navegador solo lo permite dentro del gesto) y
 *    el diálogo avisa que se pegue. Después, «¿Ya lo enviaste?» → **«Sí, registrar envío»** (`POST …/correo-sa` con la vía usada).
 *  - `409 compra_cambio`: «La compra cambió: vuelve a abrir el diálogo», con «Recargar» (relee la compra y la vista previa).
 */
export function DialogoCorreoSa({
  compra,
  modoInicial = "normal",
  onHecho,
  onActualizar,
  onCerrar,
}: {
  compra: Pick<CompraApi, "id" | "numero">;
  /** `respaldo`: se abre directo en «envíalo desde tu correo» (el aviso de un envío automático fallido). */
  modoInicial?: "normal" | "respaldo";
  /** Envío hecho (por el servicio) o declarado: el panel cierra el diálogo, muestra el texto y relee la compra. */
  onHecho: (texto: string) => void | Promise<void>;
  /** Relee la compra del panel sin cerrar el diálogo (tras un envío fallido, que deja su evento, o tras «Recargar»). */
  onActualizar: () => void | Promise<void>;
  onCerrar: () => void;
}) {
  const lectura = useCorreoSa(compra.id);
  const datos = lectura.datos;
  const envio = useAccion();
  const declarar = useAccion();
  const [pestana, setPestana] = useState<Pestana>("html");
  const [respaldo, setRespaldo] = useState(modoInicial === "respaldo");
  const [fallo, setFallo] = useState<string | null>(null);
  const [paso2, setPaso2] = useState<{ via: "mailto" | "copiar"; texto: string; tono: "info" | "aviso" } | null>(null);
  const [copiado, setCopiado] = useState<string | null>(null);
  const ocupado = envio.ocupado || declarar.ocupado;
  const conServicio = datos?.servicio_configurado === true && !respaldo;

  async function enviarAhora() {
    if (!datos || ocupado) return;
    setFallo(null);
    setPaso2(null);
    const r = await envio.ejecutar(() => enviarCorreoSa(compra.id, { revision: datos.revision }));
    if (r.ok) {
      const e = r.valor.envio_correo_sa;
      if (e?.resultado === "enviado") return onHecho(textoEnvioHecho(compra.numero, e));
      // Un fallo del proveedor no es un error de la ruta: deja su evento y el diálogo ofrece el respaldo.
      setFallo(`No se pudo enviar por el servicio (${e?.mensaje ?? "sin respuesta del servicio"}). Envíalo desde tu correo:`);
      setRespaldo(true);
      void lectura.recargar();
      await onActualizar();
      return;
    }
    if (r.error.codigo === "correo_no_configurado" || r.error.codigo === "demasiados_fallos") {
      envio.limpiar();
      setFallo(`No se pudo enviar por el servicio: ${r.error.mensaje}`);
      setRespaldo(true);
    }
  }

  function abrirCorreo(e: MouseEvent<HTMLAnchorElement>) {
    if (!datos || ocupado) {
      e.preventDefault();
      return;
    }
    setFallo(null);
    if (datos.cabe_en_enlace) {
      setPaso2({ via: "mailto", texto: textoTrasRespaldo("mailto", true, false), tono: "info" });
      return;
    }
    // EN EL MISMO CLIC: el enlace abre el correo con «Pega aquí…» y el texto completo queda en el portapapeles. Si el navegador no deja
    // copiar, se pasa a la pestaña «Texto» para seleccionarlo a mano (como «Copiar todo»).
    void copiarTexto(datos.texto_para_copiar).then((ok) => {
      setPaso2({ via: "mailto", texto: textoTrasRespaldo("mailto", false, ok), tono: ok ? "info" : "aviso" });
      if (!ok) setPestana("texto");
    });
  }

  function copiarTodo() {
    if (!datos) return;
    setFallo(null);
    void copiarTexto(datos.texto_para_copiar).then((ok) => {
      setPaso2({ via: "copiar", texto: textoTrasRespaldo("copiar", true, ok), tono: ok ? "info" : "aviso" });
      if (!ok) setPestana("texto");
    });
  }

  function copiarDestinatario(email: string) {
    void copiarTexto(email).then((ok) => setCopiado(ok ? email : null));
  }

  async function registrarEnvio() {
    if (!datos || !paso2 || ocupado) return;
    const r = await declarar.ejecutar(() => declararEnvioSa(compra.id, { revision: datos.revision, via: paso2.via }));
    if (r.ok) await onHecho(textoEnvioDeclarado(compra.numero));
  }

  const recargar = async () => {
    envio.limpiar();
    declarar.limpiar();
    setPaso2(null);
    await Promise.all([onActualizar(), lectura.recargar()]);
  };

  return (
    <Modal
      titulo={`Enviar ${compra.numero} a SA`}
      descripcion="El correo de aprobación (formato SA-1), con copia al comprador y a quien aprobó JPA."
      onCerrar={onCerrar}
      cerrable={!ocupado}
      ancho="max-w-3xl"
      pie={
        <>
          <Button variante="secundario" className="h-11! px-5! sm:h-10!" onClick={onCerrar} disabled={ocupado}>
            Cerrar
          </Button>
          {conServicio && (
            <Button className="h-11! px-5! sm:h-10!" onClick={() => void enviarAhora()} disabled={ocupado || !datos}>
              {envio.ocupado ? "Enviando…" : "Enviar ahora"}
            </Button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {lectura.error && (
          <Alert onCerrar={() => lectura.setError(null)} onReintentar={() => void lectura.recargar()}>
            {lectura.error}
          </Alert>
        )}
        {!datos && lectura.cargando && <p className="py-6 text-center text-sm text-tinta-suave">Armando el correo…</p>}
        {datos && (
          <>
            <VistaCorreoSa datos={datos} pestana={pestana} onPestana={setPestana} copiado={copiado} onCopiarDestinatario={copiarDestinatario} />

            {fallo && <Alert tono="aviso">{fallo}</Alert>}
            {envio.error && <AlertaErrorCompra error={envio.error} onCerrar={envio.limpiar} onRecargar={recargar} />}

            <section aria-label="Enviar desde tu correo" className="space-y-2 rounded-lg border border-borde p-3">
              <h3 className="text-sm font-semibold text-tinta">{conServicio ? "¿Prefieres enviarlo desde tu correo?" : "Envíalo desde tu correo"}</h3>
              {!datos.servicio_configurado && !fallo && <p className="text-xs text-tinta-suave">El envío automático está apagado: el correo sale desde tu propio Outlook (o tu programa de correo).</p>}
              {!datos.cabe_en_enlace && <p className="text-xs text-tinta-suave">El correo es largo para un enlace: Vector2 copiará el texto al abrir tu correo; pégalo en el cuerpo (Ctrl+V).</p>}
              <div className="flex flex-wrap gap-2">
                <a
                  href={datos.mailto}
                  onClick={abrirCorreo}
                  aria-disabled={ocupado || undefined}
                  className={clasesBoton({ variante: conServicio ? "secundario" : "primario", className: "h-11! px-5! sm:h-10!" })}
                >
                  Abrir en mi correo
                </a>
                <Button variante="secundario" className="h-11! px-5! sm:h-10!" onClick={copiarTodo} disabled={ocupado}>
                  Copiar todo
                </Button>
              </div>
              {paso2 && (
                <div className="space-y-2 border-t border-borde pt-3">
                  <Alert tono={paso2.tono}>{paso2.texto}</Alert>
                  <p className="text-sm font-medium text-tinta">¿Ya lo enviaste?</p>
                  <div className="flex flex-wrap gap-2">
                    <Button className="h-11! px-5! sm:h-10!" onClick={() => void registrarEnvio()} disabled={ocupado}>
                      {declarar.ocupado ? "Registrando…" : "Sí, registrar envío"}
                    </Button>
                    <Button variante="secundario" className="h-11! px-5! sm:h-10!" onClick={() => setPaso2(null)} disabled={ocupado}>
                      Todavía no
                    </Button>
                  </div>
                </div>
              )}
              {declarar.error && <AlertaErrorCompra error={declarar.error} onCerrar={declarar.limpiar} onRecargar={recargar} />}
            </section>
          </>
        )}
      </div>
    </Modal>
  );
}

/**
 * Lo que se ve del correo antes de enviarlo: Para y CC (nombre y correo, cada uno con «Copiar»), el asunto, el último envío de la ronda (y si
 * la compra cambió desde entonces), los avisos y la vista previa. Separado del diálogo para poder probarlo sin red.
 */
export function VistaCorreoSa({
  datos,
  pestana,
  onPestana,
  copiado = null,
  onCopiarDestinatario,
}: {
  datos: CorreoSaApi;
  pestana: Pestana;
  onPestana: (p: Pestana) => void;
  copiado?: string | null;
  onCopiarDestinatario?: (email: string) => void;
}) {
  const ultimo = textoUltimoEnvio(datos.ultimo_envio);
  const cambio = avisoRevisionDistinta(datos.ultimo_envio?.revision ?? null, datos.revision);
  return (
    <div className="space-y-3">
      <dl className="space-y-2 text-sm">
        <Destinatarios titulo="Para" lista={datos.para} copiado={copiado} onCopiar={onCopiarDestinatario} />
        <Destinatarios titulo="CC" lista={datos.cc} copiado={copiado} onCopiar={onCopiarDestinatario} />
        <div className="grid gap-1 sm:grid-cols-[4rem_1fr]">
          <dt className="text-xs font-medium uppercase tracking-wide text-tinta-suave sm:pt-0.5">Asunto</dt>
          <dd className="break-words text-tinta">{datos.asunto}</dd>
        </div>
      </dl>
      {ultimo && <p className="rounded-md bg-neutro-suave px-3 py-2 text-sm text-tinta-suave">Último envío de esta ronda: {ultimo}</p>}
      {cambio && <Alert tono="aviso">{cambio}</Alert>}
      {datos.avisos.length > 0 && (
        <ul className="space-y-1 rounded-md border-l-4 border-l-aviso bg-aviso-suave px-3 py-2 text-xs text-tinta">
          {datos.avisos.map((a) => (
            <li key={a}>{TEXTO_AVISO_CORREO_SA[a]}</li>
          ))}
        </ul>
      )}
      <div>
        <Tabs<Pestana>
          items={[
            { id: "html", label: "Vista previa" },
            { id: "texto", label: "Texto" },
          ]}
          activa={pestana}
          onCambiar={onPestana}
          idBase="correo-sa"
          etiqueta="Formato del correo"
        />
        <TabPanel idBase="correo-sa" activa={pestana}>
          {pestana === "html" ? (
            // `sandbox` vacío: sin scripts, sin formularios, sin ventanas nuevas y con origen opaco. `srcDoc`: no se pide nada a la red. El HTML
            // ya viene escapado del servidor; `htmlVistaPrevia` solo le suma una hoja de estilo constante para que quepa a 390 px.
            <iframe title={`Vista previa del correo: ${datos.asunto}`} sandbox="" srcDoc={htmlVistaPrevia(datos.html)} referrerPolicy="no-referrer" className="mt-2 h-80 w-full rounded-md border border-borde bg-superficie sm:h-96" />
          ) : (
            <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md border border-borde bg-neutro-suave p-3 font-sans text-xs text-tinta sm:max-h-96">{datos.texto}</pre>
          )}
        </TabPanel>
      </div>
    </div>
  );
}

function Destinatarios({ titulo, lista, copiado, onCopiar }: { titulo: string; lista: CorreoSaApi["para"]; copiado: string | null; onCopiar?: (email: string) => void }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[4rem_1fr]">
      <dt className="text-xs font-medium uppercase tracking-wide text-tinta-suave sm:pt-1.5">{titulo}</dt>
      <dd>
        {lista.length === 0 ? (
          <span className="text-tinta-suave">Nadie</span>
        ) : (
          <ul className="space-y-1">
            {lista.map((d) => (
              <li key={`${titulo}-${d.email}`} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="min-w-0 break-all text-tinta">{textoDestinatario(d)}</span>
                {onCopiar && (
                  <Button variante="fantasma" tamano="sm" onClick={() => onCopiar(d.email)} aria-label={`Copiar el correo de ${d.nombre || d.email}`}>
                    {copiado === d.email ? "Copiado" : "Copiar"}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </dd>
    </div>
  );
}
