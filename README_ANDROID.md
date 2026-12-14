# Mis Horas Médicas — Compilar el `.apk` en Android Studio

Este proyecto incluye un envoltorio nativo Android en `android_app/` (Java + WebView + puente nativo para Voz y Notificaciones locales), sin necesidad de instalar Node.js ni Capacitor.

## 1. Configurar la URL del servidor Django

Abre `android_app/app/src/main/res/values/strings.xml` y ajusta `server_url` según dónde esté corriendo tu backend Django:

- **Emulador de Android Studio (Django corriendo en tu PC):**
  ```xml
  <string name="server_url">http://10.0.2.2:8000/</string>
  ```
- **Teléfono físico en el mismo Wi-Fi que tu PC:**
  Reemplaza por la IP local de tu computador (ejemplo):
  ```xml
  <string name="server_url">http://192.168.1.50:8000/</string>
  ```
- **Servidor desplegado en Render (recomendado para uso diario):**
  ```xml
  <string name="server_url">https://tu-app.onrender.com/</string>
  ```

Si pruebas localmente contra tu PC, recuerda levantar Django escuchando en todas las interfaces:

```powershell
python backend/manage.py runserver 0.0.0.0:8000
```

## 2. Abrir y compilar en Android Studio

1. Abre **Android Studio**.
2. Selecciona **Open** y elige la carpeta **`android_app/`** (no la raíz `Proyecto Horas`).
3. Espera a que Android Studio descargue Gradle y termine la sincronización.
4. En el menú superior ve a:
   **Build ➔ Build Bundle(s) / APK(s) ➔ Build APK(s)**.
5. Cuando termine la compilación, haz clic en **locate** en la notificación para encontrar el archivo `app-debug.apk` (en `android_app/app/build/outputs/apk/debug/app-debug.apk`).

## 3. Características nativas incluidas en `android_app/`

- **Voz nativa (`TextToSpeech`):** Puente Java `window.HorasAndroid.speak(...)` configurado en español (`es-CL` / `es-ES`) a velocidad pausada (`0.9`).
- **Recordatorios reales (`AlarmManager` + `ReminderReceiver`):** Programa notificaciones de Android 24 horas antes y 2 horas antes de cada cita médica, incluso con la aplicación cerrada.
- **Pantalla sin marco web y alto contraste:** Tema oscuro `#0B0F19` con barra de progreso y pantalla de error con botón grande **"Reintentar"** en `#FACC15`.
- **Navegación nativa:** Deslizar hacia abajo para recargar (`SwipeRefreshLayout`) y doble toque atrás para salir.
