# Romulo [BETA]
================================================================================
RÓMULO - ASISTENTE VIRTUAL Y EJECUTIVO POR VOZ
================================================================================

Rómulo es un asistente virtual interactivo por voz desarrollado en HTML,
Tailwind CSS y JavaScript puro (sin backend obligatorio), con interfaz visual
reactiva al audio y persistencia local mediante IndexedDB (RomuloDBv2).

--------------------------------------------------------------------------------
1. CARACTERÍSTICAS PRINCIPALES
--------------------------------------------------------------------------------
- Activación por palabra clave ("Rómulo ..."):
  Todos los comandos de voz deben comenzar por "Rómulo" seguido de la petición.
  Si detecta conversación normal que no empieza por "Rómulo", la ignora de
  forma inteligente sin interrumpir.

- Memoria e Identidad Personalizada (RomuloDBv2):
  La primera vez que se inicia, Rómulo pregunta el nombre del usuario y lo
  almacena en la base de datos local IndexedDB "RomuloDBv2" para dirigirse a
  él por su nombre en todo momento.
  Comando: "Rómulo, cambia mi nombre a [Nombre]"

- Interfaz Reactiva al Audio:
  Esfera central y mini-ecualizador en tiempo real que cambian de color según
  el modo activo (Estándar, Ejecutivo, Dual, Música o IA).

--------------------------------------------------------------------------------
2. FUNCIONES GENERALES POR VOZ
--------------------------------------------------------------------------------
- Hora y fecha actual:
  "Rómulo, ¿qué hora es?" / "Rómulo, ¿qué día es?"

- Noticias en tiempo real (RSS: general, política, deportes, cultura, corazón):
  "Rómulo, noticias [categoría]"
  Seguimiento: "Rómulo, más información" / "Rómulo, otra noticia"

- Clima y alertas meteorológicas (Open-Meteo):
  "Rómulo, el tiempo en [Ciudad]"
  Seguimiento: "Rómulo, próximas horas" / "Rómulo, próximos días"

- Búsqueda enciclopédica (Wikipedia):
  "Rómulo, ¿qué es / quién es [término]?"

- Zonas horarias internacionales (+25 ciudades):
  "Rómulo, qué hora es en [Ciudad]"

- Calculadora de oficina y porcentajes / IVA:
  "Rómulo, calcula [operación]" (ej. "1250 más el 21 por ciento")

- Conversor de divisas (API pública Frankfurter):
  "Rómulo, convierte [cantidad] euros a dólares"

- Temporizador rápido:
  "Rómulo, pon un temporizador de [X] minutos / segundos"

- Control de Spotify Premium (opcional, configurando SPOTIFY_CLIENT_ID):
  "Rómulo, reproduce [canción]" / "pon música al azar" / "pausa la música" /
  "reanuda la música" / "sube la música" / "baja la música" / "volumen al [0-10]"

- Utilidades y control:
  "Rómulo, cuéntame un chiste" / "estado" / "mostrar comandos" / "apagar"

--------------------------------------------------------------------------------
3. MODO EJECUTIVO (ASISTENTE DE OFICINA)
--------------------------------------------------------------------------------
Activación: "Rómulo, activar modo ejecutivo" (o icono de maletín).
Incluye ventanas flotantes arrastrables y control total por voz:

- Resumen Ejecutivo Diario (Briefing):
  "Rómulo, dame el resumen del día" -> Lee fecha, hora, citas del día,
  tareas pendientes (destacando prioridad alta) y avisos activos.

- Agenda y Calendario Pro:
  - "Rómulo, abre / cierra el calendario"
  - "Rómulo, ve a hoy / mañana / al [día] de [mes]"
  - "Rómulo, añade una cita [hoy/mañana/fecha] a las [hora]"
  - "Rómulo, qué citas tengo hoy / mañana"
  - "Rómulo, borra la cita [título]"
  - Avisa por voz automáticamente al llegar la hora de una cita de hoy.

- Gestor de Tareas (To-Do):
  - "Rómulo, abre / cierra las tareas"
  - "Rómulo, añade tarea [descripción] prioridad [alta/media/baja]"
  - "Rómulo, qué tareas tengo pendientes"
  - "Rómulo, completa la tarea [nombre o número]"
  - "Rómulo, elimina la tarea [nombre o número]" / "limpia tareas completadas"

- Bloc de Notas y Actas:
  - "Rómulo, abre / cierra las notas"
  - "Rómulo, anota esto: [texto]" (guarda con marca de hora en RomuloDBv2)
  - "Rómulo, lee mis notas" / "borra las notas"
  - "Rómulo, exporta las notas" (descarga archivo .txt)

- Recordatorios y Alarmas por Voz:
  - "Rómulo, recuérdame en [X] minutos/horas [aviso]"
  - "Rómulo, recuérdame a las [HH:MM] [aviso]"
  - "Rómulo, qué recordatorios tengo"

- Protocolo Focus (Pomodoro Pro):
  - Presets de 15, 25 y 45 minutos, pausa/reanudación, fase trabajo/descanso
    y timbre sonoro al finalizar.
  - "Rómulo, inicia modo focus (de [X] minutos)"
  - "Rómulo, pausa / reanuda / para el focus" / "cuánto queda de focus"

- Directorio de Contactos y Borrador de Correos:
  - "Rómulo, abre / cierra contactos"
  - "Rómulo, guarda contacto [nombre] correo [email] teléfono [número]"
  - "Rómulo, busca el contacto de [nombre]"
  - "Rómulo, redacta un correo para [nombre/email] asunto [asunto] mensaje [texto]"
    (permite copiar o abrir directamente en el cliente de correo con mailto:)

--------------------------------------------------------------------------------
4. MODO DUAL (LLAMADA COMPARTIDA PARA 2 PERSONAS)
--------------------------------------------------------------------------------
Activación: "Rómulo, activar modo dual" (o icono de auriculares).

- Genera un enlace único (?dual=...) para invitar a otra persona a una
  llamada de audio en tiempo real mediante WebRTC (PeerJS).
- Incluye barra de llamada con estado de conexión, participantes, cronómetro,
  botón de silenciar micrófono y botón para colgar.
- Ambos usuarios pueden conversar entre sí con normalidad sin que Rómulo
  intervenga; cuando cualquiera de los dos dice "Rómulo [petición]", el
  asistente procesa la orden de forma compartida y responde para ambos.

--------------------------------------------------------------------------------
5. MODO IA (BLOQUEADO POR DEFECTO)
--------------------------------------------------------------------------------
- El Modo IA viene bloqueado de fábrica (AI_MODE_LOCKED = true en romulo.js)
  y sin claves expuestas ('AQUI IRIA TU API PARA EL MODO IA').
- Si se desea activar con una API propia (OpenAI, Gemini, Anthropic o backend
  personalizado), basta con seguir las instrucciones comentadas al inicio de
  romulo.js, cambiar AI_MODE_LOCKED a false e introducir tu API Key y endpoint.

--------------------------------------------------------------------------------
6. REQUISITOS Y USO
--------------------------------------------------------------------------------
- Navegador moderno compatible con Web Speech API (Chrome o Microsoft Edge
  recomendados) y micrófono habilitado.
- Servir los archivos (romulo.html y romulo.js) desde un servidor local o
  hosting HTTPS (ej. GitHub Pages, Cloudflare Pages o `python -m http.server`)
  para garantizar los permisos de micrófono y WebRTC en Modo Dual.
================================================================================
