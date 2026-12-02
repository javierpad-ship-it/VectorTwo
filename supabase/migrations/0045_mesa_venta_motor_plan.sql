-- ===========================================================================================================================================
-- 0045 · M7 07j E1 (0.22.0 · M7 k): plan de mesa_venta_motor
-- ===========================================================================================================================================
-- Medición tras aplicar la 0044 en vector-two (2026-12-02, Y = 2026, k' = 2026-11, 12 cubetas, 47 cargas publicadas, ~0,93 M filas de
-- venta_stock_mensual): 16,2 s en frío y 8,0 s en caliente, con unos 325 000 buffers leídos y 150 MB de temporales. PostgREST corta a los 8 s
-- (statement_timeout de authenticator), así que «Recalcular Claudio» fallaba con datos reales. Causa: la función no se inlinea (lleva SET) y
-- su plan genérico estima pocas cargas, así que recorre venta_stock_mensual con bucles anidados por índice. Las mismas consultas sueltas
-- tardan ~3,5 s, y la función con enable_nestloop = off tarda 2,75 s (17 000 buffers).
--
-- Cambio: solo la configuración de la función (no cambia el cuerpo ni su contrato): sin bucles anidados salvo donde no hay alternativa
-- (el cruce por rango con las cubetas, 12 filas) y work_mem 64MB para que las agregaciones de ~260 000 filas no vayan a disco. Una sola
-- corrida a la vez por año (candado del servidor), así que el pico de memoria está acotado. Idempotente.
-- ===========================================================================================================================================

alter function public.mesa_venta_motor(jsonb) set work_mem = '64MB';
alter function public.mesa_venta_motor(jsonb) set enable_nestloop = off;

comment on function public.mesa_venta_motor(jsonb) is
  'M7 07j 0.22.0 (2.3): agregados de venta publicada para el motor Claudio, en un jsonb { anio, k_prima, cubetas, cargas (aaaa-mm -> carga publicada del rango leido), gml y tiendas (diccionarios), v [[i_gml, i_tienda, [u por cubeta], soles de Y ene-k, costo de Y ene-k, stock en k]], temporadas [[i_gml, temporada o null, pct_minoritaria]] }. p: anio, k_prima, cubetas [{c, desde, hasta}] (mas de 16 -> { codigo: demasiadas_cubetas, maximo: 16 }). Solo tiendas tipo Tienda (sin CD), unidades netas, sin tuplas en cero; nunca stock_valorizado. Temporada = la de la equivalencia con mas unidades en Y-2 e Y-1 (empate por codigo; sin venta, la de Y). work_mem 64MB y enable_nestloop off (0045: el plan generico con bucles anidados pasaba el limite de 8 s de PostgREST). Solo lectura. Solo service_role.';

-- ===========================================================================================================================================
-- Registro de esta migración (convención de la 0035: la última sentencia)
-- ===========================================================================================================================================
insert into public.migraciones_aplicadas (nombre, nota)
values ('0045_mesa_venta_motor_plan', 'M7 07j 0.22.0: mesa_venta_motor con work_mem 64MB y enable_nestloop off (16 s -> ~3 s medido en vector-two); sin cambio de cuerpo ni de contrato')
on conflict (nombre) do nothing;
