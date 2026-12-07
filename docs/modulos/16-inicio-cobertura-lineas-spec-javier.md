# Spec: Dashboard de cobertura de líneas (IMI proyectado)

Para implementarlo en Vector2 (Claude Code). Replica la pestaña **Cobertura** de la Mesa de decisión GML 2027 (Claudio).

## 1. Objetivo

Ver, por **género › mundo › línea**, cuántos meses de venta cubre el stock proyectado al cierre de cada mes, de **dic-26 a dic-27**. Arriba va un indicador resumen: qué % de líneas está sano, corto o sobrestockeado, y qué % tiene cobertura completa para 2027.

## 2. Definiciones

| Concepto | Definición |
|---|---|
| **IMI (mes m)** | stock proyectado al cierre de m ÷ promedio de venta de los 3 meses siguientes (m+1, m+2, m+3) |
| **Sano** | IMI entre **4 y 8** meses, ambos incluidos |
| **Corto** | IMI < 4 (en la grilla se separa < 1 y de 1 a 4) |
| **Sobrestock** | IMI > 8, o stock > 0 con venta futura = 0 ("sin venta") |
| **Sin dato** | stock = 0 y venta futura = 0 → no entra al indicador |
| **Cobertura 2027 completa** | el stock proyectado nunca llega a 0 en ninguno de los 13 meses (dic-26 … dic-27) |

```
imi(end, avg) = avg > 0 ? end / avg : (end > 0 ? ∞ : null)
```

## 3. Datos de entrada por línea (lámina)

Una "línea" es una lámina de la Mesa, que puede agrupar 1 o más GML de Vector2.

| Campo | Fuente |
|---|---|
| `stock_ini` | Stock real al **cierre de nov-26**, tiendas + CD (`venta_stock_vigente` o stock del corte) |
| `llegadas[13]` | Compras registradas en Vector2, **confirmadas y borradores**, aún no ingresadas, por mes de llegada dic-26 … dic-27. **Las atrasadas (mes de llegada < dic-26) se suman a dic-26.** |
| `vendido_ene_nov_26` | Venta real 2026 ene–nov (tiendas) |
| `cierre_26` | Cierre 2026 **decidido**; si la línea no tiene decisión, la propuesta Claudio |
| `total_27` | 2027 **decidido** (tiendas + Benavides R512); si no hay decisión, Claudio con los ajustes por tienda + Benavides |
| `curva[12]` | Curva mensual 2027 de Vector2 de esos GML (suma 1) |
| `subgenero`, `mundo`, `genero` | Maestro GML. Si la lámina mezcla mundos ("A + B") o es "VARIOS", el mundo es **VARIOS** |

### Ajuste Infantil

El 2027 total de Infantil se fija en un objetivo (**120 000 u**, con Benavides; parámetro `inf27`). Las líneas aprobadas no se tocan. Las líneas sin decisión se escalan en proporción:

```
k = max(0, inf27 − Σ aprobado_27) / Σ claudio_27_sin_decisión
```

## 4. Cálculo (por línea)

```
dic26     = max(0, cierre_26 − vendido_ene_nov_26)
venta[0]  = dic26
venta[1..12]  = total_27 × curva[0..11]          # ene-27 … dic-27
venta[13..15] = venta[1..3]                      # ene–mar 2028 = ene–mar 2027 (para el prom. de 3 meses)

st = stock_ini
for i in 0..12:                                   # dic-26 … dic-27
    st     = max(0, st + llegadas[i] − venta[i])  # si se queda sin stock, el mes siguiente parte de 0
    end[i] = st
    avg[i] = (venta[i+1] + venta[i+2] + venta[i+3]) / 3
    imi[i] = imi(end[i], avg[i])
```

**Agregados (subtotales de mundo, total de género):** se suman `end[i]` y `avg[i]` de las líneas y luego se divide. Nunca se promedian los IMI.

## 5. Vista 1: indicador resumen (arriba)

Selector: **"Indicador de IMI al cierre de [mes]"**, de dic-26 a dic-27.

Filas: Total, Hombre, Mujer, Infantil. Columnas:

| Columna | Cálculo |
|---|---|
| Líneas | n.º de líneas con IMI ≠ null en el mes elegido |
| % líneas < 4 / Sano 4–8 / > 8 | conteo por banda ÷ líneas (∞ cuenta como > 8) |
| % ponderado por venta < 4 / Sano / > 8 | Σ venta 2027 (ene–dic) de las líneas en cada banda ÷ Σ venta 2027 de las líneas con IMI ≠ null |
| Cobertura 2027 completa, % líneas | líneas con `end[i] > 0` en los 13 meses ÷ líneas con venta 2027 > 0 |
| Cobertura 2027 completa, % venta | igual, ponderado por venta 2027 |

Colores: < 4 en rojo, sano en verde, > 8 en azul.

## 6. Vista 2: grilla de cobertura

- **Filtros:**
  - género (Hombre, Mujer o Infantil);
  - mundo (todos o uno);
  - búsqueda de línea por texto.
- **Jerarquía:**
  - fila **Total** del género o filtro;
  - fila **subtotal por mundo** (en Infantil: `subgénero · mundo`);
  - **líneas** dentro de cada grupo, de mayor a menor venta dic-26 a dic-27.
- **Columnas:**
  - Línea;
  - Stock cierre nov;
  - Llega dic-26 a dic-27 (Σ llegadas);
  - Venta Mesa dic-26 a dic-27 (Σ venta[0..12]);
  - 13 columnas de IMI, dic-26 … dic-27.
- **Formato de celda IMI:**
  - una decimal; "99+" si ≥ 99; "sin venta" si es ∞; "—" si es null;
  - tooltip: `"<mes>: stock fin de mes X u · venta prom. 3 meses siguientes Y u"`.
- **Semáforo:**

| Clase | Rango | Color |
|---|---|---|
| i0 | < 1 mes | fondo `#FBE3E1`, texto `#9B1C12` |
| i1 | 1 a < 4 | ámbar (warn) |
| i2 | 4 a 8 (sano) | verde (ok) |
| i3 | > 8 o sin venta | azul (sel / azul) |

- **Interacción:**
  - la línea muestra "aprobada" si tiene decisión;
  - al hacer clic en la línea se abre su lámina o detalle.
- **Nota visible bajo el título:** explica la fórmula (sección 4) y, en Infantil, el ajuste a `inf27`.

## 7. Export

Hoja `cobertura` en el Excel con estas columnas:

- Género, Subgénero, Mundo, Línea;
- Stock cierre nov-26;
- Llega dic-26 a dic-27;
- Venta Mesa dic-26 a dic-27;
- `IMI <mes>` × 13 (número a una decimal, "sin venta" o vacío).

## 8. Parámetros configurables

| Parámetro | Valor actual |
|---|---|
| Banda sana | 4–8 meses |
| Horizonte del promedio de venta | 3 meses siguientes |
| Mes de corte del stock | nov-26 |
| Horizonte de la grilla | 13 meses |
| `inf27` | 120 000 |
| Llegadas | confirmadas + borradores |

## 9. Pendientes y advertencias conocidas

- Infantil: hay compras en Vector2 **sin subgénero**, así que pueden faltar llegadas en sus líneas.
- Las llegadas deberían mostrar el **origen** de la mercadería (proveedor o contrato) y no solo el estado.
- Ene–mar 2028 se aproxima repitiendo ene–mar 2027 hasta que exista proyección 2028.
- R512 Benavides suma venta 2027 pero no tiene stock inicial. Su abastecimiento viene en las llegadas.
