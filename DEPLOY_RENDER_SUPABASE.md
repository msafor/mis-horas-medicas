# Despliegue en Supabase + Render

Esta guía deja el backend Django (`backend/`) y la app web (`www/`) funcionando en **Render** con base de datos **PostgreSQL en Supabase**, igual que tu app de finanzas.

## 1. Obtener la URL de base de datos en Supabase

1. Entra a tu proyecto en [Supabase](https://supabase.com/dashboard) (o crea un proyecto nuevo).
2. Haz clic en **Connect** (o ve a **Project Settings ➔ Database**).
3. Copia la cadena de conexión **Session Pooler** (puerto `5432`, compatible con IPv4 desde Render), con formato similar a:
   ```text
   postgresql://postgres.TU_PROYECTO:TU_CLAVE@aws-0-us-west-1.pooler.supabase.com:5432/postgres
   ```
   *(Reemplaza `[YOUR-PASSWORD]` por la contraseña real de tu base de datos).*

## 2. Desplegar en Render

1. Sube este proyecto a un repositorio en GitHub.
2. En [Render](https://dashboard.render.com/), elige **New ➔ Web Service** (o **New ➔ Blueprint** si quieres usar `render.yaml` automáticamente).
3. Configura los parámetros del servicio:
   - **Runtime:** `Python 3`
   - **Build Command:** `bash backend/build.sh`
   - **Start Command:** `gunicorn --chdir backend config.wsgi:application`
4. En **Environment Variables**, agrega:
   - `DATABASE_URL` = tu URI PostgreSQL de Supabase
   - `DJANGO_DEBUG` = `False`
   - `DJANGO_SECRET_KEY` = una clave aleatoria segura (o generada por Render)
   - `PYTHON_VERSION` = `3.12.8`
5. Despliega y comprueba que `https://tu-app.onrender.com/api/health/` responda `{"status": "ok"}`.

## 3. Conectar el APK Android a Render

1. Abre `android_app/app/src/main/res/values/strings.xml` y reemplaza `server_url` por la URL de tu servicio en Render:
   ```xml
   <string name="server_url">https://tu-app.onrender.com/</string>
   ```
2. Abre `android_app/` en **Android Studio** y genera el instalador desde **Build ➔ Build Bundle(s) / APK(s) ➔ Build APK(s)**.
