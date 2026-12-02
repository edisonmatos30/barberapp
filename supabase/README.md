# Guía Rápida de Supabase (Sin CLI ni Edge Functions)

No necesitas instalar Supabase CLI ni desplegar ninguna Edge Function. Todo funciona 100% desde el **SQL Editor** de tu navegador.

## Paso 1: Instalar la Base de Datos en 1 clic
1. Entra a tu proyecto en [Supabase](https://supabase.com/) → **SQL Editor → New Query**.
2. Copia y pega el contenido completo de **`supabase/INSTALL_ALL.sql`** y presiona **Run**.

*(Ese único archivo ya incluye todas las tablas, seguridad RLS, planes iniciales, RPCs del portal público, cobros POS y sistema de invitaciones por enlace).*

## Paso 2: Convertirte en Super Admin (1 sola línea)
1. Abre tu aplicación (en local o en Cloudflare Pages), entra a `/register` y crea tu usuario con tu correo y contraseña.
   > No necesitas completar el wizard de negocio si esa cuenta será solo tu Super Admin (o puedes saltarlo).
2. Ve al **SQL Editor** en Supabase y ejecuta esta **única línea** con tu correo:

```sql
SELECT public.promote_super_admin_by_email('tu-correo@ejemplo.com');
```

3. Cierra sesión (o recarga) e inicia sesión de nuevo: entrarás directo a **`/super-admin`**, donde podrás ver todos los negocios, gestionar suscripciones, registrar pagos y entrar en **Modo Soporte** a cualquier cliente.

## Paso 3: Conectar Cloudflare Pages
En **Cloudflare Dashboard → Pages → Settings → Environment variables**, agrega:
- `VITE_SUPABASE_URL` = URL de tu proyecto Supabase (**Project Settings → API**)
- `VITE_SUPABASE_ANON_KEY` = `anon public` key

Y en **Supabase → Authentication → URL Configuration**, agrega tu dominio `https://tu-proyecto.pages.dev` en **Site URL** y **Redirect URLs**.

> **¿Cómo invitan empleados los dueños de negocios?**
> Desde **Configuración → Equipo y Roles → Invitar usuario**, el sistema genera un enlace único (`/invitacion/...`) con botón directo para enviarlo por WhatsApp. El barbero o cajera abre el link, crea su propia contraseña y entra automáticamente con su rol asignado.
