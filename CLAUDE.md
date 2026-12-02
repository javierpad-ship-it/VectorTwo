@AGENTS.md

# Vector2 · notas para Claude Code

- Lee `docs/PLAN.md` antes de tocar nada: ahí están las fases, el modelo de datos, los roles y la metodología módulo por módulo.
- Equipo de agentes en `.claude/agents/`: `arquitecto` → `datos` → `backend` + `frontend` → `qa` → `documentador`. Cada módulo pasa por ese ciclo y termina en un hito que Javier valida antes de abrir el siguiente.
- El agente `arquitecto` diseña siempre con el modelo `opus` (fijado en `model` de `.claude/agents/arquitecto.md`; al lanzarlo con la herramienta Agent, pasar además `model: "opus"`). Aplica a toda especificación nueva y a toda revisión de diseño; no depende del modelo de la sesión. (Hasta el 2026-10-16 era `fable`; Javier lo cambió a `opus`.)
- El agente `seguridad` corre siempre con el modelo `sonnet` (fijado en `model` de `.claude/agents/seguridad.md`; al lanzarlo con la herramienta Agent, pasar además `model: "sonnet"`). Es solo lectura: reporta hallazgos y `backend`/`datos` los corrigen. (Hasta el 2026-10-16 era `opus`; Javier lo cambió a `sonnet`.)
- El agente `arquitecto-revisor` (segunda opinión independiente sobre las fichas del arquitecto: omisiones, riesgos, casos borde) corre siempre con el modelo `opus` (fijado en `model` de `.claude/agents/arquitecto-revisor.md`; al lanzarlo con la herramienta Agent, pasar además `model: "opus"`). Es solo lectura: entrega feedback y el `arquitecto` (opus) ajusta la ficha. Se usa después de cada ficha grande y antes de construir.
- Los agentes que programan (`datos`, `backend`, `frontend`) corren siempre con el modelo `opus`, no con el de la sesión (fijado en `model` de `.claude/agents/{datos,backend,frontend}.md`; al lanzarlos con la herramienta Agent, pasar además `model: "opus"`). (Hasta el 2026-11-10 heredaban el modelo de la sesión; Javier pidió que la programación se haga con `opus`.)
- El agente `pruebas` (pruebas integrales de punta a punta según `docs/pruebas/plan-integral.md`) corre siempre con el modelo `haiku` (fijado en `model` de `.claude/agents/pruebas.md`; al lanzarlo con la herramienta Agent, pasar además `model: "haiku"`). Es solo lectura: no usa el MCP de Supabase, no escribe en producción y entrega un informe VERDE/ÁMBAR/ROJO. Va después de `qa` y `seguridad`, antes de cada publicación, y después de cada push. (Desde el 2026-12-02, pedido de Javier.)
- Dominio en español (tablas, columnas, rutas, UI, commits). Commits con prefijo de módulo: `M1: ...`.
- Seguridad: datos solo con `supabaseAdmin()` desde route handlers; cada handler empieza con `requireUser` / `requirePlanner` / `requireAdmin`. RLS activo sin políticas.
- Migraciones en `supabase/migrations/`, idempotentes, aplicadas con el MCP de Supabase al proyecto `vector-two` (nunca a `lukers-compras`, que es Vector-One).
- `npm run lint`, `npx tsc --noEmit`, `npx vitest run` y `npm run build` deben pasar antes de cada commit.
- Nada de datos reales de Lukers en el repo (`datos/` está ignorada).
- Al terminar cualquier tanda de commits, decirle a Javier la versión vigente (`APP_VERSION` en `src/lib/version.ts`), que es la que verá al pie del menú.
