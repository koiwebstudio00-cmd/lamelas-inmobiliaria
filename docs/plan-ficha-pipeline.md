# Plan de implementación — Ficha del lead y pipeline de ventas (entrega 1)

Fecha: 2026-12-09. Estado: **fases 1 a 5 implementadas y commiteadas en `dev` el 2026-12-09 (Tanda A: `back-lamelas`; Tanda B: `lamelas-agent`, `lamelas` y docs), sin push ni deploy. Falta la fase 6 (prueba a mano de Cacho).** Guía de deploy: `back-lamelas/docs/deploy-tanda-2026-12-09.md`. Decisiones D1–D12 confirmadas. IDs: `FICHA-LEAD-01` y `PIPELINE-KANBAN-01`.

Decisiones tomadas durante la implementación (Tanda A, 2026-12-09; a confirmar por Cacho):
- **Migración escrita a mano.** `migrate dev --create-only` propuso, además de lo nuestro, ~150 sentencias de drift viejo (FKs, índices trgm, renombres). Se descartaron; la migración `20261209050707_lead_etapas_fichas` solo tiene lo de este plan. El drift sigue ahí y conviene revisarlo aparte.
- **Sincronía `estado` ↔ `etapa` por trigger** (`leads_etapa_sync`, en los dos sentidos): `/v1` puede seguir escribiendo `estado` y la etapa se acomoda, y viceversa. Equivalencias: con_agente y para_contactar → `nueva`; ganada → `ganada`; perdida → `perdida`; el resto → `en_contacto`. En el alta, si la etapa viene explícita manda ella (migración `20261209080000`).
- **Cambios de `estado` que ve `/v1`** (consecuencia de la sincronía): una derivación deja la consulta en `nueva` (antes `en_contacto` aunque nadie la hubiera contactado); tomarla la pasa a `en_contacto` (antes no tocaba el estado); la carga manual nace `en_contacto`. El backfill cambió el estado de 90 consultas (41 nueva → en_contacto, 49 en_contacto → nueva).
- **"Por atender" y el pedido de avance** miran la etapa (para_contactar, en_seguimiento, visita, negociación). Las dormidas ya no cuentan; unas 84 que antes se excluían por `fantasma` y no son dormidas pasan a pedir avance.
- **La reactivación de una dormida (y de una perdida por no responder) ocurre al abrir la conversación** (`POST /agent/conversations`), no al registrar el mensaje: n8n decide si Martina contesta con el `bot_activo` de esa respuesta, y así contesta el mismo mensaje. Cierra la derivación pendiente como rechazada.
- **Recontacto solo sale de dormida** (409 si no). `con_agente` no se puede elegir a mano (400). Al mover desde el panel una consulta sin tomar a una etapa de trabajo, el responsable la toma (silencia a Martina).
- **Las derivaciones siguen moviendo consultas ganadas o perdidas** a para_contactar, como hacía `/v1`.
- **La derivación por seguimiento sin respuesta (→ dormida) sigue mandando el aviso y el correo de asignación.** Pendiente de decidir si se silencia.
- **Fichas pendientes excluye el probador** (canal web con `canal_ref`). `lead_ficha_propiedades` lleva `tenant_id` propio para la policy.
- **Campos nuevos en las respuestas de leads en camelCase** (`etapa`, `motivoPerdida`, `etapaDesde`, `recontactoVenceAt`), como el resto de `/leads`; `ficha_corta`, `ficha` e `historial` en snake_case como los otros agregados.
- **Backfill:** `motivo_perdida` queda null en 3 perdidas viejas sin avance que lo diga. Conteos finales: con agente 459, para contactar 71, en seguimiento 340, visita 3, negociación 3, ganada 16, dormida 524, perdida 35.
- Tipos de notificación nuevos `recontacto_respondio` y `recontacto_vencido`: el panel ya les puso etiqueta e ícono (Tanda B).

Decisiones tomadas durante la implementación (Tanda B, 2026-12-09; a confirmar por Cacho):
- **El modelo de la ficha se llama por HTTP** (`/v1/chat/completions` con `response_format` json_schema estricto) y no con el nodo de agente de n8n: así el schema se cumple siempre y no hay tools en juego. Para el modo estricto se quitan del schema los límites (`maxLength`, `maxItems`) que OpenAI no acepta; los recorta `normalizeFicha` y, de nuevo, el backend. Corre de a 5 consultas con 1 s de pausa, 3 reintentos y 50 por ejecución; tiempo máximo 30 min. Mismo modelo que el resumen (`gpt-4.1-mini`).
- **La vista Pipeline tiene su propia cookie** (`vista_consultas`), porque la preferencia `vista` (lista/tabla) se comparte con propiedades y feedback, donde no hay pipeline. Al elegir lista o tabla la cookie se borra.
- **En Pipeline se ocultan los filtros de estado, clasificación y pendientes**: las columnas ya son el estado. La búsqueda, el canal y el vendedor siguen.
- **El panel deja de cargar avances y clasificación**: se borraron `lead-avances`, `lead-clasificacion-select`, `lead-estado-select` y `lead-perfil` con sus actions. La API los sigue aceptando por `/v1`. El badge de lista, tabla e inicio pasa a ser la etapa.
- **Ubicación de la ficha:** en el celular va antes del chat; en escritorio, primera en la columna lateral (el chat ocupa la columna ancha). Sin conversación (carga manual), el aviso dice que la completa el equipo y ofrece "Completar a mano".
- **Corregir la ficha** edita la ficha completa en el lugar y la manda canónica; el backend marca como humanas solo las rutas que cambiaron. Las listas se editan como texto (coma o una por línea) y se convierten al guardar.
- **Notas e historial en una sola tarjeta:** el formulario de nota arriba y la línea de tiempo (etapas, avances viejos, notas) abajo; las notas ya no se listan aparte. La tarjeta de etapa conserva el ancla `#avances` para los avisos viejos.
- **Recontactar** desde una dormida deja el comentario "Recontacto en frío"; en el pipeline, una tarjeta en recontacto ofrece "Contestó" para pasarla a seguimiento (además del paso automático cuando el lead escribe).
- **No se pudo probar en el navegador**: la base local solo tiene usuarios reales y no hay usuarios de prueba del seed. La verificación quedó en lint, tipos, build y los 482 tests del backend; la recorrida visual es parte de la fase 6.

Repos: `back-lamelas` (API), `lamelas` (panel), `lamelas-agent` (Martina y n8n).
Flujo: todo en `dev`. Cacho prueba a mano. Recién después pasa a `main` y se despliega.
Migraciones: siempre con `prisma migrate dev --create-only` y revisión del SQL (regla 4 del backend).

---

## Objetivo

El objetivo de fondo es que Martina **conozca a cada lead**: qué busca, qué se le mandó, qué
consultó, en qué quedó y cómo avanzó, para poder ofrecerle algo más adelante y fidelizarlo.
Se construye por entregas, juntando datos reales antes de pasar a lo complejo.

**Entrega 1 (este plan):**
1. **Ficha del lead** generada por Martina con una automatización diaria, visible y corregible en el panel.
2. **Pipeline de ventas**: una sola etapa por lead, con vista kanban, que cada vendedor mueve según su avance.
3. **Registro de cada cambio de etapa**, para medir tiempos y conversión desde el primer día.

**Fuera de esta entrega:** cruce de propiedades nuevas con búsquedas, búsquedas activas,
plantillas de WhatsApp para recontactar (F5-N8N) y el agente interno para admins. Ver
"Entregas siguientes".

## Por qué (datos de la copia local, 1451 consultas de jul a 12/10/2026)

- **"En contacto" no refleja contacto.** La derivación de Martina pasa el lead a `en_contacto`
  sea cual sea el motivo. 575 derivaciones fueron "seguimiento sin respuesta" y **530 de las 878
  consultas en contacto son fantasmas que dejaron de responder**.
- **Los avances casi no se usan.** 64 de 1451 consultas (4%) tienen alguno. "Visita agendada"
  y "No califica" nunca se usaron. Los vendedores escriben el estado en notas ("No contestó",
  "En negociación", "Ganada").
- **Cinco ejes que se pisan:** estado, clasificación, temperatura, último avance y estado de la
  conversación.
- **La ficha está incompleta y no guarda historia.** El perfil vive en la conversación y se pisa.
  Operación 85%, zona 77%, tipo 42%, dormitorios 35%, presupuesto 7%, urgencia 0%. Solo el 7%
  tiene perfil completo para buscar. Las propiedades enviadas solo están en el texto del chat.
- Etapas reales en los chats: 240 solo saludaron, 979 conversaron, 49 pidieron visita,
  79 preguntaron requisitos, 1 habló de reserva.

## Decisiones (todas confirmadas por Cacho el 2026-12-09)

| # | Tema | Propuesta |
|---|---|---|
| D1 | Derivación por "seguimiento sin respuesta" | **Decidido (2026-12-09): etapa `dormida`.** No va a la cola del vendedor ni pide avance, pero queda visible para que un vendedor la retome en frío con algo personalizado (usando la ficha). Si el lead vuelve a escribir, se reabre en **Con el agente** |
| D2 | Visita | **Decidido (2026-12-09).** Una sola etapa (agendada o realizada). "Visita realizada" se usó 6 veces |
| D3 | Consultas del vendedor que se enfrían | **Postergado al CRM completo (2026-12-09).** En esta entrega el vendedor marca lo mínimo: sin botón "No contesta", sin reglas de enfriamiento. Solo mueve la etapa cuando quiere; lo demás lo mueven las transiciones automáticas |
| D4 | Horario de la ficha | **Decidido (2026-12-09).** Todos los días a las 03:00 (Tucumán). Solo leads con mensajes nuevos desde su última ficha |
| D5 | Leads que solo saludaron | **Decidido (2026-12-09).** No generan ficha (1 mensaje del lead o menos) hasta que escriban algo más |
| D6 | Columnas plegadas en el kanban | **Decidido (2026-12-09).** Dormidas, Ganada y Perdida van plegadas. Ganada y Perdida muestran solo los últimos 30 días |
| D7 | Quién ve qué | **Decidido (2026-12-09).** El vendedor ve las suyas (las mismas reglas de `GET /leads`). El admin ve todas y filtra por vendedor |
| D8 | Corrección de la ficha | **Decidido (2026-12-09).** El vendedor puede corregir cualquier campo. Lo corregido queda marcado y la automatización no lo pisa |
| D9 | Martina en el chat | **Decidido (2026-12-09).** Sin cambios de prompt en esta entrega. La ficha sale de la automatización |
| D10 | Recontacto de dormidas | **Decidido (2026-12-09, Cacho):** el vendedor toma una dormida y la contacta en frío. Si en 24 horas no hubo respuesta ni cambios, pasa sola a **Perdida · No responde**. Si contesta, se reactiva (ver "Flujo de recontacto") |
| D11 | Las 24 horas del recontacto | **Decidido (2026-12-09): 24 horas hábiles**, con el mismo calendario que el tiempo de espera de las derivaciones (`minutosHabilesEntre`). Un recontacto del viernes no vence el sábado |
| D12 | Perdida · No responde que vuelve a escribir | **Decidido (2026-12-09):** se reabre en **Con el agente**, igual que una dormida |

---

## Modelo: etapas

| Etapa (`lead_etapa`) | Qué significa | Cómo se llega | `estado` equivalente |
|---|---|---|---|
| `con_agente` | Martina lo está atendiendo | Alta por WhatsApp o web con agente. Reapertura (D1) | `nueva` |
| `para_contactar` | Derivado o asignado, nadie lo tomó | Derivación de Martina (salvo D1). Alta por formulario web | `nueva` |
| `en_seguimiento` | Un vendedor lo tomó | Toma del lead o del chat. Alta manual | `en_contacto` |
| `visita` | Visita coordinada o hecha | El vendedor lo mueve | `en_contacto` |
| `negociacion` | Requisitos, papeles, reserva | El vendedor lo mueve | `en_contacto` |
| `ganada` | Cerró venta o alquiler | El vendedor lo mueve (diálogo de cierre actual) | `ganada` |
| `dormida` | No respondió; se puede retomar en frío | Derivación por seguimiento sin respuesta (D1) | `en_contacto` |
| `recontacto` | Un vendedor tomó una dormida y la está contactando en frío | El vendedor toma o mueve una dormida (D10) | `en_contacto` |
| `perdida` | Cerró sin operación, con motivo | El vendedor lo mueve | `perdida` |

Motivo de pérdida (`lead_motivo_perdida`): `no_responde`, `no_le_interesa`, `no_califica`,
`fuera_de_alcance`, `otro`.

- **"Fantasma" deja de ser un eje.** El que no responde queda en `dormida`; si se descarta, el motivo es `no_responde`. La columna
  `clasificacion` sigue existiendo por las analíticas, pero el panel deja de pedirla.
- **La temperatura y el motivo de derivación** se muestran como badges en la tarjeta, no son etapas.
- **Compatibilidad `/v1`:** `estado` no se borra. Se mantiene sincronizado con la etapa (tabla de
  arriba) en el mismo service que cambia la etapa. Filtros, analíticas y el sitio siguen andando.
  `PATCH /leads/:id` con `estado` sigue aceptado y mapea a la etapa más cercana.
- **Avances:** se dejan de crear desde el panel. `lead_avances` queda como historial de solo lectura
  y se muestra en la línea de tiempo. El pedido automático de avance pasa a mirar la etapa: aplica a
  `para_contactar`, `en_seguimiento`, `visita` y `negociacion`, y se reinicia con cada cambio de
  etapa.

## Modelo: ficha

Una versión por generación (historia completa). El panel muestra la última.

```
busca:        operacion, tipos[], uso (vivienda|comercial), ciudad, zonas[],
              presupuesto { min, max, moneda }, dormitorios_min, requisitos[]
situacion:    para_quien, urgencia, forma_de_pago, garantia, tiene_para_vender
propiedades:  [{ slug | referencia, titulo, relacion: enviada|consultada|le_interesa|descartada|visito,
                 motivo, fecha }]
en_que_quedo, proximo_paso, falta_saber[]   (lo que conviene preguntar)
temperatura, clasificacion
```

- Lo desconocido va en `null` o lista vacía. Misma regla que el resumen: solo lo que la persona dijo.
- El backend resuelve cada `slug` a `property_id` al guardar, para poder linkear en el panel.
- `campos_humanos[]`: rutas de los campos que corrigió un vendedor (D8).

## Flujo de recontacto (D10)

1. Martina deriva por "seguimiento sin respuesta" → la consulta queda en **Dormidas**, asignada al
   vendedor que le tocó en el reparto, sin pedido de avance.
2. El vendedor la toma (botón "Recontactar" en la tarjeta o arrastrándola) → pasa a **Recontacto**.
   La tarjeta muestra cuánto falta para que venza ("vence en 18 h").
3. El vendedor la contacta en frío, por el WhatsApp de la inmobiliaria o por su cuenta.
4. Qué puede pasar:

| Qué pasa | Resultado | ¿Marca el vendedor? |
|---|---|---|
| Nadie contesta en 24 h y nadie movió la tarjeta | **Perdida · No responde**, sola, con aviso al vendedor | No |
| El lead contesta por el WhatsApp de la inmobiliaria | **En seguimiento**, sola, con aviso al vendedor | No |
| El lead le contesta al vendedor por otro lado (teléfono, WhatsApp personal) | El vendedor arrastra la tarjeta a la etapa que corresponde: **En seguimiento**, **Visita**, **Negociación**, **Ganada** o **Perdida** con motivo. Ese movimiento es "contestó + avance" en un solo gesto. Comentario opcional | Sí, un movimiento |
| El lead le escribe a Martina antes de que un vendedor la tome (sigue en Dormidas) | **Con el agente**: Martina retoma con todo el historial | No |

En celular, la tarjeta en Recontacto tiene un botón **"Contestó"** que abre las mismas etapas.

---

## Fase 1 — Base de datos (`back-lamelas`) ✅ hecha 2026-12-09

1. Enums `lead_etapa` y `lead_motivo_perdida`.
2. `leads`: columnas `etapa` (not null, default `con_agente`), `motivo_perdida` (nullable),
   `etapa_desde` (timestamptz), `recontacto_vence_at` (timestamptz, nullable). Índice `(tenant_id, etapa, ultima_actividad_at desc)`.
3. Tabla `lead_etapa_cambios`: `id`, `tenant_id`, `lead_id`, `de`, `a`, `motivo_perdida`, `comentario`, `origen` (`humano` | `agente` | `sistema`),
   `user_id` (nullable), `created_at`. Índice `(lead_id, created_at desc)`.
4. Tabla `lead_fichas`: `id`, `tenant_id`, `lead_id`, `version`, `ficha` jsonb, `origen`
   (`agente` | `humano`), `campos_humanos` text[], `hasta_mensaje_id` bigint, `user_id` (nullable),
   `created_at`. Único `(lead_id, version)`. Tabla `lead_ficha_propiedades` (`ficha_id`, `property_id`,
   `relacion`) para consultar "a quién se le mandó esta propiedad" más adelante.
5. **Backfill de etapas** con las reglas de la tabla de etapas y D1. Con la copia local da
   aproximadamente: con agente 459, para contactar ~100, en seguimiento ~300, visita ~3,
   negociación 3, ganada 16, perdida 35, dormidas ~530. Un `lead_etapa_cambios` de origen
   `sistema` por lead, con comentario "Migración inicial".
6. RLS: las dos tablas nuevas copian las policies de `leads` (admin todo el tenant, agente lo que ve).
   `lead_fichas`: el contexto `agent` puede insertar y leer. Tests de aislamiento entre tenants y
   entre vendedores (`permisos-rls.md` §6).

## Fase 2 — API (`back-lamelas`) ✅ hecha 2026-12-09

Panel (sesión):
- `GET /v1/leads`: suma `etapa`, `motivo_perdida`, `etapa_desde`, `ficha_corta` (una línea armada de
  `busca`) y filtro `etapa`.
- `GET /v1/leads/pipeline`: conteo por etapa + primeras N tarjetas por columna (`limit_por_etapa`,
  default 30), con los mismos filtros que `/leads` (`assigned_to`, `canal`, `q`). Ganada y perdida
  solo últimos 30 días (D6). Paginación por columna con `etapa` + `page`.
- `PATCH /v1/leads/:id/etapa` `{ etapa, motivo_perdida?, comentario?, operacion_cierre?,
  propiedad_cierre_id?, marcar_propiedad? }`. Reglas: `perdida` exige motivo; `ganada` reutiliza la
  lógica de cierre actual. Sincroniza `estado`, escribe `lead_etapa_cambios`, reinicia el reloj de
  avance, emite `lead.updated`. Toma el lead si lo mueve su responsable y no estaba tomado.
- `GET /v1/leads/:id`: suma `etapa`, `motivo_perdida`, `ficha` (última versión, con `property`
  resuelta en cada propiedad), `historial` (cambios de etapa + avances viejos + notas, ordenados).
- `PATCH /v1/leads/:id/ficha`: corrección humana. Crea versión nueva con `origen = humano` y
  acumula `campos_humanos`.

Transiciones automáticas (en los services existentes):
- Alta: WhatsApp/web con agente → `con_agente`; formulario web → `para_contactar`; manual → `en_seguimiento`.
- Derivación de Martina → `para_contactar`, salvo `seguimiento_sin_respuesta` → `dormida` (D1).
- Toma (`/leads/:id/take`, `/conversations/:id/take`) → `en_seguimiento` si estaba en `con_agente` o `para_contactar`.
- Mensaje nuevo del lead con la consulta en `dormida` → `con_agente` (origen `sistema`).
- Un vendedor que toma una `dormida` → `recontacto`, con `recontacto_vence_at` = ahora + 24 horas hábiles (D11).
- Mensaje nuevo del lead por el número de la inmobiliaria con la consulta en `recontacto` → `en_seguimiento` (origen `sistema`) y aviso al vendedor. Martina no responde porque el chat está tomado.
- Worker (el mismo de los avances): `recontacto` vencida sin mensajes del lead ni cambios de etapa → `perdida` + `no_responde` (origen `sistema`) y aviso al vendedor.
- Mensaje nuevo del lead con la consulta en `perdida · no_responde` → `con_agente` (D12).

Agente (API key, contexto `agent`):
- `GET /v1/agent/fichas/pendientes?limit=50` → leads con conversación, más de 1 mensaje del lead (D5)
  y mensajes posteriores a `hasta_mensaje_id` de su última ficha (o sin ficha).
- `GET /v1/agent/leads/:id/ficha-contexto` → última ficha (con `campos_humanos`), resumen de la
  conversación y mensajes desde `hasta_mensaje_id` (todo el chat si es la primera).
- `PUT /v1/agent/leads/:id/ficha` `{ ficha, hasta_mensaje_id }` → versión nueva `origen = agente`.
  El backend respeta `campos_humanos`: si la ficha nueva los cambia, conserva el valor humano.

Contrato: actualizar `api-spec.md` §8 y `lamelas-agent/docs/contrato-agente-api.md`. Test de
integración por endpoint y por transición automática.

## Fase 3 — Automatización de la ficha (`lamelas-agent`) ✅ hecha 2026-12-09

1. `agent-contract/ficha.schema.json` (structured outputs, modo estricto, el modelo de la sección
   "Modelo: ficha") y `agent-contract/prompt-ficha.md`. Reglas heredadas del prompt del resumen:
   solo lo que la persona dijo, no borrar lo sabido salvo corrección explícita, no inventar slugs,
   no tocar `campos_humanos`. Las propiedades enviadas salen de los mensajes del agente que
   contienen links o slugs de la web.
2. Workflow nuevo `lamelas-agente-fichas` en `build-n8n.mjs`: Schedule Trigger diario a las 03:00
   (D4) → `pendientes` → por lead: `ficha-contexto` → modelo con el schema → `PUT ficha`. Errores al
   workflow de errores existente (incidentes). Mismo modelo que usa el resumen.
3. Backfill: correr el workflow a mano por tandas hasta vaciar `pendientes`.
4. Tests en `agent-contract/` como los de `summary-tools`.

Martina en el chat no cambia (D9).

## Fase 4 — Panel (`lamelas`) ✅ hecha 2026-12-09

**Pipeline** (`/consultas`, nueva opción "Pipeline" en el `VistaToggle`, junto a Tabla y Cards):
- Escritorio: nueve columnas con contador; Dormidas, Ganada y Perdida plegadas (D6). Scroll horizontal.
- Tarjeta: nombre, canal, `ficha_corta` o propiedad consultada, vendedor, días en la etapa, badges
  (quiere visitar, temperatura, "esperando avance"). Clic → detalle.
- Mover: arrastre con la API nativa de HTML5, igual que `photo-manager.tsx` (sin librerías nuevas).
  Optimista con vuelta atrás si la API falla. Soltar en Ganada abre el diálogo de cierre actual;
  en Perdida, un selector de motivo de un toque.
- Celular: chips de etapa con contador arriba y la lista de esa etapa abajo. En cada tarjeta,
  "Mover a…" abre un panel inferior con las etapas. Sin arrastre.
- Filtros: los mismos de hoy (vendedor solo para admin, canal, búsqueda) en `filtros-plegables`.

**Detalle de la consulta** (`/consultas/[id]`):
- Arriba, la **ficha** reemplaza a `lead-perfil.tsx`: bloques Busca, Situación, Propiedades
  (enviadas, consultadas, le interesaron, descartó y por qué, con link a la propiedad), En qué quedó,
  Próximo paso y Falta saber. Pie: "Actualizada por Martina el …" o "Corregida por …". Botón
  "Corregir" que edita en el lugar. Sin ficha: aviso "Martina la genera durante la noche".
- El selector de estado y el bloque de avances se reemplazan por el **selector de etapa**.
- **Línea de tiempo**: cambios de etapa, avances viejos y notas, en una sola lista.
- El badge "Fantasma" y el selector de clasificación se ocultan del detalle (D1).

Adaptación en `src/lib/queries.ts` y tipos en `src/lib/types.ts`. Mutaciones por Server Actions
con Zod (`src/actions/leads.ts`). Probar en viewport móvil.

## Fase 5 — Reglas y documentación ✅ hecha 2026-12-09

- `back-lamelas/CLAUDE.md` regla 9 y `lamelas/CLAUDE.md` (tabla de secciones): etapas, ficha y
  compatibilidad con `estado`.
- `lamelas-agent/docs/features.md`: workflow de fichas.
- Guía de deploy `back-lamelas/docs/deploy-tanda-AAAA-MM-DD.md` (migraciones + backfill + workflow).

## Fase 6 — Verificación (Cacho)

1. Backfill de etapas sobre la copia local y revisar los conteos por columna.
2. Workflow de fichas a mano sobre 20 leads variados; comparar ficha contra chat.
3. Mover tarjetas en escritorio y celular, con un vendedor y con admin (que cada uno vea lo suyo).
4. Cierre ganada y perdida desde el kanban.
5. Lead en `dormida` que vuelve a escribir por el probador → vuelve a Con el agente.
6. `npm run lint && npx tsc --noEmit && npm run build` en panel y backend, `npm test` en backend.

---

## Qué datos deja la entrega 1

- Tiempo en cada etapa y conversión entre etapas, por vendedor y por canal (`lead_etapa_cambios`).
- Motivos de pérdida reales en vez de "fantasma".
- Qué propiedades se mandaron a quién y cuáles interesaron o se descartaron (`lead_ficha_propiedades`).
- Demanda real: qué se busca, dónde y con qué presupuesto (`lead_fichas`).

Esos datos son la base de las entregas siguientes.

## Entregas siguientes (no implementar ahora)

- **Entrega 2 — Cruce de publicaciones:** búsquedas activas a partir de la ficha, cruce al publicar
  una propiedad, lista de "leads que buscan algo así" en la propiedad y aviso al vendedor. Requiere
  revisar los módulos que mencionó Cacho antes de empezar.
- **Recontacto por Martina:** plantillas de WhatsApp (F5-N8N) para escribir fuera de las 24 horas.
- **Agente interno para admins:** responde preguntas y sugiere mejoras de proceso con datos reales
  (etapas, tiempos, demanda, motivos de pérdida).
- **Martina completa la ficha en el chat:** priorizar presupuesto y tipo cuando falten.
