// ============================================================================
// RÓMULO - ASISTENTE VIRTUAL Y EJECUTIVO INDEPENDIENTE
// ============================================================================

// ============================================================================
// CONFIGURACIÓN DEL MODO IA (ACTUALMENTE BLOQUEADO)
// ============================================================================
// Para desbloquear y usar el Modo IA en Rómulo:
// 1. Cambia `AI_MODE_LOCKED` de `true` a `false`.
// 2. Sustituye el string 'AQUI IRIA TU API PARA EL MODO IA' en `AI_API_KEY`,
//    `AI_API_ENDPOINT` y `AI_IMAGE_ENDPOINT` por tu clave y URL reales del
//    proveedor de IA que quieras utilizar (OpenAI, Gemini, Anthropic o tu backend).
// 3. Ajusta el formato del cuerpo `fetch` en `fetchFromAI()` y `generateVisualMedia()`
//    según la documentación del proveedor elegido.
// ============================================================================
const AI_MODE_LOCKED = true;
const AI_MODE_UNLOCK_GUIDE =
    "El Modo IA está bloqueado. Para desbloquearlo: abre romulo.js, cambia AI_MODE_LOCKED a false y sustituye 'AQUI IRIA TU API PARA EL MODO IA' por tu API Key y endpoint real.";
const AI_API_KEY = 'AQUI IRIA TU API PARA EL MODO IA';
const AI_API_ENDPOINT = 'AQUI IRIA TU API PARA EL MODO IA';
const AI_IMAGE_ENDPOINT = 'AQUI IRIA TU API PARA EL MODO IA';

// ============================================================================
// BASE DE DATOS LOCAL: RomuloDBv2 (IndexedDB)
// ============================================================================
const RomuloDB = {
    db: null,
    DB_NAME: 'RomuloDBv2',
    DB_VERSION: 1,

    async init() {
        return new Promise((resolve) => {
            try {
                if (!window.indexedDB) return resolve();
                const req = window.indexedDB.open(this.DB_NAME, this.DB_VERSION);
                req.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    const stores = ['memory', 'calendar', 'tasks', 'notes', 'reminders', 'contacts'];
                    stores.forEach((storeName) => {
                        if (!db.objectStoreNames.contains(storeName)) {
                            db.createObjectStore(storeName, { keyPath: 'id' });
                        }
                    });
                };
                req.onsuccess = (e) => {
                    this.db = e.target.result;
                    resolve();
                };
                req.onerror = () => resolve();
            } catch (err) {
                resolve();
            }
        });
    },

    async putItem(storeName, item) {
        return new Promise((resolve) => {
            if (!this.db) return resolve(false);
            try {
                const tx = this.db.transaction(storeName, 'readwrite');
                tx.objectStore(storeName).put(item);
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => resolve(false);
            } catch (err) {
                resolve(false);
            }
        });
    },

    async getItem(storeName, id) {
        return new Promise((resolve) => {
            if (!this.db) return resolve(null);
            try {
                const tx = this.db.transaction(storeName, 'readonly');
                const req = tx.objectStore(storeName).get(id);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            } catch (err) {
                resolve(null);
            }
        });
    },

    async getAll(storeName) {
        return new Promise((resolve) => {
            if (!this.db) return resolve([]);
            try {
                const tx = this.db.transaction(storeName, 'readonly');
                const req = tx.objectStore(storeName).getAll();
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => resolve([]);
            } catch (err) {
                resolve([]);
            }
        });
    },

    async deleteItem(storeName, id) {
        return new Promise((resolve) => {
            if (!this.db) return resolve(false);
            try {
                const tx = this.db.transaction(storeName, 'readwrite');
                tx.objectStore(storeName).delete(id);
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => resolve(false);
            } catch (err) {
                resolve(false);
            }
        });
    },

    async setMemory(id, value) {
        return this.putItem('memory', { id, value });
    },

    async getMemory(id) {
        const record = await this.getItem('memory', id);
        return record ? record.value : null;
    },

    async addEvent(eventObj) {
        return this.putItem('calendar', eventObj);
    },

    async getEventsByDate(dateStr) {
        const all = await this.getAll('calendar');
        return all
            .filter((e) => e.date === dateStr)
            .sort((a, b) => (a.time || '00:00').localeCompare(b.time || '00:00'));
    },

    async getAllEvents() {
        return this.getAll('calendar');
    },

    async deleteEvent(id) {
        return this.deleteItem('calendar', id);
    }
};

const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

let spotifyToken = null;
let spotifyPlayer = null;
let spotifyDeviceId = null;
let musicVolume = 5;

document.addEventListener('DOMContentLoaded', async () => {
    // DOM References
    const orb = document.getElementById('romulo-orb');
    const container = document.getElementById('visualizer-container');
    const ring1 = document.getElementById('ring-1');
    const ring2 = document.getElementById('ring-2');
    const ring3 = document.getElementById('ring-3');
    const statusText = document.getElementById('status-instruction');
    const transcriptPill = document.getElementById('transcript-pill');
    const micStatus = document.getElementById('mic-status');
    const micText = document.getElementById('mic-text');

    const userNameDisplay = document.getElementById('user-name-display');
    const btnEditName = document.getElementById('btn-edit-name');
    const btnOpenCommands = document.getElementById('btn-open-commands');

    const modalCommands = document.getElementById('commands-modal');
    const closeCmdBtn = document.getElementById('close-commands-btn');
    const listCmd = document.getElementById('commands-list');

    const visualModal = document.getElementById('visual-output-modal');
    const visualContent = document.getElementById('visual-content');
    const closeVisualBtn = document.getElementById('close-visual-btn');
    const copyVisualBtn = document.getElementById('copy-visual-btn');
    const modeIndicator = document.getElementById('mode-indicator');
    const cmdHeaderBorder = document.getElementById('cmd-header-border');
    const visualHeaderBorder = document.getElementById('visual-header-border');
    const visualHeaderText = document.getElementById('visual-header-text');
    const visualPulse = document.getElementById('visual-pulse');
    const telemetryPanel = document.getElementById('telemetry-panel');

    const canvas = document.getElementById('mini-visualizer');
    const ctxCanvas = canvas.getContext('2d');

    const btnSpotifyConnect = document.getElementById('btn-spotify-connect');
    const spotifyStatusIcon = document.getElementById('spotify-status-icon');
    const btnExecConnect = document.getElementById('btn-exec-connect');
    const execStatusIcon = document.getElementById('exec-status-icon');
    const btnAiConnect = document.getElementById('btn-ai-connect');
    const aiStatusIcon = document.getElementById('ai-status-icon');

    const btnDualConnect = document.getElementById('btn-dual-connect');
    const dualStatusIcon = document.getElementById('dual-status-icon');
    const dualModal = document.getElementById('dual-modal');
    const closeDualModalBtn = document.getElementById('close-dual-modal-btn');
    const dualLinkInput = document.getElementById('dual-link-input');
    const copyDualBtn = document.getElementById('copy-dual-btn');
    const dualModalStatus = document.getElementById('dual-modal-status');

    const dualCallBar = document.getElementById('dual-call-bar');
    const dualCallStatus = document.getElementById('dual-call-status');
    const dualParticipantsEl = document.getElementById('dual-participants');
    const dualCallTimerEl = document.getElementById('dual-call-timer');
    const btnDualMute = document.getElementById('btn-dual-mute');
    const dualMuteIcon = document.getElementById('dual-mute-icon');
    const btnDualHangup = document.getElementById('btn-dual-hangup');

    const execDock = document.getElementById('exec-dock');

    // Executive Windows
    const calendarWindow = document.getElementById('calendar-window');
    const closeCalendarBtn = document.getElementById('close-calendar-btn');
    const calendarHeader = document.getElementById('calendar-header');
    const btnOpenCalendar = document.getElementById('btn-open-calendar');
    const calTodayBtn = document.getElementById('cal-today-btn');

    const tasksWindow = document.getElementById('tasks-window');
    const closeTasksBtn = document.getElementById('close-tasks-btn');
    const tasksHeader = document.getElementById('tasks-header');
    const btnOpenTasks = document.getElementById('btn-open-tasks');
    const taskFilterPendingBtn = document.getElementById('task-filter-pending');
    const taskFilterAllBtn = document.getElementById('task-filter-all');
    const taskClearDoneBtn = document.getElementById('task-clear-done-btn');
    const taskNewTitle = document.getElementById('task-new-title');
    const taskNewPriority = document.getElementById('task-new-priority');
    const taskAddBtn = document.getElementById('task-add-btn');

    const notesWindow = document.getElementById('notes-window');
    const closeNotesBtn = document.getElementById('close-notes-btn');
    const notesHeader = document.getElementById('notes-header');
    const btnOpenNotes = document.getElementById('btn-open-notes');
    const notesTextarea = document.getElementById('notes-textarea');
    const btnNotesTimestamp = document.getElementById('btn-notes-timestamp');
    const btnNotesCopy = document.getElementById('btn-notes-copy');
    const btnNotesExport = document.getElementById('btn-notes-export');
    const btnNotesClear = document.getElementById('btn-notes-clear');

    const remindersWindow = document.getElementById('reminders-window');
    const closeRemindersBtn = document.getElementById('close-reminders-btn');
    const remindersHeader = document.getElementById('reminders-header');
    const btnOpenReminders = document.getElementById('btn-open-reminders');
    const remNewTime = document.getElementById('rem-new-time');
    const remNewTitle = document.getElementById('rem-new-title');
    const remAddBtn = document.getElementById('rem-add-btn');

    const focusWindow = document.getElementById('focus-window');
    const closeFocusBtn = document.getElementById('close-focus-btn');
    const focusHeader = document.getElementById('focus-header');
    const btnOpenFocus = document.getElementById('btn-open-focus');
    const focusPhaseEl = document.getElementById('focus-phase');
    const focusTimerEl = document.getElementById('focus-timer');
    const btnFocus15 = document.getElementById('btn-focus-15');
    const btnFocus25 = document.getElementById('btn-focus-25');
    const btnFocus45 = document.getElementById('btn-focus-45');
    const btnFocusStart = document.getElementById('btn-focus-start');
    const btnFocusPause = document.getElementById('btn-focus-pause');
    const btnFocusStop = document.getElementById('btn-focus-stop');

    const contactsWindow = document.getElementById('contacts-window');
    const closeContactsBtn = document.getElementById('close-contacts-btn');
    const contactsHeader = document.getElementById('contacts-header');
    const btnOpenContacts = document.getElementById('btn-open-contacts');
    const contactSearchInput = document.getElementById('contact-search');
    const contactNewName = document.getElementById('contact-new-name');
    const contactNewRole = document.getElementById('contact-new-role');
    const contactNewEmail = document.getElementById('contact-new-email');
    const contactNewPhone = document.getElementById('contact-new-phone');
    const contactAddBtn = document.getElementById('contact-add-btn');

    const btnExecBriefing = document.getElementById('btn-exec-briefing');

    const emailDraftModal = document.getElementById('email-draft-modal');
    const closeEmailModalBtn = document.getElementById('close-email-modal-btn');
    const emailToInput = document.getElementById('email-to');
    const emailSubjectInput = document.getElementById('email-subject');
    const emailBodyInput = document.getElementById('email-body');
    const copyEmailBtn = document.getElementById('copy-email-btn');
    const sendEmailMailto = document.getElementById('send-email-mailto');

    // State
    let audioContext = null;
    let analyser = null;
    let microphone = null;
    let micStream = null;
    let dataArray = null;
    let visualizerAnimId = null;

    let isListening = false;
    let romuloSpeaking = false;
    let recognition = null;
    let voices = [];
    let isProcessing = false;
    let transcriptFadeTimer = null;

    let userName = null;
    let awaitingUserName = false;

    let isAiMode = false;
    let isExecMode = false;
    let isDualMode = false;
    let responseLengthMode = 'breve';
    let chatHistory = [];
    let aiStats = { reqs: 0, tokens: 0, cost: 0 };

    let globalNewsRequestCount = 0;
    let newsHistory = [];
    let newsStateContext = null;
    let weatherStateContext = null;
    let calendarStateContext = null;
    let currentRawText = '';

    // Calendar state
    let calCurrentDate = new Date();
    let calSelectedDateStr = formatDateISO(new Date());

    // Tasks state
    let taskFilter = 'pending';

    // Focus state
    let focusInterval = null;
    let focusTotalSeconds = 25 * 60;
    let focusTimeLeft = 25 * 60;
    let focusRunning = false;
    let focusPhase = 'TRABAJO';

    // Quick timer
    let quickTimerTimeout = null;

    // Dual Mode WebRTC (PeerJS + DataChannel)
    const urlParams = new URLSearchParams(window.location.search);
    const guestToken = urlParams.get('dual');
    const isInitiator = !guestToken;
    let dualRoomId = guestToken || null;
    let peerInstance = null;
    let dualMediaCall = null;
    let dualDataConn = null;
    let dualLocalStream = null;
    let dualRemoteAudio = null;
    let dualRemoteName = 'Invitado';
    let dualIsMuted = false;
    let dualCallSeconds = 0;
    let dualTimerInterval = null;
    let windowZIndex = 100;

    // ========================================================================
    // COMMAND LISTS & DATA
    // ========================================================================
    const baseCommands = [
        'Rómulo, ¿qué hora es? / ¿qué día es?',
        'Rómulo, ¿quién eres? / ¿a quién sirves?',
        'Rómulo, cambia mi nombre a [Nombre]',
        'Rómulo, activar modo ejecutivo / abre la agenda',
        'Rómulo, activar modo dual (llamada para 2)',
        'Rómulo, activar modo IA (Bloqueado)',
        'Rómulo, noticias (general/política/deportes/cultura)',
        'Rómulo, el tiempo en [Ciudad]',
        'Rómulo, ¿qué es / quién es [Búsqueda]?',
        'Rómulo, qué hora es en [Ciudad]',
        'Rómulo, calcula [operación / porcentaje]',
        'Rómulo, convierte [cantidad] euros a dólares',
        'Rómulo, pon un temporizador de [X] minutos',
        'Rómulo, cuéntame un chiste',
        'Rómulo, reproduce [Canción] / pausa / sube música',
        'Rómulo, mostrar comandos / apagar'
    ];

    const execCommands = [
        'Rómulo, dame el resumen del día / briefing',
        'Rómulo, abre / cierra el calendario',
        'Rómulo, ve al [Día] de [Mes] / ve a hoy / mañana',
        'Rómulo, añade una cita [hoy/mañana/fecha] a las [hora]',
        'Rómulo, qué citas tengo hoy / mañana / esta semana',
        'Rómulo, borra la cita [título]',
        'Rómulo, abre las tareas / añade tarea [texto]',
        'Rómulo, qué tareas tengo pendientes / completa [tarea]',
        'Rómulo, abre las notas / anota esto: [texto]',
        'Rómulo, lee mis notas / exporta las notas',
        'Rómulo, recuérdame en [X] minutos [aviso]',
        'Rómulo, recuérdame a las [HH:MM] [aviso]',
        'Rómulo, inicia modo focus (de [X] minutos)',
        'Rómulo, pausa / reanuda / para el focus',
        'Rómulo, abre contactos / busca contacto [nombre]',
        'Rómulo, redacta un correo para [nombre/email]',
        'Rómulo, calcula [expresión] / convierte divisas',
        'Rómulo, desactivar modo ejecutivo'
    ];

    const aiCommands = [
        'Rómulo, desactivar modo IA',
        'Rómulo, modo extenso / modo breve',
        'Rómulo, genera una imagen de [descripción]',
        'Rómulo, [Cualquier consulta creativa]'
    ];

    const dualCommands = [
        'Hablad con normalidad entre vosotros: Rómulo no interrumpirá.',
        'Para darle una orden, empezad siempre por "Rómulo ..."',
        'Rómulo, añade una cita / anota esto / añade tarea...',
        'Rómulo, dame el resumen del día',
        'Rómulo, el tiempo en [Ciudad] / noticias / busca [tema]',
        'Rómulo, calcula [expresión] / qué hora es en [Ciudad]',
        'Rómulo, termina la llamada / salir del modo dual'
    ];

    const jokes = [
        '¿Qué hace una abeja en el gimnasio? Zum-ba.',
        '¿Cuál es el colmo de un electricista? No encontrar la corriente.',
        '¿Qué le dice un código a otro? No me compiles.',
        '¿Qué le dice una impresora a otra? ¿Esta hoja es tuya o es impresión mía?',
        '¿Qué hace un perro con un taladro? Un perrito ta-ladrando.',
        '¿Cuál es el pez que huele mucho? El pez-toso.',
        '¿Qué le dice un techo a otro? Te echo de menos.',
        '¿Por qué el libro de matemáticas estaba triste? Porque tenía demasiados problemas.'
    ];

    const fartComments = [
        'Disculpa, he tenido un desbordamiento de memoria caché.',
        'Creo que mis algoritmos estaban algo inestables hoy.',
        'Protocolo gaseoso ejecutado. Ventilación de oficina recomendada.',
        'Un fallo en el escape del núcleo térmico. Mis disculpas.'
    ];

    const newsFeeds = {
        general: 'https://feeds.bbci.co.uk/mundo/rss.xml',
        politica: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/internacional/portada',
        deportes: 'https://e00-marca.uecdn.es/rss/portada.xml',
        cultura: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/cultura/portada',
        rosa: 'https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/section/gente/portada'
    };

    const monthMap = {
        enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06',
        julio: '07', agosto: '08', septiembre: '09', setiembre: '09', octubre: '10',
        noviembre: '11', diciembre: '12'
    };
    const monthNamesArr = [
        'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
        'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    const weekdayMap = {
        domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6
    };

    const cityTimezones = {
        madrid: 'Europe/Madrid', barcelona: 'Europe/Madrid', espana: 'Europe/Madrid',
        londres: 'Europe/London', london: 'Europe/London',
        paris: 'Europe/Paris', berlin: 'Europe/Berlin', roma: 'Europe/Rome', lisboa: 'Europe/Lisbon',
        'nueva york': 'America/New_York', 'new york': 'America/New_York', miami: 'America/New_York',
        'los angeles': 'America/Los_Angeles', chicago: 'America/Chicago',
        mexico: 'America/Mexico_City', 'ciudad de mexico': 'America/Mexico_City',
        bogota: 'America/Bogota', lima: 'America/Lima', santiago: 'America/Santiago',
        'buenos aires': 'America/Argentina/Buenos_Aires', argentina: 'America/Argentina/Buenos_Aires',
        tokio: 'Asia/Tokyo', tokyo: 'Asia/Tokyo', pekin: 'Asia/Shanghai', shanghai: 'Asia/Shanghai',
        dubai: 'Asia/Dubai', sidney: 'Australia/Sydney', sydney: 'Australia/Sydney',
        seul: 'Asia/Seoul', singapur: 'Asia/Singapore', moscu: 'Europe/Moscow'
    };

    // ========================================================================
    // HELPERS: TEXT, DATES, USER NAME, AUDIO CHIME
    // ========================================================================
    function getSafeUser() {
        return userName || 'usuario';
    }

    function updateUserBadgeUI() {
        userNameDisplay.innerText = userName ? userName.toUpperCase() : 'SIN IDENTIFICAR';
    }

    function normalizeText(str) {
        return (str || '')
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[¿?¡!.,;:"]/g, '')
            .toLowerCase()
            .trim();
    }

    function formatDateISO(dateObj) {
        const y = dateObj.getFullYear();
        const m = String(dateObj.getMonth() + 1).padStart(2, '0');
        const d = String(dateObj.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    }

    function parseDateISOToParts(dateStr) {
        const [y, m, d] = dateStr.split('-').map(Number);
        return { year: y, monthIndex: m - 1, day: d };
    }

    function formatHumanDate(dateStr) {
        const { year, monthIndex, day } = parseDateISOToParts(dateStr);
        return `${day} de ${monthNamesArr[monthIndex]} de ${year}`;
    }

    function showTranscriptPill(text, recognized) {
        if (!transcriptPill) return;
        transcriptPill.classList.remove('hidden');
        transcriptPill.innerText = recognized ? `✓ "${text}"` : `… "${text}" (ignorado - sin "Rómulo")`;
        transcriptPill.className = recognized
            ? 'max-w-[90vw] md:max-w-lg px-3 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-[10px] font-mono text-emerald-300 truncate text-center'
            : 'max-w-[90vw] md:max-w-lg px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-mono text-white/40 truncate text-center';
        clearTimeout(transcriptFadeTimer);
        transcriptFadeTimer = setTimeout(() => {
            transcriptPill.classList.add('hidden');
        }, 5000);
    }

    function extractUserNameFromPhrase(raw) {
        let cleaned = raw
            .replace(/^(?:r[oó]mulo|hola|buenos d[ií]as|buenas tardes|buenas noches)[,.:;\s]*/gi, '')
            .replace(/^(?:me llamo|mi nombre es|puedes llamarme|ll[aá]mame|soy|yo soy)\s+/gi, '')
            .replace(/[¿?¡!.,;:"]/g, '')
            .trim();
        if (!cleaned) return '';
        return cleaned
            .split(/\s+/)
            .slice(0, 3)
            .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
            .join(' ');
    }

    function extractWakeCommand(rawTranscript) {
        const trimmed = (rawTranscript || '').trim();
        const norm = normalizeText(trimmed);
        const normMatch = norm.match(/^romulo(?:\s+(.*))?$/i);
        if (!normMatch) return null;

        const rawMatch = trimmed.match(/^[¿¡"'\s]*r[oó]mulo[\s,.:;!?-]*(.*)$/i);
        const rawCmd = rawMatch && rawMatch[1] ? rawMatch[1].trim() : '';
        const normCmd = (normMatch[1] || '').trim();
        return { rawCmd, normCmd };
    }

    function playAlertChime() {
        try {
            const ctx = audioContext || new (window.AudioContext || window.webkitAudioContext)();
            const now = ctx.currentTime;
            [523.25, 659.25, 783.99].forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now + idx * 0.12);
                gain.gain.setValueAtTime(0.18, now + idx * 0.12);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.45);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + idx * 0.12);
                osc.stop(now + idx * 0.12 + 0.46);
            });
        } catch (e) {}
    }

    function generateRandomString(length) {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        let out = '';
        for (let i = 0; i < length; i++) out += chars.charAt(Math.floor(Math.random() * chars.length));
        return out;
    }

    async function generateCodeChallenge(codeVerifier) {
        const data = new TextEncoder().encode(codeVerifier);
        const digest = await window.crypto.subtle.digest('SHA-256', data);
        return btoa(String.fromCharCode.apply(null, [...new Uint8Array(digest)]))
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '');
    }

    // ========================================================================
    // USER NAME EDIT BUTTON (UI FALLBACK)
    // ========================================================================
    if (btnEditName) {
        btnEditName.addEventListener('click', async () => {
            const badge = document.getElementById('user-badge');
            if (document.getElementById('inline-name-input')) return;
            const input = document.createElement('input');
            input.id = 'inline-name-input';
            input.type = 'text';
            input.value = userName || '';
            input.placeholder = 'Tu nombre...';
            input.className = 'bg-black/80 border border-[#e50914]/60 text-white font-mono text-[10px] px-2 py-0.5 rounded w-28 outline-none';
            userNameDisplay.classList.add('hidden');
            btnEditName.classList.add('hidden');
            badge.appendChild(input);
            input.focus();

            const saveInline = async () => {
                const val = extractUserNameFromPhrase(input.value);
                if (val.length >= 2) {
                    userName = val;
                    await RomuloDB.setMemory('userName', userName);
                    updateUserBadgeUI();
                }
                input.remove();
                userNameDisplay.classList.remove('hidden');
                btnEditName.classList.remove('hidden');
            };

            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') saveInline();
                if (e.key === 'Escape') {
                    input.remove();
                    userNameDisplay.classList.remove('hidden');
                    btnEditName.classList.remove('hidden');
                }
            });
            input.addEventListener('blur', saveInline);
        });
    }

    if (btnOpenCommands) {
        btnOpenCommands.addEventListener('click', () => {
            if (modalCommands.classList.contains('hidden')) showCommandsModal();
            else modalCommands.classList.add('hidden');
        });
    }

    // ========================================================================
    // SPOTIFY INTEGRATION (STANDALONE)
    // ========================================================================
    // Nota: Si deseas usar Spotify, registra la URL donde alojes romulo.html en
    // Spotify Developer Dashboard y coloca tu Client ID abajo.
    const SPOTIFY_CLIENT_ID = 'AQUI_IRIA_TU_CLIENT_ID_DE_SPOTIFY';
    const SPOTIFY_REDIRECT_URI = window.location.origin + window.location.pathname;
    const SPOTIFY_ACCOUNTS = 'https://accounts.spotify.com';
    const SPOTIFY_API = 'https://api.spotify.com/v1';

    const code = urlParams.get('code');
    async function exchangeToken(authCode) {
        const codeVerifier = sessionStorage.getItem('romulo_spotify_verifier');
        if (!codeVerifier || SPOTIFY_CLIENT_ID.startsWith('AQUI_')) return;
        try {
            const response = await fetch(SPOTIFY_ACCOUNTS + '/api/token', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams({
                    client_id: SPOTIFY_CLIENT_ID,
                    grant_type: 'authorization_code',
                    code: authCode,
                    redirect_uri: SPOTIFY_REDIRECT_URI,
                    code_verifier: codeVerifier
                })
            });
            if (response.ok) {
                const data = await response.json();
                sessionStorage.setItem('romulo_spotify_token', data.access_token);
                spotifyToken = data.access_token;
                const url = new URL(window.location.href);
                url.searchParams.delete('code');
                window.history.replaceState({}, document.title, url.pathname + url.search);
                initSpotifySDK();
            }
        } catch (err) {}
    }

    if (code) {
        exchangeToken(code);
    } else {
        spotifyToken = sessionStorage.getItem('romulo_spotify_token');
        if (spotifyToken) initSpotifySDK();
    }

    function initSpotifySDK() {
        if (!spotifyStatusIcon) return;
        spotifyStatusIcon.classList.replace('text-gray-600', 'text-[#00ff88]');
        window.onSpotifyWebPlaybackSDKReady = () => {
            spotifyPlayer = new Spotify.Player({
                name: 'Rómulo - Asistente Virtual',
                getOAuthToken: (cb) => cb(spotifyToken),
                volume: musicVolume / 10
            });
            spotifyPlayer.addListener('ready', ({ device_id }) => {
                spotifyDeviceId = device_id;
            });
            spotifyPlayer.addListener('not_ready', () => {
                spotifyDeviceId = null;
            });
            spotifyPlayer.addListener('player_state_changed', (state) => {
                if (!state) return;
                document.body.classList.toggle('music-mode', !state.paused);
            });
            spotifyPlayer.connect();
        };

        const script = document.createElement('script');
        script.src = 'https://sdk.scdn.co/spotify-player.js';
        script.async = true;
        document.body.appendChild(script);
    }

    if (btnSpotifyConnect) {
        btnSpotifyConnect.addEventListener('click', async () => {
            if (SPOTIFY_CLIENT_ID.startsWith('AQUI_')) {
                showVisualPanel(`
                    <div class="text-[#00ff88] font-mono text-xs font-bold mb-2">CONFIGURACIÓN DE SPOTIFY</div>
                    <p class="text-gray-300 text-xs font-mono">Para enlazar tu cuenta de Spotify Premium, introduce tu <code>SPOTIFY_CLIENT_ID</code> en <code>romulo.js</code> y autoriza esta URL de redirección en Spotify Developer Dashboard:</p>
                    <pre class="text-[10px] text-white/80 mt-2">${SPOTIFY_REDIRECT_URI}</pre>
                `);
                speak(`Para usar Spotify debes configurar tu Client ID en el archivo de Rómulo, ${getSafeUser()}.`, () => { isProcessing = false; });
                return;
            }
            const codeVerifier = generateRandomString(128);
            sessionStorage.setItem('romulo_spotify_verifier', codeVerifier);
            const codeChallenge = await generateCodeChallenge(codeVerifier);
            const authUrl = new URL(SPOTIFY_ACCOUNTS + '/authorize');
            authUrl.search = new URLSearchParams({
                response_type: 'code',
                client_id: SPOTIFY_CLIENT_ID,
                scope: 'streaming user-read-email user-read-private user-modify-playback-state',
                code_challenge_method: 'S256',
                code_challenge: codeChallenge,
                redirect_uri: SPOTIFY_REDIRECT_URI
            }).toString();
            window.location.href = authUrl.toString();
        });
    }

    // ========================================================================
    // DRAGGABLE WINDOWS & Z-INDEX MANAGEMENT
    // ========================================================================
    const execWindows = [
        calendarWindow, tasksWindow, notesWindow, remindersWindow, focusWindow, contactsWindow
    ];

    execWindows.forEach((win) => {
        if (!win) return;
        win.addEventListener('mousedown', () => bringWindowToFront(win));
    });

    function bringWindowToFront(win) {
        windowZIndex++;
        win.style.zIndex = windowZIndex;
    }

    function openExecWindow(win) {
        win.classList.remove('hidden');
        bringWindowToFront(win);
    }

    makeDraggable(calendarWindow, calendarHeader);
    makeDraggable(tasksWindow, tasksHeader);
    makeDraggable(notesWindow, notesHeader);
    makeDraggable(remindersWindow, remindersHeader);
    makeDraggable(focusWindow, focusHeader);
    makeDraggable(contactsWindow, contactsHeader);

    function makeDraggable(element, handle) {
        if (!element || !handle) return;
        let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
        handle.onmousedown = dragMouseDown;
        handle.ontouchstart = dragMouseDown;

        function dragMouseDown(e) {
            if (e.target.closest('button')) return;
            bringWindowToFront(element);
            if (e.type === 'touchstart') {
                pos3 = e.touches[0].clientX;
                pos4 = e.touches[0].clientY;
            } else {
                pos3 = e.clientX;
                pos4 = e.clientY;
            }
            document.onmouseup = closeDragElement;
            document.onmousemove = elementDrag;
            document.ontouchend = closeDragElement;
            document.ontouchmove = elementDrag;
        }

        function elementDrag(e) {
            const clientX = e.type === 'touchmove' ? e.touches[0].clientX : e.clientX;
            const clientY = e.type === 'touchmove' ? e.touches[0].clientY : e.clientY;
            pos1 = pos3 - clientX;
            pos2 = pos4 - clientY;
            pos3 = clientX;
            pos4 = clientY;
            element.style.top = (element.offsetTop - pos2) + 'px';
            element.style.left = (element.offsetLeft - pos1) + 'px';
            element.style.transform = 'none';
        }

        function closeDragElement() {
            document.onmouseup = null;
            document.onmousemove = null;
            document.ontouchend = null;
            document.ontouchmove = null;
        }
    }

    // ========================================================================
    // MODO IA (BLOQUEADO POR DEFECTO - VER CABECERA DE romulo.js)
    // ========================================================================
    function showAiLockedNotice() {
        currentRawText = AI_MODE_UNLOCK_GUIDE;
        showVisualPanel(`
            <div class="text-amber-400 font-mono text-xs font-bold mb-2 flex items-center gap-2">
                <i class="fa fa-lock"></i> MODO IA BLOQUEADO
            </div>
            <p class="text-gray-300 font-mono text-xs mb-3">
                El Modo IA se encuentra bloqueado en esta versión independiente de Rómulo.
            </p>
            <div class="bg-[#050000] border border-amber-500/30 rounded p-3 text-[11px] font-mono text-gray-300 space-y-2">
                <div><strong class="text-amber-300">Cómo desbloquearlo:</strong></div>
                <div>1. Abre <code>romulo.js</code>.</div>
                <div>2. Cambia <code>AI_MODE_LOCKED = true</code> a <code>false</code>.</div>
                <div>3. Sustituye <code>'${AI_API_KEY}'</code> por tu clave y endpoint reales en <code>AI_API_KEY</code> y <code>AI_API_ENDPOINT</code>.</div>
            </div>
        `);
        speak(
            `El Modo IA está bloqueado actualmente, ${getSafeUser()}. En pantalla tienes las instrucciones para desbloquearlo e introducir tu API.`,
            () => { isProcessing = false; }
        );
    }

    function toggleAiMode(forceState) {
        if (AI_MODE_LOCKED) {
            isAiMode = false;
            showAiLockedNotice();
            return;
        }

        isAiMode = typeof forceState !== 'undefined' ? forceState : !isAiMode;

        if (isAiMode) {
            document.body.classList.add('ai-mode');
            modeIndicator.className = 'text-[#00f5ff] font-bold';
            modeIndicator.innerText = 'MODO IA';
            if (aiStatusIcon) aiStatusIcon.classList.replace('text-gray-600', 'text-[#00f5ff]');
            updateThemeColors('#00f5ff');

            if (telemetryPanel) {
                telemetryPanel.classList.remove('hidden');
                setTimeout(() => {
                    telemetryPanel.classList.remove('opacity-0', 'translate-y-[-20px]');
                    telemetryPanel.classList.add('opacity-100', 'translate-y-0');
                }, 10);
                renderTelemetry();
            }

            if (!modalCommands.classList.contains('hidden')) showCommandsModal();
            speak(`Modo IA de Rómulo activado, ${getSafeUser()}.`, () => { isProcessing = false; });
        } else {
            document.body.classList.remove('ai-mode');
            if (aiStatusIcon) aiStatusIcon.classList.replace('text-[#00f5ff]', 'text-gray-600');
            if (telemetryPanel) {
                telemetryPanel.classList.remove('opacity-100', 'translate-y-0');
                telemetryPanel.classList.add('opacity-0', 'translate-y-[-20px]');
                setTimeout(() => telemetryPanel.classList.add('hidden'), 500);
            }
            chatHistory = [];
            if (!modalCommands.classList.contains('hidden')) showCommandsModal();
            restoreActiveModeTheme();
            speak(`Modo IA desactivado, ${getSafeUser()}.`, () => { isProcessing = false; });
        }
    }

    if (btnAiConnect) {
        btnAiConnect.addEventListener('click', () => {
            if (AI_MODE_LOCKED) {
                showAiLockedNotice();
                return;
            }
            if (isDualMode) return;
            toggleAiMode();
        });
    }

    function renderTelemetry() {
        document.getElementById('tel-reqs').innerText = aiStats.reqs;
        document.getElementById('tel-tokens').innerText = aiStats.tokens;
        document.getElementById('tel-cost').innerText = aiStats.cost.toFixed(5);
    }

    async function generateVisualMedia(prompt) {
        if (AI_MODE_LOCKED || AI_IMAGE_ENDPOINT === 'AQUI IRIA TU API PARA EL MODO IA') {
            showAiLockedNotice();
            return;
        }
        const cleanPrompt = prompt.replace(/genera una imagen de|genera una imagen|crea una imagen de|dibuja|muéstrame una foto de/gi, '').trim();
        let visualColor = isExecMode ? '#ffff00' : '#00f5ff';
        showVisualPanel(`
            <div class="mb-2 text-[${visualColor}] text-xs font-mono uppercase">Prompt: ${cleanPrompt}</div>
            <div class="text-center py-10"><i class="fa fa-spinner fa-spin text-3xl text-[${visualColor}]"></i></div>
        `);
        try {
            const res = await fetch(AI_IMAGE_ENDPOINT, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${AI_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ prompt: cleanPrompt })
            });
            if (!res.ok) throw new Error('Error generando la imagen');
            const blob = await res.blob();
            const imageUrl = URL.createObjectURL(blob);
            showVisualPanel(`
                <div class="mb-2 text-[${visualColor}] text-xs font-mono uppercase">Prompt: ${cleanPrompt}</div>
                <img src="${imageUrl}" class="w-full h-auto rounded-lg border border-[${visualColor}]/30 shadow-lg"/>
            `);
            speak(`Imagen generada, ${getSafeUser()}.`, () => { isProcessing = false; });
        } catch (e) {
            speak(`No se pudo generar la imagen: ${e.message}`, () => { isProcessing = false; });
        }
    }

    async function fetchFromAI(prompt) {
        if (AI_MODE_LOCKED || AI_API_KEY === 'AQUI IRIA TU API PARA EL MODO IA' || AI_API_ENDPOINT === 'AQUI IRIA TU API PARA EL MODO IA') {
            showAiLockedNotice();
            return;
        }
        chatHistory.push({ role: 'user', content: prompt });
        const modifier = responseLengthMode === 'breve'
            ? 'Responde de forma muy breve y directa.'
            : 'Responde de forma extensa y detallada.';
        const sysPrompt = `Eres Rómulo, asistente virtual y ejecutivo de ${getSafeUser()}. ${modifier}`;

        try {
            const res = await fetch(AI_API_ENDPOINT, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${AI_API_KEY}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    messages: [{ role: 'system', content: sysPrompt }, ...chatHistory]
                })
            });
            const data = await res.json();
            const aiText = data.choices?.[0]?.message?.content || data.text || 'Respuesta recibida.';
            chatHistory.push({ role: 'assistant', content: aiText });
            aiStats.reqs += 1;
            renderTelemetry();

            currentRawText = aiText;
            showVisualPanel(marked.parse(aiText));
            speak(cleanTextForSpeech(aiText), () => { isProcessing = false; });
        } catch (e) {
            speak(`Error de conexión con la API de Modo IA, ${getSafeUser()}.`, () => { isProcessing = false; });
        }
    }

    // ========================================================================
    // MODO EJECUTIVO: UI & FUNCTIONALITY
    // ========================================================================
    function restoreActiveModeTheme() {
        if (isDualMode) {
            modeIndicator.className = 'text-purple-500 font-bold';
            modeIndicator.innerText = 'DUAL LINK';
            updateThemeColors('#a855f7');
        } else if (isExecMode) {
            modeIndicator.className = 'text-[#ffff00] font-bold';
            modeIndicator.innerText = 'EJECUTIVO';
            updateThemeColors('#ffff00');
        } else if (isAiMode) {
            modeIndicator.className = 'text-[#00f5ff] font-bold';
            modeIndicator.innerText = 'MODO IA';
            updateThemeColors('#00f5ff');
        } else {
            modeIndicator.className = 'text-[#e50914] font-bold';
            modeIndicator.innerText = 'ONLINE';
            updateThemeColors('#e50914');
        }
    }

    function toggleExecMode(forceState) {
        isExecMode = typeof forceState !== 'undefined' ? forceState : !isExecMode;

        if (isExecMode) {
            document.body.classList.add('exec-mode');
            if (execStatusIcon) execStatusIcon.classList.replace('text-gray-600', 'text-[#ffff00]');
            execDock.classList.remove('hidden');
            restoreActiveModeTheme();
            initCalendarSelects();
            updateCalendarUI();
            renderTasksUI();
            renderRemindersUI();
            renderContactsUI();
            if (!modalCommands.classList.contains('hidden')) showCommandsModal();
            speak(`Modo ejecutivo activado, ${getSafeUser()}. Agenda, tareas, notas, avisos, focus y contactos operativos.`, () => { isProcessing = false; });
        } else {
            document.body.classList.remove('exec-mode');
            if (execStatusIcon) execStatusIcon.classList.replace('text-[#ffff00]', 'text-gray-600');
            execDock.classList.add('hidden');
            execWindows.forEach((w) => w && w.classList.add('hidden'));
            restoreActiveModeTheme();
            if (!modalCommands.classList.contains('hidden')) showCommandsModal();
            speak(`Cerrando modo ejecutivo, ${getSafeUser()}.`, () => { isProcessing = false; });
        }
    }

    if (btnExecConnect) btnExecConnect.addEventListener('click', () => toggleExecMode());
    btnOpenCalendar.addEventListener('click', () => { openExecWindow(calendarWindow); updateCalendarUI(); });
    closeCalendarBtn.addEventListener('click', () => calendarWindow.classList.add('hidden'));
    btnOpenTasks.addEventListener('click', () => { openExecWindow(tasksWindow); renderTasksUI(); });
    closeTasksBtn.addEventListener('click', () => tasksWindow.classList.add('hidden'));
    btnOpenNotes.addEventListener('click', () => openExecWindow(notesWindow));
    closeNotesBtn.addEventListener('click', () => notesWindow.classList.add('hidden'));
    btnOpenReminders.addEventListener('click', () => { openExecWindow(remindersWindow); renderRemindersUI(); });
    closeRemindersBtn.addEventListener('click', () => remindersWindow.classList.add('hidden'));
    btnOpenFocus.addEventListener('click', () => openExecWindow(focusWindow));
    closeFocusBtn.addEventListener('click', () => focusWindow.classList.add('hidden'));
    btnOpenContacts.addEventListener('click', () => { openExecWindow(contactsWindow); renderContactsUI(); });
    closeContactsBtn.addEventListener('click', () => contactsWindow.classList.add('hidden'));
    btnExecBriefing.addEventListener('click', () => runExecutiveBriefing());

    // --- CALENDAR LOGIC ---
    function initCalendarSelects() {
        const monthSel = document.getElementById('cal-month-select');
        const yearSel = document.getElementById('cal-year-select');
        if (!monthSel || !yearSel || monthSel.options.length > 0) return;

        monthNamesArr.forEach((m, idx) => {
            const opt = document.createElement('option');
            opt.value = idx;
            opt.text = m;
            monthSel.appendChild(opt);
        });

        const currentYear = new Date().getFullYear();
        for (let i = currentYear - 5; i <= currentYear + 10; i++) {
            const opt = document.createElement('option');
            opt.value = i;
            opt.text = i;
            yearSel.appendChild(opt);
        }

        monthSel.addEventListener('change', () => {
            calCurrentDate.setMonth(parseInt(monthSel.value, 10));
            updateCalendarUI();
        });

        yearSel.addEventListener('change', () => {
            calCurrentDate.setFullYear(parseInt(yearSel.value, 10));
            updateCalendarUI();
        });
    }

    document.getElementById('cal-prev').addEventListener('click', () => {
        calCurrentDate.setMonth(calCurrentDate.getMonth() - 1);
        updateCalendarUI();
    });

    document.getElementById('cal-next').addEventListener('click', () => {
        calCurrentDate.setMonth(calCurrentDate.getMonth() + 1);
        updateCalendarUI();
    });

    calTodayBtn.addEventListener('click', () => {
        const now = new Date();
        calCurrentDate = new Date(now.getFullYear(), now.getMonth(), 1);
        calSelectedDateStr = formatDateISO(now);
        updateCalendarUI();
        renderEventsForDate(calSelectedDateStr);
    });

    document.getElementById('cal-add-btn').addEventListener('click', async () => {
        const timeVal = document.getElementById('cal-new-time').value;
        const titleVal = document.getElementById('cal-new-title').value.trim();
        if (!calSelectedDateStr || !titleVal) {
            speak(`Falta el título de la cita o la fecha seleccionada, ${getSafeUser()}.`, () => { isProcessing = false; });
            return;
        }
        await RomuloDB.addEvent({
            id: Date.now().toString(),
            date: calSelectedDateStr,
            time: timeVal || '10:00',
            title: titleVal,
            notified: false
        });
        document.getElementById('cal-new-title').value = '';
        document.getElementById('cal-new-time').value = '';
        await renderEventsForDate(calSelectedDateStr);
        await updateCalendarUI();
    });

    async function updateCalendarUI() {
        const monthSel = document.getElementById('cal-month-select');
        const yearSel = document.getElementById('cal-year-select');
        const gridEl = document.getElementById('cal-grid');
        if (!gridEl) return;

        const year = calCurrentDate.getFullYear();
        const month = calCurrentDate.getMonth();
        if (monthSel.options.length > 0) {
            monthSel.value = month;
            yearSel.value = year;
        }

        gridEl.innerHTML = '';
        let firstDay = new Date(year, month, 1).getDay();
        if (firstDay === 0) firstDay = 7;
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        const startOffset = firstDay - 1;
        const allEvents = await RomuloDB.getAllEvents();

        for (let i = 0; i < startOffset; i++) {
            const emptyDiv = document.createElement('div');
            emptyDiv.className = 'cal-day empty';
            gridEl.appendChild(emptyDiv);
        }

        const todayStr = formatDateISO(new Date());
        for (let day = 1; day <= daysInMonth; day++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const isToday = dateStr === todayStr;
            const isSelected = calSelectedDateStr === dateStr;
            const hasEvents = allEvents.some((e) => e.date === dateStr);

            let classes = 'cal-day relative';
            if (isToday && !isSelected) classes += ' bg-[#ffff00]/20 text-[#ffff00]';
            if (isSelected) classes += ' active';
            if (hasEvents) classes += ' has-events';

            const div = document.createElement('div');
            div.className = classes;
            div.innerText = day;
            div.onclick = () => {
                calSelectedDateStr = dateStr;
                updateCalendarUI();
                renderEventsForDate(dateStr);
            };
            gridEl.appendChild(div);
        }

        if (!calSelectedDateStr) calSelectedDateStr = todayStr;
        await renderEventsForDate(calSelectedDateStr);
    }

    async function renderEventsForDate(dateStr) {
        const listEl = document.getElementById('cal-events-list');
        const headerEl = document.getElementById('cal-selected-date-text');
        if (!listEl || !headerEl) return;

        const parts = dateStr.split('-');
        headerEl.innerHTML = `<span>AGENDA: ${parts[2]}/${parts[1]}/${parts[0]}</span>`;

        const events = await RomuloDB.getEventsByDate(dateStr);
        listEl.innerHTML = '';

        if (events.length === 0) {
            listEl.innerHTML = '<div class="text-gray-600 text-xs italic text-center py-4">Sin citas registradas para esta fecha</div>';
            return;
        }

        events.forEach((ev) => {
            const row = document.createElement('div');
            row.className = 'flex items-center gap-3 bg-[#ffff00]/5 border border-[#ffff00]/20 p-2 rounded group';

            const timeSpan = document.createElement('span');
            timeSpan.className = 'text-[#ffff00] font-mono text-[10px] w-12 shrink-0';
            timeSpan.textContent = ev.time;

            const titleSpan = document.createElement('span');
            titleSpan.className = 'text-gray-200 font-sans text-xs flex-1 truncate';
            titleSpan.textContent = ev.title;

            const delBtn = document.createElement('button');
            delBtn.className = 'text-red-500/60 hover:text-red-500 outline-none px-2';
            delBtn.innerHTML = '<i class="fa fa-times"></i>';
            delBtn.onclick = async () => {
                await RomuloDB.deleteEvent(ev.id);
                await renderEventsForDate(dateStr);
                await updateCalendarUI();
            };

            row.appendChild(timeSpan);
            row.appendChild(titleSpan);
            row.appendChild(delBtn);
            listEl.appendChild(row);
        });
    }

    function parseSpanishDate(normStr) {
        const now = new Date();
        if (normStr.includes('pasado manana')) {
            const d = new Date(now);
            d.setDate(d.getDate() + 2);
            return formatDateISO(d);
        }
        if (normStr.includes('manana')) {
            const d = new Date(now);
            d.setDate(d.getDate() + 1);
            return formatDateISO(d);
        }
        if (normStr.includes('hoy')) {
            return formatDateISO(now);
        }

        // Exact day + month (+ optional year)
        const dateMatch = normStr.match(/(\d{1,2})\s+(?:de\s+)?([a-z]+)(?:\s+(?:de|del)\s+(\d{4}))?/i);
        if (dateMatch && monthMap[dateMatch[2]]) {
            const day = String(parseInt(dateMatch[1], 10)).padStart(2, '0');
            const month = monthMap[dateMatch[2]];
            const year = dateMatch[3] || String(now.getFullYear());
            return `${year}-${month}-${day}`;
        }

        // Weekday ("el lunes", "para el viernes")
        for (const [dayName, targetDow] of Object.entries(weekdayMap)) {
            if (new RegExp(`\\b${dayName}\\b`).test(normStr)) {
                const d = new Date(now);
                let diff = targetDow - d.getDay();
                if (diff <= 0) diff += 7;
                d.setDate(d.getDate() + diff);
                return formatDateISO(d);
            }
        }
        return null;
    }

    function parseSpanishTime(normStr) {
        // Matches: "a las 10:30", "a la 1 y media", "a las 4 de la tarde", "a las 15 00"
        const timeMatch = normStr.match(/(?:a las|a la|las)\s+(\d{1,2})(?:[:\s](\d{2})|\s+y\s+(media|cuarto))?(?:\s+de la\s+(manana|tarde|noche))?/i);
        if (!timeMatch) return null;

        let hour = parseInt(timeMatch[1], 10);
        let min = 0;
        if (timeMatch[2]) min = parseInt(timeMatch[2], 10);
        else if (timeMatch[3] === 'media') min = 30;
        else if (timeMatch[3] === 'cuarto') min = 15;

        const period = timeMatch[4];
        if ((period === 'tarde' || period === 'noche') && hour < 12) hour += 12;
        if (period === 'manana' && hour === 12) hour = 0;

        hour = Math.max(0, Math.min(23, hour));
        min = Math.max(0, Math.min(59, min));
        return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }

    // --- TASKS LOGIC ---
    taskFilterPendingBtn.addEventListener('click', () => {
        taskFilter = 'pending';
        taskFilterPendingBtn.className = 'text-[10px] font-mono px-2.5 py-1 rounded bg-[#ffff00]/20 text-[#ffff00] border border-[#ffff00]/50';
        taskFilterAllBtn.className = 'text-[10px] font-mono px-2.5 py-1 rounded bg-transparent text-gray-400 border border-white/10 hover:text-white';
        renderTasksUI();
    });

    taskFilterAllBtn.addEventListener('click', () => {
        taskFilter = 'all';
        taskFilterAllBtn.className = 'text-[10px] font-mono px-2.5 py-1 rounded bg-[#ffff00]/20 text-[#ffff00] border border-[#ffff00]/50';
        taskFilterPendingBtn.className = 'text-[10px] font-mono px-2.5 py-1 rounded bg-transparent text-gray-400 border border-white/10 hover:text-white';
        renderTasksUI();
    });

    taskAddBtn.addEventListener('click', async () => {
        const title = taskNewTitle.value.trim();
        if (!title) return;
        await RomuloDB.putItem('tasks', {
            id: Date.now().toString(),
            title,
            priority: taskNewPriority.value,
            completed: false,
            createdAt: Date.now()
        });
        taskNewTitle.value = '';
        await renderTasksUI();
    });

    taskNewTitle.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') taskAddBtn.click();
    });

    taskClearDoneBtn.addEventListener('click', async () => {
        const all = await RomuloDB.getAll('tasks');
        for (const t of all) {
            if (t.completed) await RomuloDB.deleteItem('tasks', t.id);
        }
        await renderTasksUI();
    });

    async function renderTasksUI() {
        const listEl = document.getElementById('tasks-list');
        if (!listEl) return;
        const prioWeight = { alta: 0, media: 1, baja: 2 };
        let tasks = await RomuloDB.getAll('tasks');
        tasks.sort((a, b) => (a.completed - b.completed) || (prioWeight[a.priority] - prioWeight[b.priority]) || (b.createdAt - a.createdAt));

        if (taskFilter === 'pending') tasks = tasks.filter((t) => !t.completed);
        listEl.innerHTML = '';

        if (tasks.length === 0) {
            listEl.innerHTML = '<div class="text-gray-600 text-xs italic text-center py-6">No hay tareas en esta vista</div>';
            return;
        }

        const badgeColor = {
            alta: 'text-red-400 border-red-500/40 bg-red-950/40',
            media: 'text-[#ffff00] border-[#ffff00]/40 bg-[#ffff00]/10',
            baja: 'text-emerald-400 border-emerald-500/40 bg-emerald-950/40'
        };

        tasks.forEach((task) => {
            const row = document.createElement('div');
            row.className = 'flex items-center gap-2.5 bg-[#ffff00]/5 border border-[#ffff00]/20 p-2 rounded';

            const chk = document.createElement('input');
            chk.type = 'checkbox';
            chk.checked = !!task.completed;
            chk.className = 'accent-[#ffff00] cursor-pointer';
            chk.onchange = async () => {
                task.completed = chk.checked;
                await RomuloDB.putItem('tasks', task);
                await renderTasksUI();
            };

            const badge = document.createElement('span');
            badge.className = `text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border ${badgeColor[task.priority] || badgeColor.media}`;
            badge.textContent = task.priority;

            const span = document.createElement('span');
            span.className = `text-xs flex-1 ${task.completed ? 'line-through text-gray-500' : 'text-gray-200'}`;
            span.textContent = task.title;

            const del = document.createElement('button');
            del.className = 'text-red-500/60 hover:text-red-500 px-1.5';
            del.innerHTML = '<i class="fa fa-trash text-[11px]"></i>';
            del.onclick = async () => {
                await RomuloDB.deleteItem('tasks', task.id);
                await renderTasksUI();
            };

            row.appendChild(chk);
            row.appendChild(badge);
            row.appendChild(span);
            row.appendChild(del);
            listEl.appendChild(row);
        });
    }

    // --- NOTES LOGIC (RomuloDBv2) ---
    async function saveNotesToDB() {
        await RomuloDB.putItem('notes', {
            id: 'scratchpad',
            content: notesTextarea.value,
            updatedAt: Date.now()
        });
    }

    notesTextarea.addEventListener('input', () => {
        saveNotesToDB();
    });

    btnNotesTimestamp.addEventListener('click', () => {
        const stamp = new Date().toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
        notesTextarea.value += (notesTextarea.value ? '\n\n' : '') + `[${stamp}] `;
        saveNotesToDB();
        notesTextarea.focus();
    });

    btnNotesCopy.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(notesTextarea.value);
        } catch (e) {}
    });

    btnNotesExport.addEventListener('click', exportNotesAsFile);

    btnNotesClear.addEventListener('click', async () => {
        notesTextarea.value = '';
        await saveNotesToDB();
    });

    function exportNotesAsFile() {
        const content = notesTextarea.value || 'Sin notas registradas.';
        const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Romulo_Notas_${formatDateISO(new Date())}.txt`;
        a.click();
        URL.revokeObjectURL(url);
    }

    // --- REMINDERS LOGIC ---
    remAddBtn.addEventListener('click', async () => {
        const title = remNewTitle.value.trim();
        const timeVal = remNewTime.value;
        if (!title || !timeVal) return;

        const [hh, mm] = timeVal.split(':').map(Number);
        const target = new Date();
        target.setHours(hh, mm, 0, 0);
        if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1);

        await RomuloDB.putItem('reminders', {
            id: Date.now().toString(),
            title,
            triggerAt: target.getTime(),
            triggered: false
        });
        remNewTitle.value = '';
        remNewTime.value = '';
        await renderRemindersUI();
    });

    async function renderRemindersUI() {
        const listEl = document.getElementById('reminders-list');
        if (!listEl) return;
        const rems = (await RomuloDB.getAll('reminders')).sort((a, b) => a.triggerAt - b.triggerAt);
        listEl.innerHTML = '';

        if (rems.length === 0) {
            listEl.innerHTML = '<div class="text-gray-600 text-xs italic text-center py-6">Sin recordatorios activos</div>';
            return;
        }

        rems.forEach((r) => {
            const row = document.createElement('div');
            row.className = `flex items-center gap-2.5 border p-2 rounded ${r.triggered ? 'bg-white/5 border-white/10 opacity-50' : 'bg-[#ffff00]/5 border-[#ffff00]/25'}`;
            const timeStr = new Date(r.triggerAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

            const tSpan = document.createElement('span');
            tSpan.className = 'text-[#ffff00] font-mono text-[10px] w-12 shrink-0';
            tSpan.textContent = timeStr;

            const titleSpan = document.createElement('span');
            titleSpan.className = 'text-gray-200 text-xs flex-1 truncate';
            titleSpan.textContent = r.title;

            const del = document.createElement('button');
            del.className = 'text-red-500/60 hover:text-red-500 px-1.5';
            del.innerHTML = '<i class="fa fa-times"></i>';
            del.onclick = async () => {
                await RomuloDB.deleteItem('reminders', r.id);
                await renderRemindersUI();
            };

            row.appendChild(tSpan);
            row.appendChild(titleSpan);
            row.appendChild(del);
            listEl.appendChild(row);
        });
    }

    async function checkDueAlerts() {
        const now = Date.now();
        // 1. Check custom reminders
        const reminders = await RomuloDB.getAll('reminders');
        for (const r of reminders) {
            if (!r.triggered && r.triggerAt <= now) {
                r.triggered = true;
                await RomuloDB.putItem('reminders', r);
                await renderRemindersUI();
                playAlertChime();
                if (!romuloSpeaking) {
                    speak(`Atención ${getSafeUser()}, tienes un recordatorio: ${r.title}.`, () => { isProcessing = false; });
                }
            }
        }

        // 2. Check today's calendar events at exact minute
        const todayStr = formatDateISO(new Date());
        const nowHHMM = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', hour12: false });
        const events = await RomuloDB.getEventsByDate(todayStr);
        for (const ev of events) {
            if (!ev.notified && ev.time === nowHHMM) {
                ev.notified = true;
                await RomuloDB.addEvent(ev);
                playAlertChime();
                if (!romuloSpeaking) {
                    speak(`Aviso de agenda para ${getSafeUser()}: a las ${ev.time} tienes ${ev.title}.`, () => { isProcessing = false; });
                }
            }
        }
    }

    // --- FOCUS / POMODORO LOGIC ---
    function updateFocusTimerDisplay() {
        const m = String(Math.floor(focusTimeLeft / 60)).padStart(2, '0');
        const s = String(focusTimeLeft % 60).padStart(2, '0');
        focusTimerEl.innerText = `${m}:${s}`;
        focusPhaseEl.innerText = focusPhase === 'TRABAJO' ? 'SESIÓN DE TRABAJO' : 'PAUSA DE DESCANSO';
    }

    function setFocusMinutes(mins, phase = 'TRABAJO') {
        if (focusInterval) clearInterval(focusInterval);
        focusRunning = false;
        focusPhase = phase;
        focusTotalSeconds = mins * 60;
        focusTimeLeft = focusTotalSeconds;
        updateFocusTimerDisplay();
    }

    function startFocusTimer() {
        if (focusRunning) return;
        if (focusTimeLeft <= 0) focusTimeLeft = focusTotalSeconds;
        focusRunning = true;
        if (focusInterval) clearInterval(focusInterval);
        focusInterval = setInterval(() => {
            focusTimeLeft--;
            updateFocusTimerDisplay();
            if (focusTimeLeft <= 0) {
                clearInterval(focusInterval);
                focusRunning = false;
                playAlertChime();
                if (focusPhase === 'TRABAJO') {
                    speak(`Protocolo Focus completado, ${getSafeUser()}. Te sugiero un descanso de 5 minutos.`, () => { isProcessing = false; });
                    setFocusMinutes(5, 'DESCANSO');
                } else {
                    speak(`Descanso finalizado, ${getSafeUser()}. Listos para retomar el trabajo.`, () => { isProcessing = false; });
                    setFocusMinutes(25, 'TRABAJO');
                }
            }
        }, 1000);
    }

    function pauseFocusTimer() {
        if (focusInterval) clearInterval(focusInterval);
        focusRunning = false;
    }

    btnFocus15.addEventListener('click', () => setFocusMinutes(15, 'TRABAJO'));
    btnFocus25.addEventListener('click', () => setFocusMinutes(25, 'TRABAJO'));
    btnFocus45.addEventListener('click', () => setFocusMinutes(45, 'TRABAJO'));
    btnFocusStart.addEventListener('click', startFocusTimer);
    btnFocusPause.addEventListener('click', pauseFocusTimer);
    btnFocusStop.addEventListener('click', () => setFocusMinutes(Math.round(focusTotalSeconds / 60), focusPhase));

    // --- CONTACTS & EMAIL DRAFT LOGIC ---
    contactAddBtn.addEventListener('click', async () => {
        const name = contactNewName.value.trim();
        if (!name) return;
        await RomuloDB.putItem('contacts', {
            id: Date.now().toString(),
            name,
            role: contactNewRole.value.trim(),
            email: contactNewEmail.value.trim(),
            phone: contactNewPhone.value.trim()
        });
        contactNewName.value = '';
        contactNewRole.value = '';
        contactNewEmail.value = '';
        contactNewPhone.value = '';
        await renderContactsUI();
    });

    contactSearchInput.addEventListener('input', renderContactsUI);

    async function renderContactsUI() {
        const listEl = document.getElementById('contacts-list');
        if (!listEl) return;
        const query = normalizeText(contactSearchInput.value || '');
        let contacts = await RomuloDB.getAll('contacts');
        contacts.sort((a, b) => a.name.localeCompare(b.name));
        if (query) {
            contacts = contacts.filter((c) =>
                normalizeText(c.name).includes(query) ||
                normalizeText(c.role).includes(query) ||
                normalizeText(c.email).includes(query)
            );
        }

        listEl.innerHTML = '';
        if (contacts.length === 0) {
            listEl.innerHTML = '<div class="text-gray-600 text-xs italic text-center py-6">Sin contactos guardados</div>';
            return;
        }

        contacts.forEach((c) => {
            const card = document.createElement('div');
            card.className = 'flex items-center justify-between gap-2 bg-[#ffff00]/5 border border-[#ffff00]/20 p-2.5 rounded';

            const info = document.createElement('div');
            info.className = 'min-w-0 flex-1';
            const n = document.createElement('div');
            n.className = 'text-xs font-bold text-white truncate';
            n.textContent = c.name + (c.role ? ` · ${c.role}` : '');
            const sub = document.createElement('div');
            sub.className = 'text-[10px] font-mono text-gray-400 truncate';
            sub.textContent = [c.email, c.phone].filter(Boolean).join(' | ') || 'Sin datos de contacto';
            info.appendChild(n);
            info.appendChild(sub);

            const actions = document.createElement('div');
            actions.className = 'flex items-center gap-2 shrink-0';

            if (c.email) {
                const mailBtn = document.createElement('button');
                mailBtn.className = 'text-[#ffff00]/70 hover:text-[#ffff00] px-1.5';
                mailBtn.title = 'Redactar correo';
                mailBtn.innerHTML = '<i class="fa fa-envelope text-xs"></i>';
                mailBtn.onclick = () => openEmailDraft(c.email, '', '');
                actions.appendChild(mailBtn);
            }

            const delBtn = document.createElement('button');
            delBtn.className = 'text-red-500/60 hover:text-red-500 px-1.5';
            delBtn.innerHTML = '<i class="fa fa-trash text-xs"></i>';
            delBtn.onclick = async () => {
                await RomuloDB.deleteItem('contacts', c.id);
                await renderContactsUI();
            };
            actions.appendChild(delBtn);

            card.appendChild(info);
            card.appendChild(actions);
            listEl.appendChild(card);
        });
    }

    function openEmailDraft(to = '', subject = '', body = '') {
        emailToInput.value = to;
        emailSubjectInput.value = subject;
        emailBodyInput.value = body;
        updateMailtoHref();
        emailDraftModal.classList.remove('hidden');
        emailDraftModal.classList.add('flex');
    }

    function updateMailtoHref() {
        const to = encodeURIComponent(emailToInput.value.trim());
        const subj = encodeURIComponent(emailSubjectInput.value.trim());
        const body = encodeURIComponent(emailBodyInput.value.trim());
        sendEmailMailto.href = `mailto:${to}?subject=${subj}&body=${body}`;
    }

    [emailToInput, emailSubjectInput, emailBodyInput].forEach((inp) => inp.addEventListener('input', updateMailtoHref));
    closeEmailModalBtn.addEventListener('click', () => {
        emailDraftModal.classList.add('hidden');
        emailDraftModal.classList.remove('flex');
    });
    copyEmailBtn.addEventListener('click', async () => {
        const txt = `Para: ${emailToInput.value}\nAsunto: ${emailSubjectInput.value}\n\n${emailBodyInput.value}`;
        try { await navigator.clipboard.writeText(txt); } catch (e) {}
    });

    // --- DAILY EXECUTIVE BRIEFING ---
    async function runExecutiveBriefing() {
        const todayStr = formatDateISO(new Date());
        const todayEvents = await RomuloDB.getEventsByDate(todayStr);
        const tasks = (await RomuloDB.getAll('tasks')).filter((t) => !t.completed);
        const highTasks = tasks.filter((t) => t.priority === 'alta');
        const activeReminders = (await RomuloDB.getAll('reminders')).filter((r) => !r.triggered);

        const timeNow = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
        const dateNow = new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });

        let summaryHtml = `
            <div class="font-mono text-xs space-y-3">
                <div class="text-[#ffff00] font-bold border-b border-[#ffff00]/30 pb-1">RESUMEN EJECUTIVO — ${dateNow.toUpperCase()} (${timeNow})</div>
                <div><strong class="text-white">Citas hoy (${todayEvents.length}):</strong> ${todayEvents.length ? todayEvents.map((e) => `<div class="text-gray-300 ml-2">• ${e.time} - ${e.title}</div>`).join('') : '<span class="text-gray-500">Sin citas.</span>'}</div>
                <div><strong class="text-white">Tareas pendientes (${tasks.length}):</strong> ${tasks.length ? tasks.slice(0, 6).map((t) => `<div class="text-gray-300 ml-2">• [${t.priority.toUpperCase()}] ${t.title}</div>`).join('') : '<span class="text-gray-500">Al día.</span>'}</div>
                <div><strong class="text-white">Avisos activos:</strong> ${activeReminders.length}</div>
            </div>
        `;
        currentRawText = cleanTextForSpeech(summaryHtml);
        showVisualPanel(summaryHtml);

        let speech = `Resumen ejecutivo para ${getSafeUser()}. Hoy es ${dateNow} y son las ${timeNow}. `;
        speech += todayEvents.length
            ? `Tienes ${todayEvents.length} citas programadas: ` + todayEvents.map((e) => `${e.title} a las ${e.time}`).join(', ') + '. '
            : 'No tienes citas programadas para hoy. ';
        speech += tasks.length
            ? `Tienes ${tasks.length} tareas pendientes${highTasks.length ? `, de las cuales ${highTasks.length} son de prioridad alta` : ''}. `
            : 'No tienes tareas pendientes. ';
        if (activeReminders.length) speech += `Además hay ${activeReminders.length} recordatorios activos.`;

        speak(speech, () => { isProcessing = false; });
    }

    // ========================================================================
    // MODO DUAL (LLAMADA P2P DE DOS PERSONAS CON RÓMULO COMPARTIDO)
    // ========================================================================
    if (btnDualConnect) {
        btnDualConnect.addEventListener('click', () => {
            if (isDualMode) destroyDualSession(false);
            else startDualSessionAsHost();
        });
    }

    if (closeDualModalBtn) {
        closeDualModalBtn.addEventListener('click', () => {
            dualModal.classList.remove('opacity-100', 'scale-100');
            dualModal.classList.add('opacity-0', 'scale-95');
            setTimeout(() => {
                dualModal.classList.add('hidden');
                dualModal.classList.remove('flex');
            }, 400);
        });
    }

    if (copyDualBtn) {
        copyDualBtn.addEventListener('click', async () => {
            try {
                await navigator.clipboard.writeText(dualLinkInput.value);
                const icon = copyDualBtn.querySelector('i');
                if (icon) {
                    icon.className = 'fa fa-check text-green-400';
                    setTimeout(() => { icon.className = 'fa fa-copy'; }, 2000);
                }
            } catch (e) {}
        });
    }

    if (btnDualMute) {
        btnDualMute.addEventListener('click', () => {
            dualIsMuted = !dualIsMuted;
            if (dualLocalStream) {
                dualLocalStream.getAudioTracks().forEach((t) => { t.enabled = !dualIsMuted; });
            }
            dualMuteIcon.className = dualIsMuted ? 'fa fa-microphone-slash text-xs text-red-400' : 'fa fa-microphone text-xs';
        });
    }

    if (btnDualHangup) {
        btnDualHangup.addEventListener('click', () => destroyDualSession(false));
    }

    async function startDualSessionAsHost() {
        dualRoomId = generateRandomString(12);
        const baseUrl = window.location.origin === 'null' ? window.location.href.split('?')[0] : (window.location.origin + window.location.pathname);
        const link = `${baseUrl}?dual=${dualRoomId}`;
        dualLinkInput.value = link;

        dualModal.classList.remove('hidden');
        dualModal.classList.add('flex');
        setTimeout(() => {
            dualModal.classList.remove('opacity-0', 'scale-95');
            dualModal.classList.add('opacity-100', 'scale-100');
        }, 10);

        initDualSession(true, dualRoomId);
    }

    function startDualCallTimer() {
        if (dualTimerInterval) clearInterval(dualTimerInterval);
        dualCallSeconds = 0;
        dualCallTimerEl.innerText = '00:00';
        dualTimerInterval = setInterval(() => {
            dualCallSeconds++;
            const m = String(Math.floor(dualCallSeconds / 60)).padStart(2, '0');
            const s = String(dualCallSeconds % 60).padStart(2, '0');
            dualCallTimerEl.innerText = `${m}:${s}`;
        }, 1000);
    }

    function attachRemoteAudioStream(stream) {
        if (dualRemoteAudio) dualRemoteAudio.remove();
        dualRemoteAudio = document.createElement('audio');
        dualRemoteAudio.srcObject = stream;
        dualRemoteAudio.autoplay = true;
        dualRemoteAudio.playsInline = true;
        document.body.appendChild(dualRemoteAudio);
        dualRemoteAudio.play().catch(() => {});
    }

    function sendDualData(payload) {
        if (dualDataConn && dualDataConn.open) {
            try { dualDataConn.send(payload); } catch (e) {}
        }
    }

    function setupDualDataConn(conn) {
        dualDataConn = conn;
        conn.on('open', () => {
            sendDualData({ type: 'hello', name: getSafeUser() });
            dualCallStatus.innerText = 'LLAMADA DUAL CONECTADA';
            if (dualModalStatus) {
                dualModalStatus.innerHTML = '<span class="w-2 h-2 rounded-full bg-green-400"></span><span>¡Participante conectado a la llamada!</span>';
            }
            startDualCallTimer();
            if (isInitiator) {
                const msg = `Enlace dual establecido. ${dualRemoteName} y ${getSafeUser()}, recordad que para hablar conmigo debéis empezar la frase diciendo Rómulo.`;
                sendDualData({ type: 'romulo_speak', text: msg });
                speak(msg, () => { isProcessing = false; });
            }
        });

        conn.on('data', async (data) => {
            if (!data || !data.type) return;
            if (data.type === 'hello') {
                dualRemoteName = data.name || (isInitiator ? 'Invitado' : 'Anfitrión');
                dualParticipantsEl.innerText = `${getSafeUser()} & ${dualRemoteName}`;
            } else if (data.type === 'dual_command' && isInitiator) {
                // Guest invoked "Rómulo <comando>" -> Host executes on shared Rómulo
                showTranscriptPill(`[${data.speaker || dualRemoteName}] Rómulo ${data.rawCmd}`, true);
                await processCommand(data.rawCmd, data.normCmd, data.speaker || dualRemoteName);
            } else if (data.type === 'romulo_speak' && !isInitiator) {
                if (data.visualHtml) showVisualPanel(data.visualHtml);
                speak(data.text, () => { isProcessing = false; });
            } else if (data.type === 'hangup') {
                destroyDualSession(true);
            }
        });

        conn.on('close', () => {
            if (isDualMode) destroyDualSession(true);
        });
    }

    async function initDualSession(initiator, token) {
        isDualMode = true;
        document.body.classList.add('dual-mode');
        if (dualStatusIcon) dualStatusIcon.classList.replace('text-gray-600', 'text-purple-500');
        restoreActiveModeTheme();

        dualCallBar.classList.remove('hidden');
        dualCallStatus.innerText = initiator ? 'ESPERANDO INVITADO...' : 'CONECTANDO CON ANFITRIÓN...';
        dualParticipantsEl.innerText = `${getSafeUser()} (tú)`;

        try {
            dualLocalStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch (e) {
            dualCallStatus.innerText = 'SIN ACCESO AL MICRÓFONO';
            speak(`No pude acceder al micrófono para la llamada dual, ${getSafeUser()}.`, () => { isProcessing = false; });
            return;
        }

        if (typeof Peer === 'undefined') {
            dualCallStatus.innerText = 'PEERJS NO DISPONIBLE';
            speak('Error al cargar el módulo de llamada en tiempo real.', () => { isProcessing = false; });
            return;
        }

        const hostPeerId = `romulo-dual-host-${token}`;
        peerInstance = initiator ? new Peer(hostPeerId) : new Peer();

        peerInstance.on('open', () => {
            if (initiator) {
                if (!isListening) {
                    startAudioAndRecognition(true);
                }
                speak(`Sesión dual lista, ${getSafeUser()}. Comparte el enlace con la otra persona.`, () => { isProcessing = false; });
            } else {
                // Guest connects both MediaCall and DataChannel to Host
                const call = peerInstance.call(hostPeerId, dualLocalStream);
                dualMediaCall = call;
                call.on('stream', (remoteStream) => attachRemoteAudioStream(remoteStream));
                call.on('close', () => { if (isDualMode) destroyDualSession(true); });

                const conn = peerInstance.connect(hostPeerId, { reliable: true });
                setupDualDataConn(conn);

                if (!isListening) {
                    startAudioAndRecognition(true);
                }
            }
        });

        if (initiator) {
            peerInstance.on('call', (incomingCall) => {
                dualMediaCall = incomingCall;
                incomingCall.answer(dualLocalStream);
                incomingCall.on('stream', (remoteStream) => attachRemoteAudioStream(remoteStream));
                incomingCall.on('close', () => { if (isDualMode) destroyDualSession(true); });
            });

            peerInstance.on('connection', (incomingConn) => {
                setupDualDataConn(incomingConn);
            });
        }

        peerInstance.on('error', (err) => {
            dualCallStatus.innerText = `ERROR RED DUAL (${err.type || 'conexión'})`;
        });
    }

    function destroyDualSession(fromRemote = false) {
        if (!isDualMode) return;
        if (!fromRemote) sendDualData({ type: 'hangup' });

        isDualMode = false;
        document.body.classList.remove('dual-mode');
        if (dualStatusIcon) dualStatusIcon.classList.replace('text-purple-500', 'text-gray-600');
        dualCallBar.classList.add('hidden');

        if (dualTimerInterval) clearInterval(dualTimerInterval);
        if (dualMediaCall) { try { dualMediaCall.close(); } catch (e) {} dualMediaCall = null; }
        if (dualDataConn) { try { dualDataConn.close(); } catch (e) {} dualDataConn = null; }
        if (peerInstance) { try { peerInstance.destroy(); } catch (e) {} peerInstance = null; }
        if (dualLocalStream) { dualLocalStream.getTracks().forEach((t) => t.stop()); dualLocalStream = null; }
        if (dualRemoteAudio) { dualRemoteAudio.remove(); dualRemoteAudio = null; }

        if (dualModal && !dualModal.classList.contains('hidden')) {
            dualModal.classList.add('hidden');
            dualModal.classList.remove('flex');
        }

        if (!isInitiator) {
            const cleanUrl = window.location.origin === 'null' ? window.location.href.split('?')[0] : (window.location.origin + window.location.pathname);
            window.history.replaceState({}, document.title, cleanUrl);
        }

        restoreActiveModeTheme();
        speak(`Sesión dual finalizada, ${getSafeUser()}.`, () => { isProcessing = false; });
    }

    // ========================================================================
    // THEME, MODALS & VISUAL PANEL
    // ========================================================================
    function hexToRgb(hex) {
        const r = parseInt(hex.slice(1, 3), 16);
        const g = parseInt(hex.slice(3, 5), 16);
        const b = parseInt(hex.slice(5, 7), 16);
        return `${r}, ${g}, ${b}`;
    }

    function updateThemeColors(color) {
        const rgb = hexToRgb(color);
        modalCommands.style.borderColor = `rgba(${rgb}, 0.5)`;
        modalCommands.style.boxShadow = `0 0 30px rgba(${rgb}, 0.3)`;
        cmdHeaderBorder.style.borderColor = `rgba(${rgb}, 0.3)`;
        closeCmdBtn.style.color = color;

        visualModal.style.borderColor = `rgba(${rgb}, 0.5)`;
        visualModal.style.boxShadow = `0 0 40px rgba(${rgb}, 0.2)`;
        visualHeaderBorder.style.borderColor = `rgba(${rgb}, 0.3)`;
        visualHeaderText.style.color = color;
        visualPulse.style.backgroundColor = color;
        copyVisualBtn.style.color = color;
        closeVisualBtn.style.color = color;
    }

    closeCmdBtn.addEventListener('click', () => modalCommands.classList.add('hidden'));

    closeVisualBtn.addEventListener('click', () => {
        if (isMobile) {
            visualModal.classList.remove('opacity-100', 'scale-100');
            visualModal.classList.add('opacity-0', 'scale-95');
        } else {
            visualModal.classList.remove('opacity-100', 'translate-x-0');
            visualModal.classList.add('opacity-0', 'translate-x-10');
        }
        setTimeout(() => {
            visualModal.classList.add('hidden');
            visualModal.classList.remove('flex');
        }, 400);
    });

    copyVisualBtn.addEventListener('click', async () => {
        if (!currentRawText) return;
        try {
            await navigator.clipboard.writeText(currentRawText);
            const icon = copyVisualBtn.querySelector('i');
            if (icon) {
                icon.className = 'fa fa-check text-green-400';
                setTimeout(() => { icon.className = 'fa fa-copy'; }, 2000);
            }
        } catch (err) {}
    });

    function showVisualPanel(contentHtml) {
        visualContent.innerHTML = contentHtml;
        visualModal.classList.remove('hidden');
        visualModal.classList.add('flex');
        setTimeout(() => {
            if (isMobile) {
                visualModal.classList.remove('opacity-0', 'scale-95');
                visualModal.classList.add('opacity-100', 'scale-100');
            } else {
                visualModal.classList.remove('opacity-0', 'translate-x-10');
                visualModal.classList.add('opacity-100', 'translate-x-0');
            }
        }, 10);
    }

    function showCommandsModal() {
        listCmd.innerHTML = '';
        let currentCommands = baseCommands;
        if (isDualMode) currentCommands = dualCommands;
        else if (isExecMode) currentCommands = execCommands;
        else if (isAiMode) currentCommands = aiCommands;

        currentCommands.forEach((cmd) => {
            const li = document.createElement('li');
            li.innerText = `> ${cmd}`;
            listCmd.appendChild(li);
        });
        modalCommands.classList.remove('hidden');
    }

    // ========================================================================
    // SPEECH SYNTHESIS & SPEECH RECOGNITION (CON WAKE WORD "RÓMULO")
    // ========================================================================
    function loadVoices() {
        voices = window.speechSynthesis ? window.speechSynthesis.getVoices() : [];
    }
    if (window.speechSynthesis) {
        window.speechSynthesis.onvoiceschanged = loadVoices;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = false;
        recognition.lang = 'es-ES';

        recognition.onresult = async (event) => {
            if (isProcessing || romuloSpeaking) return;
            const rawTranscript = event.results[event.results.length - 1][0].transcript.trim();
            if (!rawTranscript) return;

            // Primera vez: esperando el nombre del usuario
            if (awaitingUserName) {
                const candidate = extractUserNameFromPhrase(rawTranscript);
                if (candidate.length >= 2) {
                    isProcessing = true;
                    userName = candidate;
                    awaitingUserName = false;
                    await RomuloDB.setMemory('userName', userName);
                    updateUserBadgeUI();
                    showTranscriptPill(rawTranscript, true);
                    speak(
                        `Encantado, ${userName}. He guardado tu nombre en mi base de datos RomuloDBv2. A partir de ahora, recuerda que para darme cualquier orden debes empezar diciendo Rómulo seguido de tu petición.`,
                        () => { isProcessing = false; }
                    );
                } else {
                    isProcessing = true;
                    speak('No pude entender tu nombre. Por favor, dime cómo te llamas.', () => { isProcessing = false; });
                }
                return;
            }

            // En todo momento, las órdenes deben empezar por "Rómulo"
            const parsedWake = extractWakeCommand(rawTranscript);
            if (!parsedWake) {
                // No va dirigido a Rómulo (conversación normal o entre dos personas en Modo Dual)
                showTranscriptPill(rawTranscript, false);
                return;
            }

            showTranscriptPill(rawTranscript, true);

            if (!parsedWake.normCmd) {
                isProcessing = true;
                speak(`¿Sí, ${getSafeUser()}? Dime Rómulo seguido de tu petición.`, () => { isProcessing = false; });
                return;
            }

            isProcessing = true;
            // Si estamos en Modo Dual como Invitado, reenviamos la orden al anfitrión para ejecutar en el Rómulo compartido
            if (isDualMode && !isInitiator) {
                if (dualDataConn && dualDataConn.open) {
                    sendDualData({
                        type: 'dual_command',
                        rawCmd: parsedWake.rawCmd,
                        normCmd: parsedWake.normCmd,
                        speaker: getSafeUser()
                    });
                    setTimeout(() => { isProcessing = false; }, 1200);
                } else {
                    speak(`No hay conexión activa con el anfitrión de la llamada, ${getSafeUser()}.`, () => { isProcessing = false; });
                }
                return;
            }

            await processCommand(parsedWake.rawCmd, parsedWake.normCmd, getSafeUser());
        };

        recognition.onerror = (e) => {
            if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
                statusText.innerText = 'ERROR: PERMISO DE MICRÓFONO DENEGADO';
            }
        };

        recognition.onend = () => {
            if (isListening && !romuloSpeaking) {
                setTimeout(() => {
                    if (isListening && !romuloSpeaking) {
                        try { recognition.start(); } catch (e) {}
                    }
                }, 250);
            }
        };
    }

    async function startAudioAndRecognition(silentGreeting = false) {
        if (isListening) return;
        try {
            loadVoices();
            audioContext = new (window.AudioContext || window.webkitAudioContext)();
            if (audioContext.state === 'suspended') await audioContext.resume();

            try {
                micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                analyser = audioContext.createAnalyser();
                analyser.fftSize = 128;
                analyser.smoothingTimeConstant = 0.8;
                microphone = audioContext.createMediaStreamSource(micStream);
                microphone.connect(analyser);
                dataArray = new Uint8Array(analyser.frequencyBinCount);
            } catch (micErr) {
                if (!isMobile) throw micErr;
            }

            isListening = true;
            statusText.innerText = 'ESCUCHANDO · DI "RÓMULO + TU PETICIÓN"';
            micStatus.classList.remove('bg-red-900', 'bg-red-500', 'animate-pulse');
            micStatus.classList.add('bg-green-500');
            micText.innerText = 'SISTEMA EN LÍNEA';

            drawVisualizer();
            if (recognition) {
                try { recognition.start(); } catch (e) {}
            }

            if (!silentGreeting) {
                isProcessing = true;
                if (!userName) {
                    awaitingUserName = true;
                    speak(
                        'Sistemas en línea. Soy Rómulo, tu asistente virtual. Veo que es tu primera vez aquí. Por favor, dime tu nombre para registrarlo en mi base de datos.',
                        () => { isProcessing = false; }
                    );
                } else {
                    speak(
                        `Sistemas en línea. Bienvenido de nuevo, ${userName}. Recuerda empezar tus órdenes diciendo Rómulo.`,
                        () => { isProcessing = false; }
                    );
                }
            }
        } catch (err) {
            statusText.innerText = 'ERROR: ACCESO AL MICRÓFONO DENEGADO';
            micStatus.classList.replace('bg-red-900', 'bg-red-500');
            micStatus.classList.remove('animate-pulse');
        }
    }

    function shutdownRomulo() {
        isListening = false;
        isProcessing = false;
        awaitingUserName = false;
        if (recognition) { try { recognition.stop(); } catch (e) {} }
        if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; }
        if (visualizerAnimId) { cancelAnimationFrame(visualizerAnimId); visualizerAnimId = null; }
        if (isDualMode) destroyDualSession(false);

        statusText.innerText = 'PULSE LA ESFERA PARA INICIAR PROTOCOLO DE AUDIO';
        micStatus.classList.remove('bg-green-500');
        micStatus.classList.add('bg-red-900', 'animate-pulse');
        micText.innerText = 'SISTEMA EN ESPERA';
    }

    container.addEventListener('click', () => startAudioAndRecognition(false));

    // ========================================================================
    // EXTERNAL FREE PUBLIC UTILITIES (NO API KEY NEEDED)
    // ========================================================================
    function cleanTextForSpeech(str) {
        if (!str) return '';
        const temp = document.createElement('div');
        temp.innerHTML = str;
        let decoded = temp.textContent || temp.innerText || '';
        return decoded.replace(/<[^>]*>?/gm, ' ').replace(/[*#_\[\]`~]/g, '').replace(/\s+/g, ' ').trim();
    }

    function getWMOResponse(code) {
        if (code === 0) return 'Cielo completamente despejado';
        if (code > 0 && code <= 3) return 'Cielo parcialmente nublado';
        if (code === 45 || code === 48) return 'Niebla en el área';
        if (code >= 51 && code <= 67) return 'Precipitaciones o lloviznas';
        if (code >= 71 && code <= 77) return 'Caída de nieve';
        if (code >= 95) return 'Tormenta eléctrica inminente';
        return 'Condiciones atmosféricas mixtas';
    }

    function checkAlertLevel(wind, weatherCode) {
        if (wind >= 120 || weatherCode >= 95) return 'Alerta Roja. Peligro extremo.';
        if (wind >= 90 || (weatherCode >= 61 && weatherCode <= 65)) return 'Alerta Naranja. Riesgo atmosférico importante.';
        if (wind >= 70 || (weatherCode >= 51 && weatherCode <= 55)) return 'Alerta Amarilla. Precaución en exteriores.';
        return null;
    }

    function generateFartSound(callback) {
        if (!audioContext) { if (callback) callback(); return; }
        const osc = audioContext.createOscillator();
        const filter = audioContext.createBiquadFilter();
        const gain = audioContext.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(60, audioContext.currentTime);
        osc.frequency.exponentialRampToValueAtTime(10, audioContext.currentTime + 0.4);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1000, audioContext.currentTime);
        filter.frequency.exponentialRampToValueAtTime(50, audioContext.currentTime + 0.4);
        gain.gain.setValueAtTime(1, audioContext.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.4);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioContext.destination);
        osc.start();
        osc.stop(audioContext.currentTime + 0.5);
        setTimeout(() => { if (callback) callback(); }, 600);
    }

    async function searchAndPlaySpotify(query, isRandom = false) {
        if (!spotifyToken || !spotifyDeviceId) {
            speak(`El enlace con Spotify no está activo, ${getSafeUser()}. Pulsa el icono de Spotify arriba para configurarlo.`, () => { isProcessing = false; });
            return;
        }
        try {
            const res = await fetch(`${SPOTIFY_API}/search?q=${encodeURIComponent(query)}&type=track&limit=10`, {
                headers: { Authorization: `Bearer ${spotifyToken}` }
            });
            const data = await res.json();
            if (data.tracks && data.tracks.items.length > 0) {
                const track = isRandom
                    ? data.tracks.items[Math.floor(Math.random() * data.tracks.items.length)]
                    : data.tracks.items[0];
                await fetch(`${SPOTIFY_API}/me/player/play?device_id=${spotifyDeviceId}`, {
                    method: 'PUT',
                    headers: { Authorization: `Bearer ${spotifyToken}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ uris: [track.uri] })
                });
                speak(`Reproduciendo ${cleanTextForSpeech(track.name)} de ${cleanTextForSpeech(track.artists[0].name)}.`, () => { isProcessing = false; });
            } else {
                speak(`No encontré resultados en Spotify para ${query}.`, () => { isProcessing = false; });
            }
        } catch (e) {
            speak('Error de comunicación con Spotify.', () => { isProcessing = false; });
        }
    }

    async function fetchNews(category) {
        globalNewsRequestCount++;
        try {
            const res = await fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(newsFeeds[category])}`);
            const data = await res.json();
            if (data.status === 'ok' && data.items.length > 0) {
                const validItems = data.items.filter((item) => {
                    const cleanTitle = cleanTextForSpeech(item.title);
                    const hist = newsHistory.find((h) => h.title === cleanTitle);
                    return !hist || (hist.showCount === 1 && globalNewsRequestCount - hist.firstSeenAt >= 10);
                });
                if (validItems.length === 0) return `Ya te he leído todos los titulares recientes de ${category}, ${getSafeUser()}.`;
                const picked = validItems[Math.floor(Math.random() * validItems.length)];
                const title = cleanTextForSpeech(picked.title);
                const hist = newsHistory.find((h) => h.title === title);
                if (!hist) newsHistory.push({ title, firstSeenAt: globalNewsRequestCount, showCount: 1 });
                else hist.showCount++;

                newsStateContext = {
                    state: 'ASK_MORE_OR_OTHER',
                    category,
                    description: cleanTextForSpeech(picked.description)
                };
                return `Titular destacado: ${title}. Di Rómulo más información si quieres detalles, o Rómulo otra noticia.`;
            }
            return 'No pude conectar con el servicio de noticias en este momento.';
        } catch (e) {
            return 'Error de red al obtener noticias.';
        }
    }

    // Safe calculator for office math & percentages
    function evaluateOfficeMath(normText) {
        let expr = normText
            .replace(/^(?:calcula|cuanto es|dime cuanto es|haz la cuenta de|resuelve)\s+/i, '')
            .trim();

        // Pattern: "el X por ciento de Y"
        const pctOf = expr.match(/(?:el\s+)?(\d+(?:[.,]\d+)?)\s*(?:por ciento|%)\s+de\s+(\d+(?:[.,]\d+)?)/i);
        if (pctOf) {
            const p = parseFloat(pctOf[1].replace(',', '.'));
            const base = parseFloat(pctOf[2].replace(',', '.'));
            return { value: (p / 100) * base, label: `${p}% de ${base}` };
        }

        // Pattern: "X mas el Y por ciento" or "X con iva"
        const addPct = expr.match(/(\d+(?:[.,]\d+)?)\s*(?:mas|con)\s+(?:el\s+)?(\d+(?:[.,]\d+)?)\s*(?:por ciento|%)/i);
        if (addPct) {
            const base = parseFloat(addPct[1].replace(',', '.'));
            const p = parseFloat(addPct[2].replace(',', '.'));
            return { value: base * (1 + p / 100), label: `${base} + ${p}%` };
        }
        const subPct = expr.match(/(\d+(?:[.,]\d+)?)\s*menos\s+(?:el\s+)?(\d+(?:[.,]\d+)?)\s*(?:por ciento|%)/i);
        if (subPct) {
            const base = parseFloat(subPct[1].replace(',', '.'));
            const p = parseFloat(subPct[2].replace(',', '.'));
            return { value: base * (1 - p / 100), label: `${base} - ${p}%` };
        }

        const sanitized = expr
            .replace(/,/g, '.')
            .replace(/\bmas\b/g, '+')
            .replace(/\bmenos\b/g, '-')
            .replace(/\b(?:por|multiplicado por|x)\b/g, '*')
            .replace(/\b(?:entre|dividido entre|dividido por|dividido)\b/g, '/')
            .replace(/[^0-9+\-*/().\s]/g, '');

        if (!sanitized || !/\d/.test(sanitized)) return null;
        try {
            const fn = new Function(`"use strict"; return (${sanitized});`);
            const result = fn();
            if (typeof result === 'number' && Number.isFinite(result)) {
                return { value: Math.round(result * 10000) / 10000, label: sanitized };
            }
        } catch (e) {}
        return null;
    }

    // ========================================================================
    // COMMAND PROCESSOR
    // ========================================================================
    async function processCommand(rawCmd, normText, activeSpeaker = getSafeUser()) {
        let response = '';

        // 0. Pending multi-step contexts (Calendar Title, News, Weather)
        if (calendarStateContext && calendarStateContext.state === 'AWAITING_TITLE') {
            if (normText === 'cancelar' || normText === 'cancela') {
                calendarStateContext = null;
                speak(`Creación de cita cancelada, ${activeSpeaker}.`, () => { isProcessing = false; });
                return;
            }
            const newEvent = {
                id: Date.now().toString(),
                date: calendarStateContext.date,
                time: calendarStateContext.time,
                title: rawCmd.trim(),
                notified: false
            };
            await RomuloDB.addEvent(newEvent);
            calendarStateContext = null;

            const parts = parseDateISOToParts(newEvent.date);
            calSelectedDateStr = newEvent.date;
            calCurrentDate.setFullYear(parts.year);
            calCurrentDate.setMonth(parts.monthIndex);
            await updateCalendarUI();

            speak(`Cita "${newEvent.title}" guardada para el ${formatHumanDate(newEvent.date)} a las ${newEvent.time}, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }

        if (newsStateContext) {
            if (normText.includes('otra') || normText.includes('diferente') || normText.includes('siguiente')) {
                const cat = newsStateContext.category;
                newsStateContext = null;
                const resp = await fetchNews(cat);
                speak(resp, () => { isProcessing = false; });
                return;
            } else if (normText.includes('mas') || normText.includes('amplia') || normText.includes('si') || normText.includes('detalle')) {
                response = `Ampliando información para ${activeSpeaker}: ${newsStateContext.description}.`;
                newsStateContext = null;
                speak(response, () => { isProcessing = false; });
                return;
            } else {
                newsStateContext = null;
            }
        }

        if (weatherStateContext) {
            const asksHours = normText.includes('hora');
            const asksDays = normText.includes('dia') || normText.includes('manana');
            if (asksHours) {
                response = `En las próximas horas habrá unos ${weatherStateContext.data.hours.temp} grados con ${weatherStateContext.data.hours.desc}.`;
                weatherStateContext = null;
                speak(response, () => { isProcessing = false; });
                return;
            } else if (asksDays) {
                response = `Para los próximos días se esperan máximas de ${weatherStateContext.data.days.max} y mínimas de ${weatherStateContext.data.days.min}.`;
                weatherStateContext = null;
                speak(response, () => { isProcessing = false; });
                return;
            }
            weatherStateContext = null;
        }

        // 1. Change user name by voice
        const renameMatch = rawCmd.match(/(?:cambia mi nombre a|cambiame el nombre a|ll[aá]mame|mi nombre ahora es|soy)\s+(.+)/i);
        if (renameMatch && renameMatch[1] && !normText.includes('quien')) {
            const newName = extractUserNameFromPhrase(renameMatch[1]);
            if (newName.length >= 2) {
                userName = newName;
                await RomuloDB.setMemory('userName', userName);
                updateUserBadgeUI();
                speak(`Entendido. He actualizado tu nombre en RomuloDBv2. A partir de ahora me dirigiré a ti como ${userName}.`, () => { isProcessing = false; });
                return;
            }
        }

        // 2. Dual Mode commands
        if (normText.includes('activar modo dual') || normText.includes('inicia modo dual') || normText.includes('sesion dual') || normText.includes('llamada dual')) {
            if (isDualMode) {
                speak(`El modo dual ya está activo, ${activeSpeaker}.`, () => { isProcessing = false; });
            } else {
                startDualSessionAsHost();
            }
            return;
        }
        if (isDualMode && (normText.includes('termina la llamada') || normText.includes('cuelga') || normText.includes('salir del modo dual') || normText.includes('cerrar modo dual'))) {
            destroyDualSession(false);
            return;
        }

        // 3. AI Mode (Blocked check)
        if (normText.includes('activar modo ia') || normText.includes('activa el modo ia') || normText === 'modo ia') {
            toggleAiMode(true);
            return;
        }
        if (isAiMode && (normText.includes('desactivar modo ia') || normText.includes('salir del modo ia'))) {
            toggleAiMode(false);
            return;
        }
        if (isAiMode && !AI_MODE_LOCKED) {
            if (normText.includes('modo extenso')) {
                responseLengthMode = 'extenso';
                speak(`Modo extenso activado, ${activeSpeaker}.`, () => { isProcessing = false; });
            } else if (normText.includes('modo breve')) {
                responseLengthMode = 'breve';
                speak(`Modo breve activado, ${activeSpeaker}.`, () => { isProcessing = false; });
            } else if (normText.includes('imagen') || normText.includes('dibuja')) {
                generateVisualMedia(rawCmd);
            } else {
                fetchFromAI(rawCmd);
            }
            return;
        }

        // 4. Executive Mode Toggle
        if (normText.includes('activar modo ejecutivo') || normText.includes('activa el modo ejecutivo') || normText === 'modo ejecutivo' || normText.includes('abre la agenda')) {
            if (!isExecMode) toggleExecMode(true);
            else {
                openExecWindow(calendarWindow);
                await updateCalendarUI();
                speak(`Modo ejecutivo y agenda abiertos, ${activeSpeaker}.`, () => { isProcessing = false; });
            }
            return;
        }
        if (isExecMode && (normText.includes('desactivar modo ejecutivo') || normText.includes('salir del modo ejecutivo') || normText.includes('cierra la agenda'))) {
            toggleExecMode(false);
            return;
        }

        // 5. EXECUTIVE OFFICE FUNCTIONS (Calendar, Tasks, Notes, Reminders, Focus, Contacts, Briefing, Calculator, Currency, Timezones)
        // Daily briefing
        if (normText.includes('resumen del dia') || normText.includes('briefing') || normText.includes('que tengo pendiente hoy') || normText.includes('agenda del dia')) {
            if (!isExecMode) toggleExecMode(true);
            await runExecutiveBriefing();
            return;
        }

        // Open / close Calendar
        if (normText.includes('abre el calendario') || normText.includes('abrir calendario') || normText.includes('ver calendario')) {
            if (!isExecMode) toggleExecMode(true);
            openExecWindow(calendarWindow);
            await updateCalendarUI();
            speak(`Calendario desplegado, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('cierra el calendario') || normText.includes('cerrar calendario')) {
            calendarWindow.classList.add('hidden');
            speak(`Calendario cerrado, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }

        // Read Calendar events ("qué citas tengo hoy / mañana / el 5 de diciembre")
        if ((normText.includes('que citas') || normText.includes('que tengo') || normText.includes('lee mi agenda') || normText.includes('citas para') || normText.includes('reuniones')) && !normText.includes('añade') && !normText.includes('crea') && !normText.includes('pon')) {
            const targetDate = parseSpanishDate(normText) || formatDateISO(new Date());
            const events = await RomuloDB.getEventsByDate(targetDate);
            const parts = parseDateISOToParts(targetDate);
            calSelectedDateStr = targetDate;
            calCurrentDate.setFullYear(parts.year);
            calCurrentDate.setMonth(parts.monthIndex);
            if (isExecMode) await updateCalendarUI();

            if (events.length === 0) {
                speak(`No tienes citas registradas para el ${formatHumanDate(targetDate)}, ${activeSpeaker}.`, () => { isProcessing = false; });
            } else {
                const listTxt = events.map((e) => `a las ${e.time}, ${e.title}`).join('; ');
                speak(`Para el ${formatHumanDate(targetDate)} tienes ${events.length} citas: ${listTxt}.`, () => { isProcessing = false; });
            }
            return;
        }

        // Navigate calendar date
        if (normText.startsWith('ve al ') || normText.startsWith('ve a ') || normText.startsWith('ir al ') || normText.startsWith('muestra el ')) {
            const targetDate = parseSpanishDate(normText);
            if (targetDate) {
                if (!isExecMode) toggleExecMode(true);
                const parts = parseDateISOToParts(targetDate);
                calSelectedDateStr = targetDate;
                calCurrentDate.setFullYear(parts.year);
                calCurrentDate.setMonth(parts.monthIndex);
                openExecWindow(calendarWindow);
                await updateCalendarUI();
                speak(`Mostrando el ${formatHumanDate(targetDate)}, ${activeSpeaker}.`, () => { isProcessing = false; });
                return;
            }
        }

        // Add calendar event
        if (/(?:añade|crea|pon|agenda|guarda|programa).*(?:cita|evento|reunion|junta|llamada)/i.test(normText)) {
            const targetDate = parseSpanishDate(normText) || calSelectedDateStr || formatDateISO(new Date());
            const targetTime = parseSpanishTime(normText) || '10:00';

            // Try extracting inline title ("... con titulo X" or "... llamada con ventas")
            let inlineTitle = '';
            const explicitTitle = rawCmd.match(/(?:con t[ií]tulo|titulada|llamada|sobre|tema|de nombre)\s+(.+)$/i);
            if (explicitTitle && explicitTitle[1]) {
                inlineTitle = explicitTitle[1].trim();
            }

            if (inlineTitle) {
                await RomuloDB.addEvent({
                    id: Date.now().toString(),
                    date: targetDate,
                    time: targetTime,
                    title: inlineTitle,
                    notified: false
                });
                const parts = parseDateISOToParts(targetDate);
                calSelectedDateStr = targetDate;
                calCurrentDate.setFullYear(parts.year);
                calCurrentDate.setMonth(parts.monthIndex);
                if (isExecMode) await updateCalendarUI();
                speak(`Cita "${inlineTitle}" agendada para el ${formatHumanDate(targetDate)} a las ${targetTime}, ${activeSpeaker}.`, () => { isProcessing = false; });
                return;
            }

            calendarStateContext = { state: 'AWAITING_TITLE', date: targetDate, time: targetTime };
            speak(`De acuerdo, ${activeSpeaker}. Para el ${formatHumanDate(targetDate)} a las ${targetTime}. Di Rómulo seguido del título de la cita, o Rómulo cancelar.`, () => { isProcessing = false; });
            return;
        }

        // Delete calendar event
        if (/(?:borra|elimina|cancela|quita).*(?:cita|evento|reunion)/i.test(normText)) {
            const allEvents = await RomuloDB.getAllEvents();
            const search = normText.replace(/^(?:borra|elimina|cancela|quita)\s+(?:la\s+|las\s+)?(?:cita|citas|evento|reunion)\s*(?:de\s+|del\s+)?/i, '').trim();
            const dateFromCmd = parseSpanishDate(normText);

            let deletedCount = 0;
            for (const ev of allEvents) {
                if ((dateFromCmd && ev.date === dateFromCmd && search.length < 6) || (search && normalizeText(ev.title).includes(search))) {
                    await RomuloDB.deleteEvent(ev.id);
                    deletedCount++;
                }
            }
            if (isExecMode) await updateCalendarUI();
            speak(
                deletedCount > 0
                    ? `He eliminado ${deletedCount} cita${deletedCount > 1 ? 's' : ''} de tu agenda, ${activeSpeaker}.`
                    : `No encontré ninguna cita que coincida con "${search}", ${activeSpeaker}.`,
                () => { isProcessing = false; }
            );
            return;
        }

        // Tasks (To-Do)
        if (normText.includes('abre las tareas') || normText.includes('abrir tareas') || normText.includes('ver tareas')) {
            if (!isExecMode) toggleExecMode(true);
            openExecWindow(tasksWindow);
            await renderTasksUI();
            speak(`Gestor de tareas abierto, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('cierra las tareas') || normText.includes('cerrar tareas')) {
            tasksWindow.classList.add('hidden');
            speak(`Ventana de tareas cerrada, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (/^(?:añade|crea|pon|nueva|apunta)\s+(?:una\s+)?tarea\b/i.test(normText)) {
            let priority = 'media';
            if (normText.includes('prioridad alta') || normText.includes('urgente')) priority = 'alta';
            else if (normText.includes('prioridad baja')) priority = 'baja';

            const title = rawCmd
                .replace(/^(?:añade|crea|pon|nueva|apunta)\s+(?:una\s+)?tarea[:\s]*/i, '')
                .replace(/\b(?:con\s+)?prioridad\s+(?:alta|media|baja)\b/gi, '')
                .trim();
            if (!title) {
                speak(`Dime qué descripción pongo en la tarea, ${activeSpeaker}.`, () => { isProcessing = false; });
                return;
            }
            await RomuloDB.putItem('tasks', {
                id: Date.now().toString(),
                title,
                priority,
                completed: false,
                createdAt: Date.now()
            });
            await renderTasksUI();
            speak(`Tarea "${title}" añadida con prioridad ${priority}, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('que tareas tengo') || normText.includes('lee mis tareas') || normText.includes('tareas pendientes')) {
            const pending = (await RomuloDB.getAll('tasks')).filter((t) => !t.completed);
            if (pending.length === 0) {
                speak(`No tienes tareas pendientes, ${activeSpeaker}.`, () => { isProcessing = false; });
            } else {
                const summary = pending.map((t, i) => `${i + 1}: ${t.title}, prioridad ${t.priority}`).join('. ');
                speak(`Tienes ${pending.length} tareas pendientes, ${activeSpeaker}: ${summary}.`, () => { isProcessing = false; });
            }
            return;
        }
        if (/^(?:completa|marca como hecha|termina|finaliza)\s+(?:la\s+)?tarea\b/i.test(normText)) {
            const query = normText.replace(/^(?:completa|marca como hecha|termina|finaliza)\s+(?:la\s+)?tarea\s*/i, '').trim();
            const pending = (await RomuloDB.getAll('tasks')).filter((t) => !t.completed);
            const target = pending.find((t, idx) => String(idx + 1) === query || normalizeText(t.title).includes(query));
            if (target) {
                target.completed = true;
                await RomuloDB.putItem('tasks', target);
                await renderTasksUI();
                speak(`Tarea "${target.title}" marcada como completada, ${activeSpeaker}.`, () => { isProcessing = false; });
            } else {
                speak(`No encontré la tarea "${query}", ${activeSpeaker}.`, () => { isProcessing = false; });
            }
            return;
        }
        if (/^(?:elimina|borra)\s+(?:la\s+)?tarea\b/i.test(normText)) {
            const query = normText.replace(/^(?:elimina|borra)\s+(?:la\s+)?tarea\s*/i, '').trim();
            const all = await RomuloDB.getAll('tasks');
            const target = all.find((t, idx) => String(idx + 1) === query || normalizeText(t.title).includes(query));
            if (target) {
                await RomuloDB.deleteItem('tasks', target.id);
                await renderTasksUI();
                speak(`Tarea "${target.title}" eliminada, ${activeSpeaker}.`, () => { isProcessing = false; });
            } else {
                speak(`No encontré esa tarea, ${activeSpeaker}.`, () => { isProcessing = false; });
            }
            return;
        }
        if (normText.includes('limpia tareas completadas') || normText.includes('borra tareas completadas')) {
            const all = await RomuloDB.getAll('tasks');
            for (const t of all) if (t.completed) await RomuloDB.deleteItem('tasks', t.id);
            await renderTasksUI();
            speak(`Tareas completadas eliminadas, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }

        // Notes & Meeting Minutes
        if (normText.includes('abre el bloc') || normText.includes('abre las notas') || normText.includes('abrir notas')) {
            if (!isExecMode) toggleExecMode(true);
            openExecWindow(notesWindow);
            speak(`Bloc de notas abierto, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('cierra el bloc') || normText.includes('cierra las notas') || normText.includes('cerrar notas')) {
            notesWindow.classList.add('hidden');
            speak(`Bloc de notas cerrado, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (/^(?:anota esto|apunta esto|anota|apunta|añade acta|acta de reunion)\b/i.test(normText)) {
            const noteText = rawCmd.replace(/^(?:anota esto|apunta esto|anota|apunta|añade acta|acta de reunion)[:\s]*/i, '').trim();
            if (!noteText) {
                speak(`No detecté qué quieres anotar, ${activeSpeaker}.`, () => { isProcessing = false; });
                return;
            }
            const stamp = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
            notesTextarea.value += (notesTextarea.value ? '\n' : '') + `[${stamp}] - ${noteText}`;
            await saveNotesToDB();
            speak(`Anotado y guardado en RomuloDBv2, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('lee mis notas') || normText.includes('leer notas')) {
            const content = notesTextarea.value.trim();
            speak(content ? `Tus notas dicen: ${content}` : `No tienes ninguna nota guardada, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('borra las notas') || normText.includes('limpia las notas')) {
            notesTextarea.value = '';
            await saveNotesToDB();
            speak(`Notas vaciadas, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('exporta las notas') || normText.includes('descarga las notas')) {
            exportNotesAsFile();
            speak(`He descargado tus notas en un archivo de texto, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }

        // Reminders & Alarms
        if (normText.includes('abre los recordatorios') || normText.includes('abre avisos') || normText.includes('que recordatorios tengo')) {
            if (!isExecMode) toggleExecMode(true);
            openExecWindow(remindersWindow);
            await renderRemindersUI();
            const active = (await RomuloDB.getAll('reminders')).filter((r) => !r.triggered);
            if (active.length === 0) {
                speak(`No tienes recordatorios activos, ${activeSpeaker}.`, () => { isProcessing = false; });
            } else {
                const txt = active.map((r) => `${r.title} a las ${new Date(r.triggerAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`).join(', ');
                speak(`Tienes ${active.length} recordatorios: ${txt}.`, () => { isProcessing = false; });
            }
            return;
        }
        if (normText.startsWith('recuerdame ')) {
            const relMatch = normText.match(/recuerdame\s+en\s+(\d+)\s+(minuto|minutos|hora|horas)\s+(.+)/i);
            if (relMatch) {
                const amount = parseInt(relMatch[1], 10);
                const unit = relMatch[2].startsWith('hora') ? 3600000 : 60000;
                const msg = rawCmd.replace(/^recu[eé]rdame\s+en\s+\d+\s+(?:minuto|minutos|hora|horas)\s+/i, '').trim();
                const triggerAt = Date.now() + amount * unit;
                await RomuloDB.putItem('reminders', { id: Date.now().toString(), title: msg, triggerAt, triggered: false });
                await renderRemindersUI();
                speak(`Recordatorio programado en ${amount} ${relMatch[2]}: ${msg}, ${activeSpeaker}.`, () => { isProcessing = false; });
                return;
            }
            const atTime = parseSpanishTime(normText);
            if (atTime) {
                const [hh, mm] = atTime.split(':').map(Number);
                const target = new Date();
                target.setHours(hh, mm, 0, 0);
                if (target.getTime() <= Date.now()) target.setDate(target.getDate() + 1);
                const msg = rawCmd.replace(/^recu[eé]rdame\s+(?:a\s+las?|las)\s+[^\s]+(?:\s+y\s+(?:media|cuarto))?(?:\s+de\s+la\s+(?:ma[ñn]ana|tarde|noche))?\s+/i, '').trim() || 'Recordatorio programado';
                await RomuloDB.putItem('reminders', { id: Date.now().toString(), title: msg, triggerAt: target.getTime(), triggered: false });
                await renderRemindersUI();
                speak(`Te recordaré "${msg}" a las ${atTime}, ${activeSpeaker}.`, () => { isProcessing = false; });
                return;
            }
        }

        // Focus / Pomodoro
        if (normText.includes('inicia modo focus') || normText.includes('inicia focus') || normText.includes('pon focus') || normText.includes('abre el reloj focus')) {
            if (!isExecMode) toggleExecMode(true);
            openExecWindow(focusWindow);
            const minMatch = normText.match(/(\d+)\s*minuto/);
            const mins = minMatch ? Math.max(1, parseInt(minMatch[1], 10)) : 25;
            setFocusMinutes(mins, 'TRABAJO');
            startFocusTimer();
            speak(`Protocolo Focus iniciado de ${mins} minutos, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('pausa el focus') || normText.includes('pausar focus')) {
            pauseFocusTimer();
            speak(`Temporizador Focus en pausa, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('reanuda el focus') || normText.includes('continua el focus')) {
            startFocusTimer();
            speak(`Reanudando sesión Focus, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('para el focus') || normText.includes('deten el focus') || normText.includes('reinicia el focus')) {
            setFocusMinutes(25, 'TRABAJO');
            speak(`Protocolo Focus detenido, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('cuanto queda de focus') || normText.includes('tiempo de focus')) {
            const m = Math.floor(focusTimeLeft / 60);
            const s = focusTimeLeft % 60;
            speak(`Quedan ${m} minutos y ${s} segundos de Focus, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }

        // Contacts & Email Drafts
        if (normText.includes('abre contactos') || normText.includes('abrir contactos') || normText.includes('abre el directorio')) {
            if (!isExecMode) toggleExecMode(true);
            openExecWindow(contactsWindow);
            await renderContactsUI();
            speak(`Directorio de contactos abierto, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (normText.includes('cierra contactos')) {
            contactsWindow.classList.add('hidden');
            speak(`Contactos cerrados, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }
        if (/^(?:guarda|añade)\s+(?:el\s+)?contacto\b/i.test(normText)) {
            const emailMatch = rawCmd.match(/([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
            const phoneMatch = rawCmd.match(/(\+?\d[\d\s-]{6,})/);
            const nameOnly = rawCmd
                .replace(/^(?:guarda|añade)\s+(?:el\s+)?contacto\s+/i, '')
                .replace(/correo\s+.*$/i, '')
                .replace(/email\s+.*$/i, '')
                .replace(/tel[eé]fono\s+.*$/i, '')
                .trim();
            if (nameOnly) {
                await RomuloDB.putItem('contacts', {
                    id: Date.now().toString(),
                    name: nameOnly,
                    role: '',
                    email: emailMatch ? emailMatch[1] : '',
                    phone: phoneMatch ? phoneMatch[1].trim() : ''
                });
                await renderContactsUI();
                speak(`Contacto ${nameOnly} guardado en RomuloDBv2, ${activeSpeaker}.`, () => { isProcessing = false; });
            } else {
                speak(`Dime el nombre del contacto a guardar, ${activeSpeaker}.`, () => { isProcessing = false; });
            }
            return;
        }
        if (normText.includes('busca contacto') || normText.includes('busca el contacto')) {
            const q = normText.replace(/.*contacto\s+(?:de\s+)?/i, '').trim();
            const contacts = await RomuloDB.getAll('contacts');
            const found = contacts.find((c) => normalizeText(c.name).includes(q));
            if (found) {
                speak(`Contacto encontrado: ${found.name}${found.role ? ', ' + found.role : ''}${found.email ? ', correo ' + found.email : ''}${found.phone ? ', teléfono ' + found.phone : ''}.`, () => { isProcessing = false; });
            } else {
                speak(`No encontré ningún contacto llamado ${q}, ${activeSpeaker}.`, () => { isProcessing = false; });
            }
            return;
        }
        if (normText.includes('redacta un correo') || normText.includes('escribe un correo') || normText.includes('nuevo correo')) {
            const paraMatch = rawCmd.match(/para\s+([^\s,]+(?:\s+[^\s,]+)?)(?:\s+asunto|\s+mensaje|$)/i);
            const subjMatch = rawCmd.match(/asunto\s+([^]+?)(?:\s+mensaje|$)/i);
            const bodyMatch = rawCmd.match(/mensaje\s+(.+)$/i);

            let toVal = paraMatch ? paraMatch[1].trim() : '';
            if (toVal && !toVal.includes('@')) {
                const contacts = await RomuloDB.getAll('contacts');
                const matchedContact = contacts.find((c) => normalizeText(c.name).includes(normalizeText(toVal)));
                if (matchedContact && matchedContact.email) toVal = matchedContact.email;
            }
            openEmailDraft(
                toVal,
                subjMatch ? subjMatch[1].trim() : '',
                bodyMatch ? bodyMatch[1].trim() : ''
            );
            speak(`Borrador de correo preparado en pantalla, ${activeSpeaker}.`, () => { isProcessing = false; });
            return;
        }

        // Quick Timer
        if (normText.includes('temporizador') || normText.includes('cuenta atras')) {
            const m = normText.match(/(\d+)\s*(segundo|segundos|minuto|minutos)/i);
            if (m) {
                const val = parseInt(m[1], 10);
                const ms = m[2].startsWith('minuto') ? val * 60000 : val * 1000;
                if (quickTimerTimeout) clearTimeout(quickTimerTimeout);
                quickTimerTimeout = setTimeout(() => {
                    playAlertChime();
                    speak(`Atención ${getSafeUser()}, tu temporizador de ${val} ${m[2]} ha finalizado.`, () => { isProcessing = false; });
                }, ms);
                speak(`Temporizador de ${val} ${m[2]} iniciado, ${activeSpeaker}.`, () => { isProcessing = false; });
                return;
            }
        }

        // Office Calculator
        if (normText.startsWith('calcula ') || normText.startsWith('cuanto es ') || normText.startsWith('resuelve ')) {
            const calc = evaluateOfficeMath(normText);
            if (calc) {
                currentRawText = `${calc.label} = ${calc.value}`;
                showVisualPanel(`<div class="font-mono text-xs text-gray-400 mb-1">${calc.label}</div><div class="font-mono text-3xl text-[#ffff00] font-bold">= ${calc.value}</div>`);
                speak(`El resultado es ${calc.value}, ${activeSpeaker}.`, () => { isProcessing = false; });
                return;
            }
        }

        // Currency Converter (Free Frankfurter API)
        const currMatch = normText.match(/convierte\s+(\d+(?:[.,]\d+)?)\s+([a-z]+)\s+a\s+([a-z]+)/i);
        if (currMatch) {
            const currMap = {
                euro: 'EUR', euros: 'EUR', eur: 'EUR',
                dolar: 'USD', dolares: 'USD', usd: 'USD',
                libra: 'GBP', libras: 'GBP', gbp: 'GBP',
                peso: 'MXN', pesos: 'MXN', mxn: 'MXN',
                yen: 'JPY', yenes: 'JPY', jpy: 'JPY',
                franco: 'CHF', francos: 'CHF', chf: 'CHF'
            };
            const amount = parseFloat(currMatch[1].replace(',', '.'));
            const from = currMap[currMatch[2]] || currMatch[2].toUpperCase();
            const to = currMap[currMatch[3]] || currMatch[3].toUpperCase();
            try {
                const res = await fetch(`https://api.frankfurter.app/latest?amount=${amount}&from=${from}&to=${to}`);
                const data = await res.json();
                if (data.rates && data.rates[to]) {
                    const converted = data.rates[to].toFixed(2);
                    speak(`${amount} ${from} equivalen a ${converted} ${to}, ${activeSpeaker}.`, () => { isProcessing = false; });
                    return;
                }
            } catch (e) {}
            speak(`No pude consultar el tipo de cambio de ${from} a ${to} en este momento.`, () => { isProcessing = false; });
            return;
        }

        // World Timezones
        const worldTimeMatch = normText.match(/hora\s+(?:es\s+)?en\s+(.+)/i);
        if (worldTimeMatch && worldTimeMatch[1]) {
            const cityKey = worldTimeMatch[1].trim();
            const tz = cityTimezones[cityKey];
            if (tz) {
                const timeStr = new Date().toLocaleTimeString('es-ES', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
                speak(`En ${worldTimeMatch[1].trim()} son las ${timeStr}, ${activeSpeaker}.`, () => { isProcessing = false; });
                return;
            }
        }

        // 6. SPOTIFY VOICE COMMANDS
        if (normText.includes('reproduce musica al azar') || normText.includes('musica aleatoria') || normText.includes('pon musica al azar')) {
            const terms = ['lofi', 'ambient', 'chillout', 'jazz', 'classical', 'synthwave', 'electronic'];
            searchAndPlaySpotify(terms[Math.floor(Math.random() * terms.length)], true);
            return;
        } else if (normText.startsWith('reproduce ') || normText.startsWith('pon la cancion ')) {
            const q = rawCmd.replace(/^(?:reproduce la canci[oó]n|reproduce|pon la canci[oó]n)\s+/i, '').trim();
            searchAndPlaySpotify(q, false);
            return;
        } else if (normText.includes('para la musica') || normText.includes('deten la musica') || normText.includes('pausa la musica')) {
            if (spotifyPlayer) spotifyPlayer.pause().then(() => speak('Música en pausa.', () => { isProcessing = false; }));
            else speak('No hay música en reproducción.', () => { isProcessing = false; });
            return;
        } else if (normText.includes('reanuda la musica') || normText.includes('continua la musica')) {
            if (spotifyPlayer) spotifyPlayer.resume().then(() => speak('Reanudando música.', () => { isProcessing = false; }));
            else speak('No hay música en reproducción.', () => { isProcessing = false; });
            return;
        } else if (normText.includes('volumen al ')) {
            const match = normText.match(/volumen al (\d+)/);
            if (match && match[1]) {
                musicVolume = Math.max(0, Math.min(10, parseInt(match[1], 10)));
                if (spotifyPlayer) spotifyPlayer.setVolume(musicVolume / 10);
                speak(`Volumen ajustado al ${musicVolume}.`, () => { isProcessing = false; });
                return;
            }
        } else if (normText.includes('sube la musica') || normText.includes('subir el volumen')) {
            musicVolume = Math.min(10, musicVolume + 2);
            if (spotifyPlayer) spotifyPlayer.setVolume(musicVolume / 10);
            speak(`Volumen al ${musicVolume}.`, () => { isProcessing = false; });
            return;
        } else if (normText.includes('baja la musica') || normText.includes('bajar el volumen')) {
            musicVolume = Math.max(0, musicVolume - 2);
            if (spotifyPlayer) spotifyPlayer.setVolume(musicVolume / 10);
            speak(`Volumen al ${musicVolume}.`, () => { isProcessing = false; });
            return;
        }

        // 7. GENERAL RÓMULO VOICE COMMANDS
        if (normText.includes('hora') && !normText.includes('tiempo')) {
            const t = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
            speak(`Son las ${t}, ${activeSpeaker}.`, () => { isProcessing = false; });
        } else if ((normText.includes('fecha') || normText.includes('dia es')) && !normText.includes('tiempo')) {
            const d = new Date().toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
            speak(`Hoy es ${d}, ${activeSpeaker}.`, () => { isProcessing = false; });
        } else if (normText.includes('a quien sirves') || normText.includes('tu creador') || normText.includes('para quien trabajas')) {
            speak(`Soy Rómulo, un asistente virtual y ejecutivo independiente. Sirvo a ${getSafeUser()}.`, () => { isProcessing = false; });
        } else if (normText.includes('quien eres') || normText.includes('tu nombre')) {
            speak(`Soy Rómulo, tu asistente virtual y ejecutivo de oficina, ${activeSpeaker}.`, () => { isProcessing = false; });
        } else if (normText.includes('hola') || normText.includes('saludos') || normText.includes('buenos dias') || normText.includes('buenas tardes')) {
            speak(`Saludos, ${activeSpeaker}. ¿En qué puedo asistirte?`, () => { isProcessing = false; });
        } else if (normText.includes('estado')) {
            speak(`Todos los módulos de Rómulo operan al cien por cien, ${activeSpeaker}. Base de datos RomuloDBv2 conectada.`, () => { isProcessing = false; });
        } else if (normText.includes('chiste') || normText.includes('broma')) {
            speak(jokes[Math.floor(Math.random() * jokes.length)], () => { isProcessing = false; });
        } else if (normText.includes('pedo') || normText.includes('flatulencia')) {
            romuloSpeaking = true;
            if (recognition) { try { recognition.stop(); } catch (e) {} }
            orb.style.boxShadow = '0 0 80px rgba(229, 9, 20, 1)';
            generateFartSound(() => {
                speak(fartComments[Math.floor(Math.random() * fartComments.length)], () => { isProcessing = false; });
            });
        } else if (normText.includes('noticias') || normText.includes('titulares')) {
            let category = 'general';
            if (normText.includes('politica') || normText.includes('mundo')) category = 'politica';
            if (normText.includes('deporte') || normText.includes('futbol')) category = 'deportes';
            if (normText.includes('cultura') || normText.includes('arte') || normText.includes('cine')) category = 'cultura';
            if (normText.includes('rosa') || normText.includes('famoso')) category = 'rosa';
            const newsResp = await fetchNews(category);
            speak(newsResp, () => { isProcessing = false; });
        } else if (normText.includes('tiempo en') || normText.includes('clima en')) {
            const match = rawCmd.match(/(?:tiempo en|clima en)\s+(.+)/i);
            if (match && match[1]) {
                const city = match[1].trim();
                try {
                    const geoRes = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&language=es&count=1`);
                    const geoData = await geoRes.json();
                    if (geoData.results && geoData.results.length > 0) {
                        const loc = geoData.results[0];
                        const wRes = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current_weather=true&hourly=temperature_2m,weathercode&daily=temperature_2m_max,temperature_2m_min&timezone=auto`);
                        const wData = await wRes.json();
                        const current = wData.current_weather;
                        const wmoDesc = getWMOResponse(current.weathercode);
                        const alertStatus = checkAlertLevel(current.windspeed, current.weathercode);

                        weatherStateContext = {
                            state: 'ASK_INITIAL',
                            data: {
                                days: { max: wData.daily.temperature_2m_max[1], min: wData.daily.temperature_2m_min[1] },
                                hours: { temp: wData.hourly.temperature_2m[4], desc: getWMOResponse(wData.hourly.weathercode[4]) }
                            }
                        };
                        response = `En ${loc.name} hay ${current.temperature} grados, viento de ${current.windspeed} kilómetros por hora y ${wmoDesc}.`;
                        if (alertStatus) response += ` Precaución: ${alertStatus}`;
                        response += ' Di Rómulo próximas horas o próximos días si quieres más detalle.';
                    } else {
                        response = `No pude localizar la ciudad de ${city}, ${activeSpeaker}.`;
                    }
                } catch (e) {
                    response = 'Error al consultar el servicio meteorológico.';
                }
            } else {
                response = `Especifica la ciudad que deseas consultar, ${activeSpeaker}.`;
            }
            speak(response, () => { isProcessing = false; });
        } else if (normText.includes('que es') || normText.includes('quien es') || normText.includes('busca en wikipedia')) {
            const match = rawCmd.match(/(?:qu[eé] es|qui[eé]n es|busca en wikipedia)\s+(.+)/i);
            if (match && match[1]) {
                const q = match[1].replace(/^(?:un|una|el|la|los|las)\s+/i, '').trim();
                try {
                    const sRes = await fetch(`https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&utf8=&format=json&origin=*`);
                    const sData = await sRes.json();
                    if (sData.query && sData.query.search.length > 0) {
                        const title = sData.query.search[0].title;
                        const wRes = await fetch(`https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
                        if (wRes.ok) {
                            const wData = await wRes.json();
                            response = cleanTextForSpeech(wData.extract) || 'Artículo encontrado sin resumen.';
                            currentRawText = response;
                            showVisualPanel(`<div class="font-mono text-xs text-white/60 mb-2">WIKIPEDIA: ${title}</div><p class="text-sm text-gray-200">${response}</p>`);
                        } else {
                            response = 'Error leyendo el artículo de Wikipedia.';
                        }
                    } else {
                        response = `No encontré información sobre ${q}, ${activeSpeaker}.`;
                    }
                } catch (e) {
                    response = 'Error conectando con Wikipedia.';
                }
            } else {
                response = `Indica qué concepto quieres buscar, ${activeSpeaker}.`;
            }
            speak(response, () => { isProcessing = false; });
        } else if (normText.includes('comandos') || normText.includes('ayuda')) {
            showCommandsModal();
            speak(`Mostrando la lista de comandos en pantalla, ${activeSpeaker}.`, () => { isProcessing = false; });
        } else if (normText.includes('apagar') || normText.includes('desconectar') || normText.includes('apagate')) {
            speak(`Desconectando micrófono. Hasta pronto, ${getSafeUser()}.`, () => {
                shutdownRomulo();
            });
        } else {
            speak(`No reconocí esa orden, ${activeSpeaker}. Di Rómulo ayuda para ver los comandos disponibles.`, () => { isProcessing = false; });
        }
    }

    // ========================================================================
    // SPEAK & VISUALIZER
    // ========================================================================
    function speak(text, callback) {
        if (!window.speechSynthesis) {
            if (callback) callback();
            else isProcessing = false;
            return;
        }

        // En Modo Dual, el anfitrión sincroniza su voz de Rómulo con el invitado
        if (isDualMode && isInitiator && dualDataConn && dualDataConn.open) {
            sendDualData({ type: 'romulo_speak', text });
        }

        romuloSpeaking = true;
        if (recognition) { try { recognition.stop(); } catch (e) {} }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'es-ES';
        utterance.rate = 1.0;
        utterance.pitch = isDualMode ? 1.1 : isExecMode ? 0.96 : isAiMode ? 1.08 : 0.92;

        const bestVoice =
            voices.find((v) => v.lang.startsWith('es') && (v.name.includes('Google') || v.name.includes('Neural') || v.name.includes('Multilingual'))) ||
            voices.find((v) => v.lang.startsWith('es'));
        if (bestVoice) utterance.voice = bestVoice;

        const finish = () => {
            romuloSpeaking = false;
            if (isListening && recognition) {
                setTimeout(() => {
                    if (isListening && !romuloSpeaking) {
                        try { recognition.start(); } catch (e) {}
                    }
                }, 200);
            }
            if (callback) callback();
            else isProcessing = false;
        };

        utterance.onend = finish;
        utterance.onerror = finish;
        window.speechSynthesis.cancel();
        window.speechSynthesis.speak(utterance);
    }

    function drawVisualizer() {
        visualizerAnimId = requestAnimationFrame(drawVisualizer);
        let average = 0;

        if (romuloSpeaking) {
            average = 50 + Math.random() * 70;
        } else if (isListening) {
            if (analyser && dataArray) {
                analyser.getByteFrequencyData(dataArray);
                let sum = 0;
                for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
                average = sum / dataArray.length;
            } else {
                average = 10 + Math.random() * 15;
            }
        }

        ctxCanvas.clearRect(0, 0, canvas.width, canvas.height);

        let activeColor = '229, 9, 20';
        if (isDualMode) activeColor = '168, 85, 247';
        else if (isExecMode) activeColor = '255, 255, 0';
        else if (isAiMode) activeColor = '0, 245, 255';
        else if (document.body.classList.contains('music-mode')) activeColor = '0, 255, 136';

        if (isListening || romuloSpeaking) {
            const loopCount = dataArray ? Math.floor(dataArray.length / 3) : 32;
            const barWidth = (canvas.width / loopCount) * 1.5;
            let x = 0;
            for (let i = 0; i < loopCount; i++) {
                const barHeight = !dataArray || romuloSpeaking
                    ? Math.random() * 15 + 5
                    : (dataArray[i] / 255) * canvas.height;
                ctxCanvas.fillStyle = `rgba(${activeColor}, ${0.5 + barHeight / canvas.height})`;
                ctxCanvas.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
                x += barWidth + 1;
            }
        }

        ring1.style.transform = `scale(${1 + average / 150})`;
        ring2.style.transform = `scale(${1 + average / 200})`;
        ring3.style.transform = `scale(${1 + average / 250})`;
        orb.style.transform = `scale(${1 + average / 300})`;

        const glow = 40 + average;
        orb.style.boxShadow = `0 0 ${glow}px rgba(${activeColor}, ${0.8 + average / 200})`;
        ring1.style.opacity = 0.8 + average / 255;
        ring2.style.opacity = 0.6 + average / 255;
        ring3.style.opacity = 0.3 + average / 255;
    }

    // ========================================================================
    // INITIALIZE DB, USER NAME & NOTES
    // ========================================================================
    await RomuloDB.init();
    userName = await RomuloDB.getMemory('userName');
    updateUserBadgeUI();

    const savedNoteRecord = await RomuloDB.getItem('notes', 'scratchpad');
    if (savedNoteRecord && typeof savedNoteRecord.content === 'string') {
        notesTextarea.value = savedNoteRecord.content;
    }

    initCalendarSelects();
    await updateCalendarUI();
    await renderTasksUI();
    await renderRemindersUI();
    await renderContactsUI();

    // Check reminders & upcoming calendar appointments every 5 seconds
    setInterval(checkDueAlerts, 5000);

    if (guestToken) {
        initDualSession(false, guestToken);
    }
});
