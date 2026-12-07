"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { FiltrosFlujo } from "@/lib/flujo/tipos-api";
import { urlLlegadas, useLlegadas } from "@/lib/flujo/use-flujo";
import { TablaLlegadas } from "./tabla-llegadas";
import { INCLUIR_VACIO, listaIncluir, textoAlcance, type IncluirVista } from "./vista-llegadas";

/**
 * Sección «Llegadas de …» debajo de «Totales por género, mundo y línea» (ficha 08h §4.5, decisión 296): las llegadas de las filas del grupo
 * dentro de lo filtrado, con sus chips por estado y su cuadre. Se monta con `key` = grupo: al cambiar de grupo los chips vuelven a los de por
 * defecto. El comprador ve solo las de sus GM (decisión 297; lo filtra el servidor y aquí solo se dice).
 */
export function LlegadasGrupo({ grupo, nombre, filtros, automatica, onCerrar }: { grupo: string; nombre: string; filtros: FiltrosFlujo; automatica: boolean; onCerrar: () => void }) {
  const [incluir, setIncluir] = useState<IncluirVista>(INCLUIR_VACIO);
  const lectura = useLlegadas(urlLlegadas({ filtros, grupo, incluir: listaIncluir(incluir) }));
  const datos = lectura.datos;
  const alcance = datos ? textoAlcance(datos) : null;

  return (
    <Card
      titulo={`Llegadas de ${nombre}`}
      descripcion={
        automatica
          ? "Se abrió sola porque los filtros dejan un único grupo. Una fila por llegada de mercadería, con su estado; los totales por estado cuadran con «En camino» y «Por confirmar»."
          : "Una fila por llegada de mercadería de las filas de este grupo (con los filtros de arriba), con su estado; los totales por estado cuadran con «En camino» y «Por confirmar»."
      }
      acciones={
        <Button variante="secundario" tamano="sm" onClick={onCerrar}>
          Cerrar
        </Button>
      }
    >
      <div className="space-y-3" id="llegadas-grupo">
        {lectura.error && <Alert onCerrar={() => lectura.setError(null)}>{lectura.error}</Alert>}
        {lectura.cargando && !datos && <p className="py-6 text-center text-sm text-tinta-suave">Cargando las llegadas…</p>}
        {datos && datos.sin_gm && <Alert tono="info">{alcance}</Alert>}
        {datos && !datos.sin_gm && (
          <>
            {alcance && <p className="text-xs font-medium text-tinta">{alcance}</p>}
            <TablaLlegadas datos={datos} contexto="grupo" incluir={incluir} onIncluir={setIncluir} cargando={lectura.cargando} etiqueta={`Llegadas de ${nombre}`} />
          </>
        )}
      </div>
    </Card>
  );
}
