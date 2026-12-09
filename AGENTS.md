# TRUCK AND CAR — notas de desarrollo

Rebuild en Next.js 15 (App Router, TypeScript, Tailwind) + PostgreSQL de la app de gomería/taller
"TRUCK AND CAR". Toda la interfaz está en español.

## Cómo se levanta

```bash
docker compose -f docker-compose.base44.yml up -d --build
```

- `db` — PostgreSQL 16 (usuario/clave/base `truckcar`). Datos en el volumen `db_data`.
- `migrate` — servicio de una sola ejecución: `npm install` + `scripts/init-db.mjs`
  (crea el esquema idempotente desde `db/schema.sql` y siembra los usuarios).
- `web` — `next dev` en `0.0.0.0:3000` desde el código montado (hot reload con polling).

El esquema es idempotente (`CREATE TABLE IF NOT EXISTS`). Un cambio de esquema se agrega a
`db/schema.sql` con su `ALTER TABLE ... IF NOT EXISTS` y se aplica re-ejecutando
`docker compose ... run --rm migrate` (o reiniciando el servicio `migrate`).

## Usuarios sembrados

| usuario | contraseña | rol | acceso |
| --- | --- | --- | --- |
| `admin` | `1234` | admin | todo |
| `admin2` | `4132` | admin2 | limitado a Garaje 14 |
| `usertaller` | `4321` | user | operador |
| `usergomeria` | `4321` | user | operador |
| `garaje14` | `4213` | user | módulos básicos |

`lib/nav.ts` decide qué módulos ve cada usuario y `requireModule(href)` bloquea la ruta en el
servidor cuando el menú la oculta (las páginas lo llaman en lugar de `requireUser`): `admin` ve
todo; `usergomeria`/`usertaller` ven **Stock e Inventario** pero no **Stock de Artículos**;
`garaje14` ve Dashboard, Clientes, **Mantenimiento**, **Stock de Artículos** y **Caja y Ventas**;
`admin2` tiene esos mismos módulos más **Informes**, donde controla los cierres de caja de
`garaje14`. Todos entran al dashboard tras el login (`homeHref`). Los permisos finos viven en
`lib/permissions.ts` y el plan está en `docs/plan-acceso-modulos-stock.md`. Las contraseñas se
guardan con scrypt (`lib/auth.ts`).

## Verificación

- Typecheck: `docker compose -f docker-compose.base44.yml exec web npx tsc --noEmit`
- No hay suite de tests; la verificación es manual sobre `http://localhost:3000/login`.
- Un flujo completo: login → crear cliente → stock → trabajo con "Deuda" (crea la cuenta por
  cobrar y descuenta stock) → abono en Cuentas por Cobrar → caja (apertura, venta, cierre).

## Detalles que no se ven en los archivos

- **Sesión por cookie firmada** (`tc_session`, HMAC-SHA256 con `AUTH_SECRET`). Si `AUTH_SECRET`
  cambia, todas las sesiones se invalidan. La clave viene de `/run/base44/app.env`; el archivo
  `.env.base44-defaults` sólo aporta un valor de desarrollo cuando no hay secreto.
- **Server Actions necesitan el origen del preview**: el proxy sirve en `3000-<suffix>` mientras
  el Host interno es `3000-<sandbox>.e2b.app`. `next.config.mjs` agrega ese host a
  `allowedDevOrigins` y a `experimental.serverActions.allowedOrigins` **sólo** cuando
  `BASE44_PREVIEW_MODE === '1'`; sin la bandera ambas listas quedan vacías.
- **Login y logout son formularios POST normales** a `app/api/login` y `app/api/logout` (route
  handlers), no Server Actions. En `next dev` cada recompilación cambia los IDs de las Server
  Actions: una pestaña abierta desde antes enviaba un ID viejo, el POST devolvía 404
  ("Failed to find Server Action") y el navegador mostraba la pantalla de excepción en el cliente.
  Con un POST a un route handler el login nunca depende de un ID de acción.
- `app/global-error.tsx` reemplaza el error genérico de Next por un aviso con botón **Recargar**
  (pasa cuando la app se recompila con la ventana abierta).
- **Logo de la marca**: `public/logo-truckcar.png` es el isotipo (rombo "TC"), recortado y con
  fondo transparente para verse sobre el fondo oscuro. Lo usan `components/BrandLogo.tsx` (login,
  arriba del título "TRUCK AND CAR") y el encabezado de `components/Sidebar.tsx` (barra lateral y
  barra móvil). Si el archivo no está, el login cae al icono del camión de `lucide-react`, así
  nunca queda una imagen rota. La lista de "Usuarios de prueba"
  ya no se muestra en el login; las credenciales sembradas están en la tabla de arriba.
- **PWA instalable** (Android e iOS): `app/manifest.ts` publica `/manifest.webmanifest`
  (`name` "Truck and Car", `short_name` "Truck & Car", `display: standalone`), `app/icon.png` y
  `app/apple-icon.png` los maneja Next por convención, y los iconos del manifiesto están en
  `public/icons/` (192, 512 y maskable 512). `app/layout.tsx` agrega `appleWebApp`
  (`apple-mobile-web-app-capable`, título y barra de estado) y `themeColor`. El service worker
  `public/sw.js` lo registra `components/ServiceWorkerRegister.tsx`: en **desarrollo** se registra
  con `?env=development` y no intercepta nada (no rompe el hot reload); en **producción** precachea
  manifiesto, iconos, logo y `/offline`, y sirve cache-first sólo `/_next/static/*` y `/icons/*`.
  Las páginas y los datos nunca se cachean (llevan sesión y unidad); sin red, una navegación cae a
  `app/offline/page.tsx`. Al cambiar `public/sw.js`, subir `VERSION` para invalidar la caché vieja.
  Probar la instalación requiere `next build && next start` o el despliegue: `next dev` registra el
  SW en modo desarrollo, así que no cachea.
- **Condiciones de pago globales** (`PAYMENT_CONDITIONS` en `lib/constants.ts`): `EFECTIVO`, `DEUDA`,
  `QR` y `TRANSFERENCIA`. `Contado` ya no existe (el esquema migra `Contado` → `EFECTIVO` y
  `Deuda` → `DEUDA`). `paymentConditions(user)` (`lib/permissions.ts`) habilita las cuatro sólo para
  `admin`, `admin2`, `usergomeria`, `usertaller` y `garaje14`; el resto ve `BASIC_PAYMENT_CONDITIONS`.
  Los formularios de trabajos y clientes reciben esa lista, y `parsePaymentCondition` valida el POST
  en el servidor (un valor fuera de la lista cae en `EFECTIVO`). Sólo `DEUDA` genera la cuenta por
  cobrar; la caja cuenta como efectivo únicamente los trabajos con condición `EFECTIVO`.
- **Ingresos desglosados por método**: `/caja` muestra arriba las tarjetas *Total efectivo /
  transferencia / QR / deuda* del día, agrupando por método el `UNION` de
  `sales.payment_method`, `jobs.payment_condition` y `debt_payments.payment_method`
  (normalizado con `upper()`), y en la caja abierta el recaudado del turno por método junto al
  efectivo esperado para el arqueo. El informe `Cierre de Caja` (y la vista de admin2 en
  `GarageCashClose`) agrupa esos mismos tres orígenes por operario y método. Los informes
  `trabajos`, `gestion` y `cliente` aceptan `?cond=EFECTIVO|DEUDA|QR|TRANSFERENCIA`
  (`ReportMeta.conditions` en `lib/reports.ts`) y muestran la condición como etiqueta visible;
  en `debt_payments` el filtro compara `upper(payment_method)`, así "Transferencia" trae también
  los abonos cobrados de esa forma.
- Las acciones redirigen con `?msg=` / `?err=` (ver `lib/flash.ts`) y las páginas los muestran con
  el componente `Flash`. Es el mecanismo de confirmación que reemplaza los toasts del original.
- Al crear un trabajo con condición **Deuda** se crea automáticamente la cuenta por cobrar; al
  editar el trabajo se actualiza el saldo sólo si la cuenta sigue impaga. Al eliminar un trabajo se
  elimina su cuenta impaga asociada.
- El stock descuenta automáticamente por categoría (`SERVICE_TO_STOCK_CATEGORY`) y también por
  artículo elegido; editar un trabajo **no** vuelve a descontar stock.
- **Mano de obra y otros servicios**: debajo de los artículos, `components/JobForm.tsx` muestra dos
  bloques de filas libres (`components/JobExtraLines.tsx`) — *Mano de obra realizada* y *Otros
  servicios adicionales* — con descripción y costo, botón de eliminar por fila y botón para
  agregar. Se envían en los campos `labor` y `other` y se guardan como líneas de `job_items` con
  `kind = 'labor' | 'other'` (los servicios y artículos usan `kind = 'item'`), cantidad 1. El total
  del trabajo, la descripción y la cuenta por cobrar suman las tres clases de línea; sólo
  `kind = 'item'` descuenta stock. El bloque *Mano de obra realizada* lo ven `admin`, `admin2` y
  `garaje14`; para `usertaller` y `usergomeria` el formulario lo oculta (`showsLabor` en
  `lib/permissions.ts`, prop `hideLabor` de `JobForm`). *Otros servicios adicionales* lo ven
  todos los perfiles con acceso a trabajos. El informe `trabajos`, el reporte `cliente` y el `Cierre de Caja` muestran
  el desglose, y `/caja` lo muestra como pista en la tarjeta *Trabajos efectivo*.
- `pg` devuelve `numeric` como string y `date` como Date: `lib/db.ts` registra type parsers para
  que lleguen como `number` y `'YYYY-MM-DD'`.
- **Informes y Reportes** (`app/(app)/informes/page.tsx`): sin `?report=` muestra la grilla de
  ocho tarjetas; con `?report=<id>` renderiza el informe correspondiente. Cada informe vive en
  `components/reports/*Report.tsx` (server components que consultan `lib/db`) y comparte
  `ReportFilters` (cliente: navega con `router.push`, no con un GET que recarga el documento, porque
  el proxy de la vista previa devuelve al inicio), `ReportActions` (Exportar PDF / Imprimir con
  `window.print` y todos los `details` desplegados) y `ui.tsx` (`ReportFrame`, `Metric`, `Drill`).
  El drill-down usa `<details>` nativo, así funciona sin JS y se imprime completo.
- Filtros por operario: las tablas guardan el usuario en `created_by` (y `cash_sessions.owner_username`);
  `lib/reports.ts#operatorOptions` arma la lista con los usuarios y los valores ya usados.
- La importación de `pg` en `app/actions/jobs.ts` es sólo de tipos (`PoolClient`), para no romper
  la regla de `'use server'` de exportar únicamente funciones async.
- **Precios de artículos por rol**: `canEditPrices()` (`lib/auth.ts`) devuelve verdadero sólo para
  `admin` y `admin2`. En `components/JobForm.tsx` el precio de un ítem que vino del stock es de
  solo lectura para los operadores, y `app/actions/jobs.ts#withOfficialPrices` reescribe el
  `unit_price` con `stock_items.price` en el servidor (create y update), así un POST manipulado
  tampoco puede cambiar la tarifa. Los precios base se editan sólo desde `/stock` y
  `/stock/garaje14`, y únicamente con `admin`/`admin2` (ver `saveStock`).
- **Guardado sin duplicados**: las acciones ya terminan en `redirect` (POST/Redirect/GET), y tras
  guardar un trabajo se vuelve a `/taller` (no al detalle con el formulario cargado), así un F5 no
  reenvía nada. Todos los formularios usan `components/SubmitButton.tsx` (`useFormStatus`), que
  deshabilita el botón mientras la acción está en curso para cortar el doble clic.
- **Unidades de negocio aisladas** (`principal` | `garaje14`): `admin`, `usertaller` y `usergomeria`
  trabajan en `principal`; `admin2` y `garaje14` en `garaje14`. La unidad viaja en la sesión
  (`SessionUser.unit`) y **toda** consulta operativa filtra por `unit_id`; las altas lo escriben y
  los `UPDATE`/`DELETE` agregan `AND unit_id = <unidad>` como segunda barrera. Las tablas hijas
  (`client_vehicles`, `job_items`, `production_entries`) no llevan `unit_id`: se accede a ellas por
  el padre, que ya está filtrado. Una cookie sin unidad se invalida, así que un despliegue de este
  cambio obliga a iniciar sesión de nuevo. El detalle del plan está en
  `docs/plan-aislamiento-unidades.md`.
- **Inventarios separados por unidad**: `/stock` trabaja siempre con `unit_id = 'principal'` +
  `section = 'general'`, y `/stock/garaje14` con `unit_id = 'garaje14'` + `section = 'garaje14'`.
  `app/actions/stock.ts` resuelve la unidad desde la sección (nunca desde el formulario), exige que
  el usuario pertenezca a esa unidad (o sea `admin`) y filtra `UPDATE`/`DELETE` por
  `id + unit_id + section`: los dos inventarios no se mezclan nunca. El precio base sólo lo cambian
  `admin`/`admin2` (`canEditPrices`); para el resto el precio enviado se ignora.
- **Permisos por rol y usuario** (`lib/permissions.ts`): `canEditStock()` deja cargar y editar
  stock sólo a `admin` y `admin2`; para el resto `/stock` y `/stock/garaje14` son de sólo lectura,
  y `app/actions/stock.ts` rechaza las escrituras. `jobOwnerScope()` limita a `usertaller` y a
  `usergomeria` a sus propios trabajos (lista, detalle, edición, borrado y dashboard).
  `clientVisibilitySql()` usa `clients.created_by` (columna nueva, vacía en las filas viejas =
  compartidas): los clientes del administrador y de admin2 se comparten dentro de la unidad y los
  de un operario sólo los ve quien los creó. En `garaje14`/`admin2` el módulo de trabajos se llama
  **Mantenimiento** (`workshopLabel`), su formulario oculta servicios y checklist
  (`usesMaintenance`) y `garaje14` no registra ventas (`canRegisterSales`, también validado en el
  servidor). El antiguo módulo `/cierre-caja` ahora redirige a `/informes`, donde admin2 ve los
  cierres de `garaje14` (`components/reports/GarageCashClose.tsx`).
  `showsVehicles()` oculta el apartado de **Vehículos** (formulario de alta/edición y panel del
  detalle) a `garaje14` y `admin2`; el resto lo sigue cargando. Como esos formularios no envían el
  campo `vehicles`, `updateClient` sólo sincroniza vehículos cuando el campo llegó (si no, borraría
  los ya cargados). `typesStockCategory()` hace que `admin2` escriba la **Categoría** del artículo
  como texto libre en `/stock/garaje14`; `admin` mantiene el selector `STOCK_CATEGORIES`.
- **Respaldos** (`scripts/backup.sh`, `scripts/restore-db.sh`, `scripts/restore-app.sh`): corren en
  el host con Docker, no dentro de un contenedor. `backup.sh` hace `pg_dump -Fc` con
  `docker compose exec db` (usa `$BASE44_CONFIG_ROOT/docker-compose.base44.yml` si existe, si no el
  compose del repo; proyecto `app`) y verifica el archivo con `pg_restore -l`; el respaldo de código
  es un `tar.gz` del árbol sin `node_modules`, `.next`, `.git`, `backups` ni `restores`. Todo va a
  `backups/` (ignorado por git, 14 archivos por tipo, `BACKUP_KEEP` lo cambia). `restore-db.sh`
  pide confirmación, guarda `backups/db/pre-restore-<fecha>.dump` antes de tocar nada, hace
  `DROP SCHEMA public CASCADE` + `CREATE SCHEMA public` y restaura con `pg_restore
  --single-transaction`; si el dump es de un esquema viejo hay que correr `run --rm migrate`
  después. Nunca usar `docker compose down -v`: borra el volumen `db_data` y con él los datos.
- **Respaldo automático y módulo `/respaldos`**: el servicio `backup` del compose
  (postgres:16-alpine, `TZ=America/Asuncion`, código montado en `/app`) corre
  `scripts/backup-schedule.sh`, que compara la hora cada 20 s y una vez por día, **de lunes a
  sábado** a las 20:00 (`BACKUP_AT`, el domingo no corre; `date +%u` distingue el día), ejecuta
  `scripts/backup-run.sh all` con `BACKUP_ORIGIN=auto` (los archivos llevan `-auto-` en el nombre). `backup-run.sh` es la versión que corre dentro del contenedor: usa
  `pg_dump "$DATABASE_URL"` y `tar` (busybox, soporta `--exclude`). El servicio `web` instala
  `postgresql-client` al arrancar (`apk add`) para que la página **Historial de Respaldos**
  (`/respaldos`, sólo `admin`) pueda crear una copia con el mismo script desde
  `lib/backups.ts#runBackup` + `app/actions/backups.ts#createBackupNow`. `lib/backups.ts#listBackups`
  lee `backups/db` y `backups/app` y marca como automáticas las copias con `-auto-`; la página
  muestra archivo, tipo, origen, fecha y tamaño. Si `pg_dump` no está en el contenedor, el botón
  devuelve el error del script en el aviso `?err=`. Cada fila de la base ofrece **Descargar**:
  `app/api/respaldos/[name]/route.ts` sirve el `.dump` (sólo `admin`, valida que el nombre sea un
  archivo real de `backups/db` y responde 404 a rutas con `/` o `..`) para guardarlo fuera del
  entorno, porque `backups/` no está en git y desaparece si el sandbox se recrea.
  **Descarga automática**: `components/AutoBackupDownload.tsx` (montado en `app/(app)/layout.tsx`
  sólo para `admin`) consulta `app/api/respaldos/auto/route.ts` cada 60 s; pasada la hora
  (`backupDue()` en `lib/backups.ts`, siempre en zona `America/Asuncion`) el route crea la copia
  del día con `runBackup('auto')` si todavía no existe y devuelve su nombre, y el navegador la
  descarga una sola vez por dispositivo (`localStorage` `tc-auto-backup:<archivo>`). Sin una
  pestaña abierta no hay descarga: el navegador no puede bajar archivos por su cuenta.
- **Alcance de los informes**: `reportScope(session)` (`lib/reports.ts`) devuelve la unidad del
  usuario y `''` para el rol `admin`. Con `''` las consultas de los ocho informes se leen como
  `($n = '' OR unit_id = $n)` y `operatorOptions('')` lista los operarios de todas las unidades, así
  el administrador audita cualquier unidad (por ejemplo `user=garaje14`) desde Informes y Reportes.
  El `Cierre de Caja` de admin2 es el informe `caja` con unidad y operario `garaje14` fijos.
