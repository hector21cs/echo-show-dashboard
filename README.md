# Panel personalizado para Echo Show 8 (2025)

Panel táctil a pantalla completa (sin barra de búsqueda) con estética **Obsidiana Cálida**, pensado para el **Echo Show 8 (2025)** (`1340 × 800 px`, Vega OS) mediante una **Skill privada de Alexa** (`Alexa.Presentation.HTML`).

Incluye:
- Reloj en vivo y saludo dinámico.
- Tiempo real de **Portugalete** mediante Open-Meteo (gratuito y sin clave).
- **Agenda de hoy** desde tu **Google Calendar**.
- **Tareas pendientes** y **Lista de la compra** interactivas desde **Google Tasks** (puedes marcarlas tocando la pantalla del Echo).
- Todo alojado en la nube gratis, **sin necesidad de dejar el PC encendido**.

---

## Probar el panel ahora mismo en tu PC

1. Abre una terminal en la carpeta del proyecto (`E:\Proyectos Hector\echo-show-dashboard`) y ejecuta:
   ```powershell
   node scripts/preview.mjs
   ```
2. Abre en tu navegador: `http://127.0.0.1:4173`
3. Verás el tiempo real de Portugalete y datos de ejemplo (*Modo demo*).
4. Cuando tengas tu URL y token de Google Apps Script (Paso 2), puedes pulsar el icono de **engranaje** abajo a la izquierda para conectar tu cuenta real en el navegador del PC.

---

## Paso 1: Publicar la web en GitHub Pages (`hector21cs`)

> **Importante:** Este repositorio no contiene contraseñas ni claves privadas. Tu URL y token de Google se guardarán únicamente dentro de tu Skill privada de Amazon (Paso 3).

1. Crea un repositorio nuevo en GitHub llamado `echo-show-dashboard` bajo tu cuenta `hector21cs`.
2. Sube el proyecto desde PowerShell:
   ```powershell
   git remote add origin https://github.com/hector21cs/echo-show-dashboard.git
   git push -u origin main
   ```
3. Publica solo la carpeta `web/` en la rama `gh-pages` ejecutando:
   ```powershell
   git subtree push --prefix web origin gh-pages
   ```
4. En GitHub entra en **Settings → Pages**, elige **Deploy from a branch** → rama `gh-pages` (`/ (root)`) y guarda.
5. En un par de minutos tu panel estará activo en:
   `https://hector21cs.github.io/echo-show-dashboard/`

---

## Paso 2: Conectar Google Calendar y Google Tasks (Google Apps Script)

1. En tu app o web de **Google Tasks**, crea una lista llamada **`Compra`** (si no existe ya) y añade algunos productos. Tus otras tareas irán en tu lista principal habitual.
2. Entra en [script.google.com](https://script.google.com/) con tu cuenta de Google y pulsa **Nuevo proyecto**.
3. Borra el contenido que viene por defecto y pega el contenido de [`google-apps-script/Code.gs`](google-apps-script/Code.gs).
4. En la línea `var API_TOKEN = ...`, sustituye `'CAMBIA_ESTE_TOKEN_POR_UNO_LARGO_Y_SECRETO'` por una clave secreta inventada por ti (sin espacios, por ejemplo `mi_clave_echo_849201`).
5. En el menú izquierdo, junto a **Servicios**, pulsa **+** y añade **Tasks API**.
6. Arriba a la derecha pulsa **Implementar → Nueva implementación**:
   - **Tipo:** Aplicación web.
   - **Ejecutar como:** Yo.
   - **Quién tiene acceso:** Cualquier usuario.
7. Pulsa **Implementar**, autoriza los permisos de Calendar y Tasks cuando Google te lo pida, y copia la **URL de la aplicación web** (termina en `/exec`).

---

## Paso 3: Crear la Skill privada en Alexa Developer Console

La Skill será **privada en modo desarrollo**: funcionará en tu Echo Show 8 sin tener que publicarla en la tienda de Alexa.

1. Entra en [developer.amazon.com/alexa/console/ask](https://developer.amazon.com/alexa/console/ask) con **la misma cuenta de Amazon** con la que tienes configurado tu Echo Show 8.
2. Pulsa **Create Skill**:
   - **Nombre:** `Mi Panel Personal`
   - **Idioma principal:** `Spanish (ES)`
   - **Modelo:** `Custom`
   - **Hosting:** `Alexa-Hosted (Node.js)`
3. En el menú izquierdo entra en **Interfaces** (muy importante):
   - Activa el interruptor **Alexa Web API for Games** y pulsa **Save Interfaces**.
4. En el menú izquierdo entra en **Interaction Model → JSON Editor**:
   - Pega el contenido de [`alexa-skill/interactionModels/es-ES.json`](alexa-skill/interactionModels/es-ES.json).
   - Pulsa **Save** y luego **Build Model** (arriba).
5. Ve a la pestaña **Code** arriba:
   - En `package.json`, asegúrate de que están `ask-sdk-core` y `ask-sdk-model` como en [`alexa-skill/lambda/package.json`](alexa-skill/lambda/package.json).
   - En `index.js`, pega el contenido de [`alexa-skill/lambda/index.js`](alexa-skill/lambda/index.js).
   - Rellena arriba las constantes `GOOGLE_API_URL` (tu URL `/exec` del Paso 2) y `GOOGLE_API_TOKEN` (tu token secreto del Paso 2).
   - Pulsa **Save** y luego **Deploy**.
6. Ve a la pestaña **Test** arriba y en el desplegable donde pone *Off*, cámbialo a **Development**.
7. ¡Listo! Di delante de tu Echo Show 8:
   > **"Alexa, abre mi panel"**

También puedes crear una **Rutina de Alexa** en la app del móvil para abrir la Skill automáticamente por la mañana o al entrar en la habitación.
