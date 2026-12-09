# CLAUDE.md

Contexto para Claude Code al trabajar en este repo.

## Proyecto

Panel **interno** de Inmobiliaria Lamelas: los vendedores cargan y gestionan propiedades con fotos. Lo que se publica acá aparece en el sitio público `lamelas-web` (repo `../lamelas-web`).

Ya **no usa Supabase**. Todos los datos, la sesión y las fotos viven en el backend propio `back-lamelas` (repo `../back-lamelas`). Los documentos que lo indican explícitamente describen el MVP original y se conservan como historia. La fuente de verdad técnica es `../back-lamelas/docs/api-spec.md`, `../back-lamelas/src/modules/` y el código actual de este repo.

## Stack

Next.js 16 (App Router, TypeScript) · React 19 · Tailwind + shadcn/ui · Zod · API propia (`back-lamelas`).

## Comandos

```bash
npm run dev          # desarrollo (puerto 3000)
npm run build        # build de producción (correr antes de dar por terminado)
npm run lint         # ESLint
npx tsc --noEmit     # chequeo de tipos
```

Requiere `back-lamelas` corriendo en `API_URL` (por defecto `http://localhost:3001`).

## Integración con back-lamelas

1. **Next es intermediario (BFF): el navegador nunca habla con la API.** Las cookies de sesión son `sameSite=lax` y `httpOnly`, así que solo el servidor de Next las puede reenviar. Toda llamada sale de un Server Component, una Server Action o el middleware.
2. **Transporte:** `src/lib/api.ts` (`apiFetch`, `startSession`, `endSession`, `getCurrentUser`). Reenvía las cookies del usuario, manda el header `X-CSRF-Token` en los métodos que mutan y traduce el error de la API a `ApiError`. Nada más habla con la API directamente.
3. **Sesión:** el `middleware.ts` es el que renueva el access token (es el único lugar que siempre puede escribir cookies). `apiFetch` reintenta un refresh solo si el contexto puede persistir las cookies nuevas: el refresh **rota** el token y guardar mal el nuevo cierra la sesión.
4. **Adaptación obligatoria:** ningún componente ve el formato de la API. `src/lib/queries.ts` traduce camelCase → snake_case y los `numeric` que viajan como string. Si cambia la API, se toca solo ese archivo.
5. **Fotos:** subida directa a Cloudflare R2 con URL firmada. `src/lib/upload-photos.ts` pide las URLs (`presign`), el navegador hace el `PUT` a R2 —el único destino externo que toca el browser, porque R2 no usa cookies— y después se confirman (`confirm`). La API asigna orden y portada, y al borrar limpia el objeto en R2.
6. **Imágenes:** la API devuelve la **URL absoluta** ya resuelta. `imageUrl()` quedó como identidad para no tocar los componentes. El host de R2 está en `remotePatterns` de `next.config.ts`.
7. **Altas (FORM-UNICO-01):** el alta de propiedad es un solo `POST` con todos los campos, los datos internos (`datos_internos`) y, si es admin, el responsable (`user_id`). Los botones son **Publicar / Guardar cambios** y **Guardar como borrador** (`intent` en el form). Si falta algo para publicar, la API responde 422 `INCOMPLETE` con los campos; el form los lista y lleva al primero. `src/lib/completitud.ts` es una copia de las reglas de la API solo para guiar. Ver `src/actions/properties.ts`.
8. **Adjuntos del chat (única excepción al punto 1):** `src/app/api/chat-media/[conv]/[id]/route.ts` pide a la API un link firmado de 5 minutos (con la sesión, vía `apiFetch`) y redirige el navegador a `API_PUBLIC_URL ?? API_URL` + `/v1/media/:id?exp&firma`. El archivo baja directo de la API sin cookies, así no pasa por Vercel (tope de 4,5 MB por respuesta). La autorización sigue en la API: sin sesión válida no hay link.
9. **Invitaciones:** no hay auto-registro. Un admin invita y la persona entra por `/aceptar-invitacion?token=`.
10. **App instalable y push (PUSH-PWA-01):** `src/app/manifest.ts` + `public/sw.js` (solo muestra avisos y abre el panel; **no cachea páginas**). `sw.js` y `/manifest.webmanifest` están fuera del `matcher` del middleware (si no, redirigen al login y la app no se instala) y `sw.js` se sirve sin caché. La suscripción la arma el navegador (`src/lib/pwa.ts`) y viaja a la API por Server Action (`src/actions/push.ts`). Al cerrar sesión, `signOut` da de baja el dispositivo con el endpoint que manda el form de `nav-user.tsx`.

## Reglas del proyecto

1. **La autorización vive en la API (RLS en Postgres).** Los checks de UI son cosmética: nunca asumir que alcanzan.
2. **Mutations solo por Server Actions** en `src/actions/`, siempre validadas con Zod (schemas en `src/lib/validations/`). Lecturas en Server Components vía `src/lib/queries.ts`.
3. **Nada de credenciales de la API en código cliente.** No hay claves en el bundle: la sesión es por cookie.
4. **Fotos:** resize client-side (máx. 1600px, WebP) antes de subir, máx. 20 por propiedad, una sola portada.
5. **Campos obligatorios de propiedad (FORM-UNICO-01):** para **guardar como borrador** alcanza con título, operación, tipo y precio. Para **publicar** (cualquier estado que no sea `borrador`) se exigen los obligatorios de la captación según el tipo y la operación: los valida la API (`back-lamelas/src/modules/properties/completitud.ts`, 422 `INCOMPLETE`). `src/lib/completitud.ts` es una copia solo para guiar en el formulario: si cambian las reglas, cambiar las dos. No agregar `required` en el HTML: el formulario marca con `*` y la API decide. Una publicada vieja a la que le faltan datos sigue publicada (badge "Faltan datos"); al editarla solo se bloquea si el cambio vacía un obligatorio. `monoambiente` ya no es un tipo (es departamento con `dormitorios = 0`) y hay tipo `quinta`. Llaves, visitas y el detalle de la garantía especial («qué pide el propietario», `garantia_detalle`) van en `datos_internos` (tabla aparte que nunca sale al sitio ni a Martina). Labels y listas en `src/lib/types.ts`. El **admin gestiona (edita/elimina/cambia estado) todas** las propiedades del tenant, no solo las propias (gate de UI = `isOwner || esAdmin`).
6. **Mobile-first.** Los vendedores cargan desde el celular; probar todo formulario en viewport móvil.
7. **shadcn/ui es la única librería de componentes y lucide-react la única de íconos.** No instalar otras; si falta un componente, componerlo con primitivas shadcn/ui + Tailwind. Colores y tokens en `src/app/globals.css`: tema de tweakcn (nov 2026, primario teal `#00857A`, radio `0.5rem`). `docs/design-system.md` describe el verde original y quedó como historia en lo visual.
8. UI y textos en **español (Argentina)**. Código (variables, funciones) en inglés; los campos de la API están en español — respetarlos.

## Estructura

Rutas en `src/app/` con grupos `(auth)` (público) y `(app)` (protegido por `middleware.ts`), acciones en `src/actions/`, acceso a datos en `src/lib/api.ts` (transporte) y `src/lib/queries.ts` (consultas + adaptación), tipos del dominio en `src/lib/types.ts`.

Secciones del panel, todas dentro de `(app)`:

| Ruta | Qué es |
| --- | --- |
| `/` | Inicio: saludo, cuatro contadores que linkean a listados filtrados, últimas consultas y últimas propiedades. Se arma con `getResumen()`. |
| `/propiedades`, `/mis-propiedades`, `/propiedades/[id]`, `/propiedades/nueva` | Catálogo interno y alta/edición. El alta se llama **"Nueva captación"** en la UI (la ruta sigue siendo `/propiedades/nueva`). **Formulario único** (FORM-UNICO-01 + FORM-UI-01): campos de la captación en seis secciones plegables con su estado en vivo ("Faltan N" / "Completa", misma cuenta que la API), columna lateral con el avance, responsable (solo admin), estado al publicar y botones en escritorio, y barra inferior con "Faltan N datos" en el celular; botones Publicar / Guardar como borrador; Ambientes, Comodidades y Servicios como badges con ícono (`src/lib/iconos-caracteristicas.ts`). Precios con `$` (pesos) o `USD` (`formatPrice`). Filtros incl. **dormitorios** (con Monoambiente), **edificio** y atajo **Borradores**; badges "Borrador · faltan N datos" y "Faltan datos". Form con sección de alquiler condicional + mapa Leaflet + sección **Edificio** (edificio y unidad). `nueva?desde=<id>` precarga los datos de otra propiedad. El admin edita/elimina cualquier propiedad del tenant. |
| `/propiedades/edificios` | Edificios que agrupan unidades; renombrar y borrar solo admin. |
| `/consultas`, `/consultas/[id]`, `/consultas/nueva` | Bandeja de leads con tres vistas (lista, tabla y **Pipeline**; la elección vive en las cookies `vista` y `vista_consultas`, `src/lib/vista.ts`). Filtros por texto, estado, canal, clasificación y vendedor (en Pipeline solo texto, canal y vendedor). **Pipeline (PIPELINE-KANBAN-01, `components/leads/pipeline-board.tsx`):** una columna por etapa (`ETAPAS` en `types.ts`), arrastre con la API nativa de HTML5 en escritorio y "Mover a…" en el celular; optimista, vuelve atrás si la API falla; Ganada abre el diálogo de cierre y Perdida pide el motivo; Dormida/Ganada/Perdida plegadas. Un vendedor solo mueve las suyas (la API lo valida igual). **Detalle:** ficha del lead arriba (FICHA-LEAD-01, `lead-ficha.tsx`: la genera Martina de noche, el responsable o un admin la corrige y lo corregido queda marcado), etapa con su tiempo (`lead-etapa-select.tsx`), reasignación, notas e **historial** (cambios de etapa, avances viejos y notas, `lead-historial.tsx`; ancla `#avances` para los avisos viejos) y el chat con el agente en formato WhatsApp (`components/leads/chat-thread.tsx`: separadores por día, respuestas citadas con salto al original, anuncio de origen, adjuntos: imagen, audio, video y PDF). Desde 2026-12-09 el panel no carga avances ni clasificación potencial/fantasma: mover de etapa es el avance y el que no responde queda Dormida. |
| `/captaciones`, `/captaciones/[id]` | **Historial de solo lectura** (FORM-UNICO-01, 2026-11-23): las captaciones cargadas antes del formulario único. Fuera del menú, de la barra inferior y del "+"; se llega por URL. `/captaciones/nueva` redirige a `/propiedades/nueva` y `/captaciones/[id]/editar` al detalle. El código del formulario (`components/captaciones/`, `src/lib/captacion.ts`, `actions/captaciones.ts`) sigue, sin pantalla de alta. Las propiedades nuevas se cargan en "Nueva captación" (`/propiedades/nueva`), que arma el mismo **mensaje para el grupo** (`src/lib/mensaje-grupo.ts`, en la ficha y la edición). |
| `/notificaciones` | Avisos internos del usuario (la campanita de la barra superior muestra los últimos 6, con los críticos sin leer fijados arriba). Además, la asignación de una consulta llega por correo al vendedor (ver `/configuracion/correos`). |
| `/configuracion/equipo` | Usuarios e invitaciones (solo admin). Suspendidos en rojo; por usuario, **Probar correo** (sale directo por SMTP y muestra la respuesta del servidor) y **Probar notificación** (sigue el envío hasta 30 s), en `components/team/probar-envios.tsx`. |
| `/configuracion/incidentes`, `/configuracion/incidentes/[id]` | Incidentes del agente de WhatsApp: errores de n8n, n8n caído, WhatsApp desconectado (solo admin). |
| `/configuracion/correos` | Interruptores de los correos de operación (hoy: "te asignaron una consulta") y últimos envíos (solo admin). |
| `/configuracion/integraciones` | API keys del sitio y del agente, con scopes (solo admin). `/configuracion` redirige acá. |
| `/analiticas` | Resumen y analíticas de consultas (solo admin). |
| `/feedback`, `/feedback/[id]` | Canal del equipo: errores, problemas y sugerencias que todos ven y responden en hilo. El estado lo cambia el admin; el autor puede marcar lo suyo como resuelto. Se refresca solo (`components/auto-refresh.tsx`). |
| `/probar-agente` | Probador web de Martina con sesiones separadas (solo admin). |
| `/whatsapp/conectar` | Conexión y estado de WhatsApp mediante Zernio (solo admin). |
| `/clientes`, `/clientes/[id]` | Vista previa con datos de ejemplo; no persiste clientes todavía (solo admin). |
| `/perfil` | Datos de la propia cuenta y **Avisos de consultas nuevas** (PUSH-PWA-01): notificación al celular, correo o los dos (nunca ninguno), botón **Instalar app** y lista de dispositivos. La notificación solo se prende desde la app instalada. |

Notas de estructura que conviene tener a mano:

- **El inicio es `/`.** No hay redirect a `/propiedades`: el login, el alta por invitación y el middleware mandan todos a la raíz.
- **Rutas mudadas:** `/equipo`, `/incidentes`, `/feedback/sugerencias` y `/feedback/reportes` redirigen a su lugar nuevo desde `next.config.ts` (hay links viejos guardados en avisos de la campanita).
- **Las pantallas de admin (grupo `(admin)`: `/configuracion/*`, `/analiticas`, `/clientes`, WhatsApp) hacen `redirect("/")` si el rol no alcanza.** Es cosmética: la API rechaza igual a un vendedor (regla 1). Sirve para no mostrarle una pantalla de error a quien se metió por la URL.
- **Navegación en `src/components/nav/app-nav.tsx`:** armada sobre el bloque `sidebar-03` de shadcn (`src/components/ui/sidebar.tsx`, copiado del registro oficial junto con `sheet`, `tooltip` y `separator`). Barra fija en escritorio y cajón (`Sheet`) en móvil, con submenús colgando de Propiedades, Consultas, WhatsApp y Configuración (Equipo, Incidentes, Integraciones; con el contador rojo de incidentes críticos). El layout `(app)/layout.tsx` resuelve `getCurrentUser()` una vez, le pasa nombre y rol a la navegación, lee la cookie `sidebar_state` en el server para que la barra no parpadee y envuelve todo en `SidebarProvider` + `SidebarInset`. Los archivos de `components/ui/` que vienen del registro no se editan a mano: para personalizar, componer arriba.
- **No editar `components/ui/sidebar.tsx` para cambiar estilos.** Los radios salen del tema (`--radius`) y `tw-animate-css` se importa en `globals.css` (anima diálogos, menús, tooltips y el cajón).
- **Celular (< md):** navegación con barra inferior (`components/nav/barra-inferior.tsx`: Inicio, Propiedades, botón "+" con accesos de alta, Consultas con contador, Menú que abre el cajón); el encabezado muestra la marca en vez de la hamburguesa. La barra se oculta en los formularios de alta/edición (lista `OCULTA_EN`), que tienen su barra de guardar fija abajo. Los filtros de listados usan `components/filtros-plegables.tsx` (búsqueda a la vista + panel inferior). En pantallas táctiles `globals.css` lleva botones/campos a 44px y los campos a 16px (sin zoom de iOS). Usar `env(safe-area-inset-bottom)` en todo lo fijo abajo.
- **Modo claro/oscuro (TEMA-OSCURO-01):** `next-themes` en `components/theme-provider.tsx` (arranca en claro, guarda la elección en `localStorage` como `lamelas-panel-tema`) y botón sol/luna en la barra superior (`components/nav/selector-tema.tsx`). La paleta `.dark` de `globals.css` va dentro de `@media screen`, así el reporte impreso sale siempre claro. Los tonos fijos de Tailwind de los avisos suaves (`-50/-100/-200`, `-700/-900` de amber, red, emerald, sky, etc.) se redefinen en oscuro: no hace falta agregar `dark:` en cada componente, pero un color fijo nuevo fuera de esos tonos sí lo necesita.
- **Orden de fotos (FOTOS-ORDEN-01):** `photo-manager.tsx` ordena arrastrando (escritorio) o con flechas (celular) y guarda la lista completa con `reorderPhotos` → `PATCH /v1/properties/:id/images/order`. El orden es optimista: se mueve al instante y vuelve atrás si la API falla.
- **Micro-interacciones:** viven en `globals.css` (capa `components`) apuntando a los `data-slot` de shadcn (botón que se hunde al presionar, sombra en hover, menús, sidebar), más la clase `tarjeta-interactiva` para tarjetas clicables y `src/app/(app)/template.tsx` para la entrada suave de cada pantalla. Respetan `prefers-reduced-motion`.
- **`src/app/not-found.tsx`** cubre el 404 y también los 403: cuando alguien pide una propiedad o una consulta que no le corresponde, `queries.ts` devuelve `null` y la página llama a `notFound()`, para no delatar qué hay cargado del otro lado.
- **`src/components/pagination.tsx`** es compartido (consultas, propiedades, feedback, notificaciones, incidentes); recibe `basePath`. Páginas numeradas con saltos (`paginasVisibles`): dos vecinas por lado en escritorio, una en el celular. Los componentes por sección viven en `src/components/{properties,leads,team,settings}/`.
- **Acciones por dominio:** `src/actions/{auth,properties,images,profile,leads,team,api-keys,notifications,edificios,captaciones}.ts`.
- **La campanita vive en el layout de `(app)`**: las actions que cambian avisos revalidan con `revalidatePath("/", "layout")`. `getResumenNotificaciones()` nunca lanza (devuelve vacío): un error ahí dejaría todo el panel sin poder usarse.

## Al terminar una tarea

`npm run lint && npx tsc --noEmit && npm run build` sin errores. Si el cambio depende de datos reales, verificar que `back-lamelas` esté corriendo.
