# Despliegue en producción: Vercel + PostgreSQL gestionado

La app es Next.js 15 (App Router) con PostgreSQL. El build de producción (`npm run build`) no
necesita base de datos: todas las páginas que consultan datos se renderizan en cada petición, así
que Vercel puede construirla sin variables y conectar la base en runtime.

> El preview de Base44 (`next dev` en el sandbox) es un entorno de desarrollo. La dirección
> `truck-and-car-7f720ac6.base44.app` no la sirve este despliegue: en Vercel la app queda en
> `<proyecto>.vercel.app` o en el dominio propio que se le asigne.

## 1. Base de datos gestionada

Crear una base PostgreSQL en Neon o Supabase (plan gratuito sirve para empezar) y copiar la
cadena de conexión. Dos detalles:

- **Usar el pooler**, no la conexión directa: las funciones de Vercel abren muchas conexiones
  cortas y el Postgres gratuito tiene un límite bajo. En Neon es el host que termina en
  `-pooler`; en Supabase es el puerto `6543` (modo *Transaction*).
- **TLS obligatorio**: agregar `?sslmode=require` al final de la URL. Si el proveedor usa un
  certificado propio y la conexión falla por certificado, usar `?sslmode=no-verify`.

## 1. Crear el esquema y los usuarios

Se ejecuta una sola vez, desde una copia del repo (con Node 22):

```bash
npm install
DATABASE_URL='postgres://...?sslmode=require' npm run db:init
```

`scripts/init-db.mjs` aplica `db/schema.sql` (idempotente) y siembra los usuarios de prueba.
Se puede volver a correr sin riesgo cuando se agregue un `ALTER TABLE` al esquema.

## Variables de entorno en Vercel

| Variable | Valor |
| --- | --- |
| `DATABASE_URL` | cadena del Postgres gestionado, con `?sslmode=require` |
| `AUTH_SECRET` | clave aleatoria y propia: `openssl rand -base64 48` |

`AUTH_SECRET` firma la cookie de sesión: si cambia, todos los usuarios deben volver a entrar.
No usar el valor de desarrollo de `.env.base44-defaults`.

Si el proveedor usa un certificado que Node no reconoce y la conexión falla por TLS, cambiar a
`?sslmode=no-verify` en `DATABASE_URL` (el tráfico sigue cifrado, sólo no se valida el
certificado del servidor).

## Publicar

1. Importar el repositorio en Vercel. Detecta Next.js solo: no hace falta `vercel.json`, ni
   `output: standalone`, ni un `Dockerfile`.
- Build: `npm run build`. Node 22.
- Cargar `DATABASE_URL` y `AUTH_SECRET` en *Settings → Environment Variables* (Production y
  Preview) antes del primer deploy, porque las páginas consultan la base en cada request.
2. Deploy. Cada push a `main` vuelve a desplegar.
3. Entrar con `admin` / `1234` y **cambiar la contraseña de todos los usuarios sembrados** desde
   *Usuarios* (el script `scripts/init-db.mjs` siembra contraseñas de desarrollo conocidas).

## Cambios de esquema

`db/schema.sql` es idempotente. Para aplicar un cambio al Postgres de producción:

```bash
DATABASE_URL='postgres://...?sslmode=require' npm run db:init
```

Conviene correrlo desde una máquina con Node 22 (no hace falta la app corriendo). El script crea
lo que falte, no borra datos y no pisa usuarios existentes.

## PWA

`public/sw.js` sólo precachea en producción, así que el primer deploy ya deja la app instalable.
Al cambiar el archivo, subir `VERSION` para invalidar la caché anterior.

## Respaldos

La app no incluye respaldo automático: usar los respaldos del proveedor de Postgres (Neon y
Supabase los incluyen; conviene activar el plan con retención).

## Si falla la conexión a la base

- `self-signed certificate in certificate chain` o similar: el proveedor usa una CA propia; cambiar
  `?sslmode=require` por `?sslmode=no-verify` en `DATABASE_URL`.
- `too many connections`: estás usando la conexión directa; cambiar al host/puerto del pooler.
