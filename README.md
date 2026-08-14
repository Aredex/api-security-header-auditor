# API Security Header Auditor

Pega una respuesta HTTP ficticia, declara el tipo de recurso y su sensibilidad, y recibe
hallazgos priorizados con contexto — no un veredicto de "seguro" o "inseguro".

**Demo:** <https://api-security-header-auditor.alexcuesta-dev.workers.dev> (el subdominio
`https://api-security-header-auditor.alexcuesta.dev` quedará activo cuando el orquestador del
portafolio adjunte el DNS; ver [`13-presentacion-portafolio.md`](./13-presentacion-portafolio.md)).

## El problema

Cabeceras HTTP ausentes o contradictorias exponen datos, permiten *clickjacking* o cachean
contenido sensible en proxies compartidos. Son errores difíciles de detectar a simple vista,
porque la respuesta "se ve bien" y el fallo solo aparece cuando alguien ya lo explotó.

## Lo que esta herramienta NO hace

**No certifica seguridad.** Un checklist universal de cabeceras no funciona: la misma
`Cache-Control: public` es correcta en un asset estático público y un incidente en un
endpoint de autenticación. Por eso cada hallazgo aquí incluye:

- un **nivel de confianza** explícito (`alta`, `media`, `baja`) — no todas las señales son
  igual de verificables solo con cabeceras;
- **evidencia** (qué cabecera exacta lo dispara);
- una **corrección de ejemplo con supuestos**, nunca una instrucción universal ("si tu app
  necesita X, entonces revisa Y" en vez de "haz siempre Z").

Ver [`08-seguridad-privacidad.md`](./08-seguridad-privacidad.md) para el threat model completo
de este riesgo (falsa certificación de seguridad / recomendaciones universales incorrectas).

## Demo en 30 / 90 segundos

- **0–30 s:** se carga un fixture de ejemplo con el CTA "Ejecutar escenario" visible. Al
  ejecutarlo, el motor determinista (Web Worker) analiza las cabeceras según el recurso
  declarado y devuelve hallazgos priorizados.
- **30–90 s:** el visitante abre un hallazgo (causa + evidencia + corrección), cambia el
  tipo de recurso o la sensibilidad declarada, vuelve a ejecutar y ve un resultado distinto, y
  exporta un informe (Markdown o JSON) sin crear cuenta.

Todo el análisis ocurre en el navegador. Nada de lo que pegues sale de tu dispositivo.

## Arquitectura

Aplicación 100% estática: React + TypeScript en el navegador, motor de reglas determinista
ejecutado en un Web Worker cancelable, sin backend propio.

```mermaid
flowchart LR
    V[Visitante] --> UI[React workbench]
    UI --> E[Web Worker / motor local]
    E --> F[Fixtures versionados]
    F --> UI
```

- `src/domain/` — reglas puras (`rules.ts`), motor (`engine.ts`), validación manual del
  contrato (`validate-input.ts`), exportación con redacción (`export.ts`).
- `src/worker/` — protocolo de mensajes y Web Worker cancelable.
- `src/adapter/` — adaptador remoto opcional, **desactivado por defecto** (kill switch): la
  herramienta nunca depende de un tercero para funcionar (ver ADR-002/ADR-003 en
  [`15-registro-decisiones.md`](./15-registro-decisiones.md)).
- `src/fixtures/` — 5 escenarios versionados: `happy-path`, `invalid-input`, `boundary`,
  `adversarial`, `dependency-down`.
- `src/ui/` — componentes accesibles (HTML nativo antes que ARIA).
- `contracts/` — `input.schema.json` y `output.schema.json` (JSON Schema, fuente de verdad).

Detalle completo en [`05-arquitectura-tecnica.md`](./05-arquitectura-tecnica.md).

### Por qué no se usa `ajv` en runtime

`ajv.compile()` genera código con `new Function(...)`, incompatible con una CSP estricta sin
`unsafe-eval`. El validador de `contracts/input.schema.json` está escrito a mano en
`src/domain/validate-input.ts`; `ajv` solo se usa en `tests/contract/` para comprobar que ese
validador manual no diverge del schema publicado.

## Empezar en local

```bash
pnpm install
pnpm dev          # http://127.0.0.1:20714
```

## Comandos

```bash
pnpm dev          # servidor de desarrollo
pnpm build        # typecheck + build de producción
pnpm typecheck    # tsc --noEmit
pnpm lint         # eslint (typescript-eslint + jsx-a11y + react-hooks)
pnpm format       # prettier --write
pnpm test         # vitest: unit + contrato + integración
pnpm test:e2e     # playwright: recorrido principal + casos límite
```

## Pruebas

| Capa | Qué cubre | Dónde |
|---|---|---|
| Unit | reglas puras, límites, parser de cabeceras, priorización | `tests/unit/` |
| Contrato | el validador manual no diverge de `contracts/*.schema.json` (verificado con `ajv` solo en test) | `tests/contract/` |
| Integración | Web Worker (cancelación, protocolo de mensajes), adaptador/fallback, UI (Testing Library) | `tests/integration/` |
| E2E | recorrido feliz 30/90 s + entrada inválida + contenido adversarial (XSS en cabecera) | `e2e/` (Playwright) |

No hubo usuarios humanos disponibles para las "5 pruebas observadas" que pide el plan de
lanzamiento del portafolio. La suite E2E (`e2e/main-flow.spec.ts`) es el sustituto automático
documentado: cubre el camino feliz y dos casos límite/adversariales de forma reproducible. Esto
**no** reemplaza pruebas con usuarios reales — se documenta así explícitamente, sin inventar
métricas de validación humana que no ocurrieron.

## Seguridad

- CSP restrictiva + `X-Frame-Options: DENY` + `X-Content-Type-Options: nosniff` +
  `Referrer-Policy` inyectadas por el Worker de despliegue (`worker-entry.js`), ya que la
  convención `_headers` de Cloudflare Pages no aplica a un despliegue de Worker + assets.
- Ninguna entrada del visitante se renderiza con `innerHTML` ni se ejecuta: todo el contenido
  pegado se trata como texto (ver fixture `adversarial` y su prueba E2E correspondiente).
- Nada se registra en consola ni en analítica: ni cabeceras, ni payloads, ni tokens.
- La exportación redacta cabeceras potencialmente sensibles (`Authorization`, `Cookie`,
  `Set-Cookie`, etc.) y se descarga como archivo adjunto.
- El adaptador remoto opcional está desactivado por defecto (kill switch) — ver
  `src/adapter/optional-adapter.ts`.

Detalle completo en [`08-seguridad-privacidad.md`](./08-seguridad-privacidad.md).

## Accesibilidad

HTML nativo antes que ARIA (`<details>` para hallazgos, `<fieldset>`/`<legend>` para el
contexto del recurso), foco visible, error enlazado al campo con resumen enfocable
automáticamente, `aria-live` en el estado de ejecución, `prefers-reduced-motion` respetado, y
`Escape` cancela una ejecución en curso desde cualquier punto del documento. Verificado con
Testing Library (nombres/roles) en `tests/integration/app.test.tsx`; queda pendiente una pasada
manual con VoiceOver y zoom 400% antes de considerar el checklist de
[`12-plan-lanzamiento.md`](./12-plan-lanzamiento.md) completo al 100%.

## Límites honestos

- El motor cubre un conjunto de reglas P0 documentado (~13 reglas); no es una auditoría
  exhaustiva de todas las cabeceras HTTP existentes.
- No puede confirmar desde las cabeceras si una respuesta realmente viaja por HTTPS: algunas
  reglas (p. ej. HSTS) lo señalan con confianza `media`, no `alta`.
- Cabeceras `Set-Cookie` repetidas se combinan de forma best-effort; casos muy atípicos de
  formato pueden no parsear igual que un navegador real.
- Sin persistencia entre sesiones: todo vive en memoria y se pierde al recargar (ver
  [`06-modelo-datos.md`](./06-modelo-datos.md)).

## Decisiones de diseño

Ver [`15-registro-decisiones.md`](./15-registro-decisiones.md) para los ADRs completos. Los más
relevantes:

- **ADR-001 — Sin VPS:** Cloudflare Pages fue la opción estándar del portafolio; este proyecto
  se desplegó como Worker + assets estáticos por límite de cuenta (20 proyectos Pages ya
  ocupados), con el mismo resultado para el visitante.
- **ADR-002 — Núcleo funcional:** las reglas de dominio son funciones puras
  `(sample, headers) => Finding | null`, sin estado ni I/O.
- **ADR-003 — Fixtures como fallback:** el modo determinista es el que se demuestra en
  producción; el adaptador remoto es un punto de extensión documentado, no una dependencia.

## Especificación completa

Este repositorio incluye el paquete de especificación completo que precedió a la
implementación (`00`–`16`), incluyendo investigación de mercado, PRD, UX, modelo de datos,
matriz de trazabilidad de requisitos y registro de decisiones. Empieza por
[`16-plan-maestro.md`](./16-plan-maestro.md).
