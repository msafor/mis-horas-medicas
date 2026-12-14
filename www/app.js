/**
 * Mis Horas Médicas - Aplicación accesible para adultos con baja visión
 * Arquitectura vanilla HTML/CSS/JS lista para empaquetar con Capacitor (Android)
 */

(function () {
  'use strict';

  const STORAGE_KEY_APPOINTMENTS = 'horas_medicas_appointments_v1';
  const STORAGE_KEY_PENDING_DELETES = 'horas_medicas_pending_deletes_v1';
  const STORAGE_KEY_THEME = 'horas_medicas_theme_v1';
  const NOTIFICATION_CHANNEL_ID = 'horas-medicas';

  // URL base del backend Django:
  // - En emulador Android Studio, 10.0.2.2 apunta al localhost del computador.
  // - En teléfono físico por Wi-Fi o en producción, reemplaza por la IP/URL del servidor Django.
  const NATIVE_API_BASE_URL = 'http://10.0.2.2:8000/api';
  const BROWSER_API_BASE_URL = 'http://127.0.0.1:8000/api';
  const API_TIMEOUT_MS = 4000;

  // Estado global de la aplicación
  const state = {
    appointments: [],
    theme: 'dark',
    pendingDeleteId: null,
    lastFocusedBeforeModal: null,
    notificationsReady: false
  };

  // Referencias al DOM
  const dom = {
    body: document.body,
    btnToggleTheme: document.getElementById('btn-toggle-theme'),
    statusBanner: document.getElementById('status-banner'),
    statusBannerText: document.getElementById('status-banner-text'),
    btnCloseBanner: document.getElementById('btn-close-banner'),

    views: {
      home: document.getElementById('view-home'),
      form: document.getElementById('view-form'),
      list: document.getElementById('view-list')
    },

    homeHeading: document.getElementById('home-heading'),
    nextAppointmentContainer: document.getElementById('next-appointment-container'),
    btnSpeakNext: document.getElementById('btn-speak-next'),
    btnGoAdd: document.getElementById('btn-go-add'),
    btnGoList: document.getElementById('btn-go-list'),

    formHeading: document.getElementById('form-heading'),
    btnFormBack: document.getElementById('btn-form-back'),
    btnCancelForm: document.getElementById('btn-cancel-form'),
    formErrorBox: document.getElementById('form-error-box'),
    appointmentForm: document.getElementById('appointment-form'),
    fieldId: document.getElementById('field-id'),
    fieldPatient: document.getElementById('field-patient'),
    fieldSpecialty: document.getElementById('field-specialty'),
    fieldLocation: document.getElementById('field-location'),
    fieldDate: document.getElementById('field-date'),
    fieldTime: document.getElementById('field-time'),
    fieldNotes: document.getElementById('field-notes'),

    listHeading: document.getElementById('list-heading'),
    btnListBack: document.getElementById('btn-list-back'),
    btnListAdd: document.getElementById('btn-list-add'),
    upcomingList: document.getElementById('upcoming-list'),
    pastList: document.getElementById('past-list'),

    deleteModal: document.getElementById('delete-modal'),
    deleteModalDesc: document.getElementById('delete-modal-desc'),
    btnConfirmDelete: document.getElementById('btn-confirm-delete'),
    btnCancelDelete: document.getElementById('btn-cancel-delete')
  };

  /* ========================================================================
     UTILIDADES DE FECHA, HORA Y FORMATO
     ======================================================================== */

  /**
   * Convierte fecha 'YYYY-MM-DD' y hora 'HH:MM' en un objeto Date local seguro.
   */
  function parseAppointmentDateTime(dateStr, timeStr) {
    if (!dateStr || !timeStr) return null;
    const [year, month, day] = dateStr.split('-').map(Number);
    const [hours, minutes] = timeStr.split(':').map(Number);
    if (
      Number.isNaN(year) ||
      Number.isNaN(month) ||
      Number.isNaN(day) ||
      Number.isNaN(hours) ||
      Number.isNaN(minutes)
    ) {
      return null;
    }
    return new Date(year, month - 1, day, hours, minutes, 0, 0);
  }

  /**
   * Formatea la fecha en español natural, p. ej. "Jueves 17 de diciembre".
   */
  function formatNaturalDate(dateStr) {
    const dateObj = parseAppointmentDateTime(dateStr, '12:00');
    if (!dateObj) return dateStr;

    const currentYear = new Date().getFullYear();
    const options = {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    };

    let formatted = new Intl.DateTimeFormat('es-CL', options)
      .format(dateObj)
      .replace(/,/g, '')
      .trim();

    formatted = formatted.charAt(0).toUpperCase() + formatted.slice(1);

    if (dateObj.getFullYear() !== currentYear) {
      formatted += ' de ' + dateObj.getFullYear();
    }

    return formatted;
  }

  /**
   * Devuelve una etiqueta clara relativa al día ("Hoy", "Mañana", "En X días").
   */
  function getRelativeDayBadge(dateStr, timeStr) {
    const target = parseAppointmentDateTime(dateStr, timeStr);
    if (!target) return '';

    const now = new Date();
    if (target.getTime() < now.getTime()) {
      return 'Cita pasada';
    }

    const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const targetMidnight = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    const diffDays = Math.round((targetMidnight - todayMidnight) / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return 'Hoy';
    if (diffDays === 1) return 'Mañana';
    return 'En ' + diffDays + ' días';
  }

  /**
   * Formatea fecha y hora para mostrar en logs y avisos.
   */
  function formatDateTimeForNotice(dateObj) {
    return new Intl.DateTimeFormat('es-CL', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(dateObj);
  }

  /**
   * Genera un ID entero de 32 bits seguro para notificaciones de Android.
   * Garantiza que (baseId * 2 + 1) sea menor a 2,147,483,647.
   */
  function generateNotificationBaseId() {
    return Math.floor(Math.random() * 900000000) + 10000000;
  }

  function generateAppointmentId() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'apt_' + Date.now() + '_' + Math.floor(Math.random() * 100000);
  }

  /* ========================================================================
     PERSISTENCIA LOCAL (localStorage)
     ======================================================================== */

  function loadAppointments() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_APPOINTMENTS);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.error('Error al leer citas desde localStorage:', error);
      return [];
    }
  }

  function saveAppointments(appointments) {
    try {
      localStorage.setItem(STORAGE_KEY_APPOINTMENTS, JSON.stringify(appointments));
    } catch (error) {
      console.error('Error al guardar citas en localStorage:', error);
    }
  }

  function loadTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_THEME);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(STORAGE_KEY_THEME, theme);
    } catch (error) {
      console.error('Error al guardar tema:', error);
    }
  }

  function loadPendingDeletes() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PENDING_DELETES);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function savePendingDeletes(ids) {
    try {
      localStorage.setItem(STORAGE_KEY_PENDING_DELETES, JSON.stringify(ids));
    } catch (error) {
      console.error('Error al guardar eliminaciones pendientes:', error);
    }
  }

  function queuePendingDelete(id) {
    const pending = loadPendingDeletes();
    if (!pending.includes(id)) {
      pending.push(id);
      savePendingDeletes(pending);
    }
  }

  /* ========================================================================
     SINCRONIZACIÓN CON BACKEND DJANGO (Offline-first)
     ======================================================================== */

  const ApiService = {
    resolveBaseUrl() {
      const isNativeCapacitor = Boolean(
        window.Capacitor &&
          typeof window.Capacitor.isNativePlatform === 'function' &&
          window.Capacitor.isNativePlatform()
      );
      if (isNativeCapacitor) {
        return NATIVE_API_BASE_URL;
      }
      if (
        window.location &&
        (window.location.protocol === 'http:' || window.location.protocol === 'https:')
      ) {
        return '/api';
      }
      return BROWSER_API_BASE_URL;
    },

    async request(path, options) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

      try {
        const response = await fetch(this.resolveBaseUrl() + path, {
          ...options,
          headers: {
            'Content-Type': 'application/json',
            ...(options && options.headers ? options.headers : {})
          },
          signal: controller.signal
        });

        let payload = null;
        try {
          payload = await response.json();
        } catch {
          payload = null;
        }

        if (!response.ok) {
          const err = new Error('Error HTTP ' + response.status);
          err.status = response.status;
          err.payload = payload;
          throw err;
        }

        return payload;
      } finally {
        clearTimeout(timer);
      }
    },

    async upsertAppointment(apt, isEdit) {
      const body = JSON.stringify({
        id: apt.id,
        notificationBaseId: apt.notificationBaseId,
        patient: apt.patient,
        specialty: apt.specialty,
        location: apt.location,
        date: apt.date,
        time: apt.time,
        notes: apt.notes || ''
      });

      if (isEdit) {
        try {
          return await this.request('/appointments/' + encodeURIComponent(apt.id) + '/', {
            method: 'PUT',
            body
          });
        } catch (error) {
          if (error.status !== 404) {
            throw error;
          }
        }
      }

      return this.request('/appointments/', {
        method: 'POST',
        body
      });
    },

    async deleteAppointment(id) {
      try {
        return await this.request('/appointments/' + encodeURIComponent(id) + '/', {
          method: 'DELETE'
        });
      } catch (error) {
        if (error.status === 404) {
          return { deleted: true, id };
        }
        throw error;
      }
    },

    async syncAll() {
      try {
        // 1. Enviar eliminaciones realizadas sin conexión
        const pendingDeletes = loadPendingDeletes();
        const remainingDeletes = [];
        for (const id of pendingDeletes) {
          try {
            await this.deleteAppointment(id);
          } catch {
            remainingDeletes.push(id);
          }
        }
        savePendingDeletes(remainingDeletes);

        // 2. Enviar citas creadas o editadas sin conexión
        for (const apt of state.appointments) {
          if (apt.syncStatus === 'pending') {
            try {
              await this.upsertAppointment(apt, true);
              apt.syncStatus = 'synced';
            } catch {
              // Se mantiene pendiente para el próximo intento
            }
          }
        }
        saveAppointments(state.appointments);

        // 3. Descargar lista autoritativa desde Django
        const data = await this.request('/appointments/', { method: 'GET' });
        if (!data || !Array.isArray(data.appointments)) {
          return false;
        }

        const stillPending = state.appointments.filter(
          (item) => item.syncStatus === 'pending'
        );
        const serverMap = new Map();
        data.appointments.forEach((item) => {
          serverMap.set(item.id, { ...item, syncStatus: 'synced' });
        });
        stillPending.forEach((item) => {
          serverMap.set(item.id, item);
        });

        state.appointments = Array.from(serverMap.values());
        saveAppointments(state.appointments);

        // Reprogramar recordatorios futuros (útil si se crearon citas desde Django Admin)
        for (const apt of state.appointments) {
          await NotificationService.scheduleForAppointment(apt);
        }

        return true;
      } catch (error) {
        console.info('[Sync Django] Modo sin conexión (usando localStorage):', error.message);
        return false;
      }
    }
  };

  /* ========================================================================
     SERVICIO DE VOZ (Capacitor TTS + fallback Web Speech API)
     ======================================================================== */

  const SpeechService = {
    getAndroidBridge() {
      return window.HorasAndroid && typeof window.HorasAndroid.speak === 'function'
        ? window.HorasAndroid
        : null;
    },

    getNativePlugin() {
      return window.Capacitor &&
        window.Capacitor.Plugins &&
        window.Capacitor.Plugins.TextToSpeech
        ? window.Capacitor.Plugins.TextToSpeech
        : null;
    },

    async stop() {
      const androidBridge = this.getAndroidBridge();
      if (androidBridge && typeof androidBridge.stopSpeech === 'function') {
        try {
          androidBridge.stopSpeech();
        } catch {
          // Ignorar error del puente nativo
        }
        return;
      }

      const nativeTts = this.getNativePlugin();
      if (nativeTts) {
        try {
          await nativeTts.stop();
        } catch {
          // Ignorar si no había lectura activa
        }
        return;
      }

      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    },

    pickSpanishVoice() {
      if (!('speechSynthesis' in window)) return null;
      const voices = window.speechSynthesis.getVoices();
      if (!voices || voices.length === 0) return null;

      return (
        voices.find((v) => v.lang && v.lang.toLowerCase() === 'es-cl') ||
        voices.find((v) => v.lang && v.lang.toLowerCase() === 'es-es') ||
        voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('es')) ||
        null
      );
    },

    async speak(text) {
      if (!text) return;
      await this.stop();

      const androidBridge = this.getAndroidBridge();
      if (androidBridge) {
        try {
          androidBridge.speak(text);
          return;
        } catch (bridgeError) {
          console.error('Error en HorasAndroid.speak:', bridgeError);
        }
      }

      const nativeTts = this.getNativePlugin();
      if (nativeTts) {
        try {
          await nativeTts.speak({
            text: text,
            lang: 'es-CL',
            rate: 0.9,
            pitch: 1.0,
            volume: 1.0,
            category: 'ambient'
          });
          return;
        } catch (primaryError) {
          console.warn('Reintentando TTS nativo con es-ES:', primaryError);
          try {
            await nativeTts.speak({
              text: text,
              lang: 'es-ES',
              rate: 0.9,
              pitch: 1.0,
              volume: 1.0,
              category: 'ambient'
            });
            return;
          } catch (fallbackError) {
            console.error('Error en TextToSpeech nativo:', fallbackError);
          }
        }
      }

      if ('speechSynthesis' in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        const spanishVoice = this.pickSpanishVoice();
        utterance.lang = spanishVoice ? spanishVoice.lang : 'es-CL';
        if (spanishVoice) {
          utterance.voice = spanishVoice;
        }
        utterance.rate = 0.9;
        utterance.pitch = 1.0;
        utterance.volume = 1.0;
        window.speechSynthesis.speak(utterance);
      } else {
        console.info('[TTS Fallback]:', text);
      }
    }
  };

  function buildAppointmentSpeechText(apt, prefixLabel) {
    const naturalDate = formatNaturalDate(apt.date);
    const parts = [
      prefixLabel || 'Hora médica.',
      'Fecha: ' + naturalDate + '.',
      'Hora: ' + apt.time + ' horas.',
      'Paciente: ' + apt.patient + '.',
      'Especialidad: ' + apt.specialty + '.',
      'Lugar: ' + apt.location + '.'
    ];

    if (apt.notes && apt.notes.trim()) {
      parts.push('Indicaciones importantes: ' + apt.notes.trim() + '.');
    }

    return parts.join(' ');
  }

  /* ========================================================================
     SERVICIO DE NOTIFICACIONES LOCALES (Capacitor + fallback navegador)
     ======================================================================== */

  const NotificationService = {
    getAndroidBridge() {
      return window.HorasAndroid &&
        typeof window.HorasAndroid.scheduleNotification === 'function'
        ? window.HorasAndroid
        : null;
    },

    getNativePlugin() {
      return window.Capacitor &&
        window.Capacitor.Plugins &&
        window.Capacitor.Plugins.LocalNotifications
        ? window.Capacitor.Plugins.LocalNotifications
        : null;
    },

    async ensureReady() {
      if (state.notificationsReady) return true;
      if (this.getAndroidBridge()) {
        state.notificationsReady = true;
        return true;
      }

      const plugin = this.getNativePlugin();
      if (!plugin) return false;

      try {
        if (typeof plugin.createChannel === 'function') {
          await plugin.createChannel({
            id: NOTIFICATION_CHANNEL_ID,
            name: 'Recordatorios de Horas Médicas',
            description: 'Avisos automáticos 24 horas y 2 horas antes de cada cita',
            importance: 5,
            visibility: 1,
            vibration: true
          });
        }

        const perm = await plugin.checkPermissions();
        if (perm.display !== 'granted') {
          const requested = await plugin.requestPermissions();
          if (requested.display !== 'granted') {
            console.warn('Permiso de notificaciones denegado por el usuario.');
            return false;
          }
        }

        state.notificationsReady = true;
        return true;
      } catch (error) {
        console.error('Error inicializando notificaciones locales:', error);
        return false;
      }
    },

    getNotificationIds(appointment) {
      const baseId = Number(appointment.notificationBaseId) || 100000;
      return {
        id24h: baseId * 2,
        id2h: baseId * 2 + 1
      };
    },

    async cancelForAppointment(appointment) {
      const { id24h, id2h } = this.getNotificationIds(appointment);
      const androidBridge = this.getAndroidBridge();

      if (androidBridge && typeof androidBridge.cancelNotification === 'function') {
        try {
          androidBridge.cancelNotification(id24h);
          androidBridge.cancelNotification(id2h);
        } catch (error) {
          console.warn('No se pudieron cancelar notificaciones nativas:', error);
        }
        return;
      }

      const plugin = this.getNativePlugin();

      if (plugin) {
        try {
          await plugin.cancel({
            notifications: [{ id: id24h }, { id: id2h }]
          });
        } catch (error) {
          console.warn('No se pudieron cancelar notificaciones previas:', error);
        }
      } else {
        console.info(
          '[Notificaciones navegador] Cancelados recordatorios IDs:',
          id24h,
          id2h
        );
      }
    },

    async scheduleForAppointment(appointment) {
      const apptDate = parseAppointmentDateTime(appointment.date, appointment.time);
      if (!apptDate) return { scheduledCount: 0, mode: 'none' };

      const nowMs = Date.now();
      const { id24h, id2h } = this.getNotificationIds(appointment);
      const notesSuffix =
        appointment.notes && appointment.notes.trim()
          ? ' Indicaciones: ' + appointment.notes.trim() + '.'
          : '';

      const trigger24h = new Date(apptDate.getTime() - 24 * 60 * 60 * 1000);
      const trigger2h = new Date(apptDate.getTime() - 2 * 60 * 60 * 1000);

      const pendingNotifications = [];

      if (trigger24h.getTime() > nowMs) {
        pendingNotifications.push({
          id: id24h,
          title: 'Recordatorio: Hora médica mañana',
          body:
            appointment.specialty +
            ' (' +
            appointment.patient +
            ') a las ' +
            appointment.time +
            ' hrs en ' +
            appointment.location +
            '.' +
            notesSuffix,
          schedule: {
            at: trigger24h,
            allowWhileIdle: true
          },
          channelId: NOTIFICATION_CHANNEL_ID
        });
      }

      if (trigger2h.getTime() > nowMs) {
        pendingNotifications.push({
          id: id2h,
          title: 'Recordatorio: Hora médica en 2 horas',
          body:
            appointment.specialty +
            ' (' +
            appointment.patient +
            ') hoy a las ' +
            appointment.time +
            ' hrs en ' +
            appointment.location +
            '.' +
            notesSuffix,
          schedule: {
            at: trigger2h,
            allowWhileIdle: true
          },
          channelId: NOTIFICATION_CHANNEL_ID
        });
      }

      const androidBridge = this.getAndroidBridge();
      if (androidBridge) {
        let scheduledCount = 0;
        for (const item of pendingNotifications) {
          try {
            const ok = androidBridge.scheduleNotification(
              item.id,
              item.schedule.at.getTime(),
              item.title,
              item.body
            );
            if (ok !== false) {
              scheduledCount += 1;
            }
          } catch (error) {
            console.error('Error programando notificación Android:', error);
          }
        }
        return { scheduledCount, mode: 'native' };
      }

      const plugin = this.getNativePlugin();
      if (plugin) {
        await this.ensureReady();
        if (pendingNotifications.length > 0) {
          try {
            await plugin.schedule({ notifications: pendingNotifications });
          } catch (error) {
            console.error('Error programando notificaciones nativas:', error);
            return { scheduledCount: 0, mode: 'native-error' };
          }
        }
        return { scheduledCount: pendingNotifications.length, mode: 'native' };
      }

      // Fallback para navegador local
      if (pendingNotifications.length > 0) {
        console.info(
          '[Notificaciones navegador] Recordatorios programados (simulación local):',
          pendingNotifications.map((item) => ({
            id: item.id,
            title: item.title,
            body: item.body,
            programadoPara: formatDateTimeForNotice(item.schedule.at)
          }))
        );
      } else {
        console.info(
          '[Notificaciones navegador] Cita pasada o muy próxima; no hay avisos futuros por programar.'
        );
      }

      return { scheduledCount: pendingNotifications.length, mode: 'browser' };
    }
  };

  /* ========================================================================
     ORDENAMIENTO Y CONSULTA DE CITAS
     ======================================================================== */

  function getSortedAppointments() {
    const nowMs = Date.now();
    const upcoming = [];
    const past = [];

    for (const apt of state.appointments) {
      const dt = parseAppointmentDateTime(apt.date, apt.time);
      if (!dt) continue;
      if (dt.getTime() >= nowMs) {
        upcoming.push({ apt, timestamp: dt.getTime() });
      } else {
        past.push({ apt, timestamp: dt.getTime() });
      }
    }

    // Próximas: de la más cercana a la más lejana
    upcoming.sort((a, b) => a.timestamp - b.timestamp);
    // Pasadas: de la más reciente a la más antigua
    past.sort((a, b) => b.timestamp - a.timestamp);

    return {
      upcoming: upcoming.map((item) => item.apt),
      past: past.map((item) => item.apt)
    };
  }

  function getNextAppointment() {
    const { upcoming } = getSortedAppointments();
    return upcoming.length > 0 ? upcoming[0] : null;
  }

  /* ========================================================================
     TEMA VISUAL (MODO OSCURO / MODO CLARO ALTO CONTRASTE)
     ======================================================================== */

  function applyTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    if (state.theme === 'light') {
      dom.body.classList.remove('theme-dark');
      dom.body.classList.add('theme-light');
      dom.btnToggleTheme.textContent = '🌙 Cambiar a Modo Oscuro Alto Contraste';
      dom.btnToggleTheme.setAttribute('aria-pressed', 'true');
    } else {
      dom.body.classList.remove('theme-light');
      dom.body.classList.add('theme-dark');
      dom.btnToggleTheme.textContent = '☀️ Cambiar a Modo Claro Alto Contraste';
      dom.btnToggleTheme.setAttribute('aria-pressed', 'false');
    }
    saveTheme(state.theme);
  }

  /* ========================================================================
     BANNER DE AVISOS Y NAVEGACIÓN DE PANTALLAS
     ======================================================================== */

  function showStatusBanner(message) {
    dom.statusBannerText.textContent = message;
    dom.statusBanner.classList.remove('hidden');
  }

  function hideStatusBanner() {
    dom.statusBanner.classList.add('hidden');
    dom.statusBannerText.textContent = '';
  }

  function showView(viewName) {
    Object.keys(dom.views).forEach((key) => {
      const el = dom.views[key];
      if (key === viewName) {
        el.classList.remove('hidden');
        el.classList.add('active');
      } else {
        el.classList.add('hidden');
        el.classList.remove('active');
      }
    });

    window.scrollTo(0, 0);

    const headingMap = {
      home: dom.homeHeading,
      form: dom.formHeading,
      list: dom.listHeading
    };

    const heading = headingMap[viewName];
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  }

  /* ========================================================================
     RENDERIZADO DE TARJETAS Y VISTAS
     ======================================================================== */

  function createDetailRow(labelText, valueText) {
    const row = document.createElement('p');
    row.className = 'card-detail-row';

    const label = document.createElement('span');
    label.className = 'detail-label';
    label.textContent = labelText;

    const value = document.createElement('span');
    value.className = 'detail-value';
    value.textContent = valueText;

    row.appendChild(label);
    row.appendChild(value);
    return row;
  }

  function buildAppointmentCard(apt, options) {
    const { isHero = false, isPast = false, showActions = false } = options || {};

    const card = document.createElement('article');
    card.className = 'appointment-card';
    if (isHero) card.classList.add('appointment-card--hero');
    if (isPast) card.classList.add('appointment-card--past');

    const badgeText = getRelativeDayBadge(apt.date, apt.time);
    if (badgeText) {
      const badge = document.createElement('span');
      badge.className = 'card-badge';
      badge.textContent = badgeText;
      card.appendChild(badge);
    }

    const dateEl = document.createElement('p');
    dateEl.className = 'card-date';
    dateEl.textContent = formatNaturalDate(apt.date);
    card.appendChild(dateEl);

    const timeEl = document.createElement('p');
    timeEl.className = 'card-time';
    timeEl.textContent = apt.time + ' hrs';
    card.appendChild(timeEl);

    const detailList = document.createElement('div');
    detailList.className = 'card-detail-list';
    detailList.appendChild(createDetailRow('Especialidad:', apt.specialty));
    detailList.appendChild(createDetailRow('Médico / Centro de salud:', apt.location));
    detailList.appendChild(createDetailRow('Paciente:', apt.patient));
    card.appendChild(detailList);

    if (apt.notes && apt.notes.trim()) {
      const notesBox = document.createElement('div');
      notesBox.className = 'card-notes';

      const notesTitle = document.createElement('p');
      notesTitle.className = 'card-notes-title';
      notesTitle.textContent = 'Indicaciones previas:';

      const notesText = document.createElement('p');
      notesText.className = 'card-notes-text';
      notesText.textContent = apt.notes.trim();

      notesBox.appendChild(notesTitle);
      notesBox.appendChild(notesText);
      card.appendChild(notesBox);
    }

    if (showActions) {
      const actions = document.createElement('div');
      actions.className = 'action-stack';

      const btnSpeak = document.createElement('button');
      btnSpeak.type = 'button';
      btnSpeak.className = 'btn btn-primary';
      btnSpeak.textContent = '🔊 Escuchar';
      btnSpeak.addEventListener('click', () => {
        SpeechService.speak(buildAppointmentSpeechText(apt, 'Detalle de hora médica.'));
      });

      const btnEdit = document.createElement('button');
      btnEdit.type = 'button';
      btnEdit.className = 'btn btn-accent-cyan';
      btnEdit.textContent = '✏️ Editar';
      btnEdit.addEventListener('click', () => {
        openFormForEdit(apt.id);
      });

      const btnDelete = document.createElement('button');
      btnDelete.type = 'button';
      btnDelete.className = 'btn btn-danger';
      btnDelete.textContent = '🗑️ Eliminar';
      btnDelete.addEventListener('click', () => {
        openDeleteModal(apt);
      });

      actions.appendChild(btnSpeak);
      actions.appendChild(btnEdit);
      actions.appendChild(btnDelete);
      card.appendChild(actions);
    }

    return card;
  }

  function renderHomeView() {
    dom.nextAppointmentContainer.innerHTML = '';
    const nextApt = getNextAppointment();

    if (!nextApt) {
      const emptyCard = document.createElement('div');
      emptyCard.className = 'empty-card';

      const title = document.createElement('p');
      title.className = 'empty-card-title';
      title.textContent = 'No hay próximas horas médicas';

      const text = document.createElement('p');
      text.className = 'empty-card-text';
      text.textContent =
        'Presiona el botón "➕ AGREGAR HORA" para guardar una cita y recibir recordatorios automáticos.';

      emptyCard.appendChild(title);
      emptyCard.appendChild(text);
      dom.nextAppointmentContainer.appendChild(emptyCard);
      return;
    }

    const card = buildAppointmentCard(nextApt, { isHero: true, showActions: false });
    dom.nextAppointmentContainer.appendChild(card);
  }

  function renderListView() {
    const { upcoming, past } = getSortedAppointments();

    dom.upcomingList.innerHTML = '';
    if (upcoming.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-card';
      const p = document.createElement('p');
      p.className = 'empty-card-text';
      p.textContent = 'No tienes próximas horas médicas registradas.';
      empty.appendChild(p);
      dom.upcomingList.appendChild(empty);
    } else {
      upcoming.forEach((apt) => {
        dom.upcomingList.appendChild(
          buildAppointmentCard(apt, { isHero: false, isPast: false, showActions: true })
        );
      });
    }

    dom.pastList.innerHTML = '';
    if (past.length === 0) {
      const emptyPast = document.createElement('div');
      emptyPast.className = 'empty-card';
      const p = document.createElement('p');
      p.className = 'empty-card-text';
      p.textContent = 'No hay citas pasadas en el historial.';
      emptyPast.appendChild(p);
      dom.pastList.appendChild(emptyPast);
    } else {
      past.forEach((apt) => {
        dom.pastList.appendChild(
          buildAppointmentCard(apt, { isHero: false, isPast: true, showActions: true })
        );
      });
    }
  }

  /* ========================================================================
     FORMULARIO AGREGAR / EDITAR
     ======================================================================== */

  function clearFormErrors() {
    dom.formErrorBox.classList.add('hidden');
    dom.formErrorBox.textContent = '';
    [
      dom.fieldPatient,
      dom.fieldSpecialty,
      dom.fieldLocation,
      dom.fieldDate,
      dom.fieldTime
    ].forEach((input) => input.classList.remove('input-invalid'));
  }

  function openFormForCreate() {
    clearFormErrors();
    dom.appointmentForm.reset();
    dom.fieldId.value = '';
    dom.formHeading.textContent = 'Agregar Hora Médica';
    showView('form');
  }

  function openFormForEdit(appointmentId) {
    const apt = state.appointments.find((item) => item.id === appointmentId);
    if (!apt) return;

    clearFormErrors();
    dom.fieldId.value = apt.id;
    dom.fieldPatient.value = apt.patient;
    dom.fieldSpecialty.value = apt.specialty;
    dom.fieldLocation.value = apt.location;
    dom.fieldDate.value = apt.date;
    dom.fieldTime.value = apt.time;
    dom.fieldNotes.value = apt.notes || '';
    dom.formHeading.textContent = 'Editar Hora Médica';
    showView('form');
  }

  async function handleFormSubmit(event) {
    event.preventDefault();
    clearFormErrors();

    const requiredFields = [
      { el: dom.fieldPatient, label: 'Paciente' },
      { el: dom.fieldSpecialty, label: 'Especialidad' },
      { el: dom.fieldLocation, label: 'Centro médico o dirección' },
      { el: dom.fieldDate, label: 'Fecha de la cita' },
      { el: dom.fieldTime, label: 'Hora de la cita' }
    ];

    const missing = [];
    for (const field of requiredFields) {
      if (!field.el.value.trim()) {
        field.el.classList.add('input-invalid');
        missing.push(field);
      }
    }

    if (missing.length > 0) {
      const names = missing.map((m) => m.label).join(', ');
      dom.formErrorBox.textContent =
        'Por favor completa los siguientes campos obligatorios: ' + names + '.';
      dom.formErrorBox.classList.remove('hidden');
      missing[0].el.focus();
      SpeechService.speak('Faltan datos obligatorios. Por favor completa: ' + names);
      return;
    }

    const editingId = dom.fieldId.value.trim();
    const isEdit = Boolean(editingId);
    const nowIso = new Date().toISOString();
    let savedAppointment;

    if (editingId) {
      const index = state.appointments.findIndex((item) => item.id === editingId);
      if (index !== -1) {
        const previous = state.appointments[index];
        await NotificationService.cancelForAppointment(previous);

        savedAppointment = {
          ...previous,
          patient: dom.fieldPatient.value.trim(),
          specialty: dom.fieldSpecialty.value.trim(),
          location: dom.fieldLocation.value.trim(),
          date: dom.fieldDate.value,
          time: dom.fieldTime.value,
          notes: dom.fieldNotes.value.trim(),
          syncStatus: 'pending',
          updatedAt: nowIso
        };
        state.appointments[index] = savedAppointment;
      }
    }

    if (!savedAppointment) {
      savedAppointment = {
        id: generateAppointmentId(),
        notificationBaseId: generateNotificationBaseId(),
        patient: dom.fieldPatient.value.trim(),
        specialty: dom.fieldSpecialty.value.trim(),
        location: dom.fieldLocation.value.trim(),
        date: dom.fieldDate.value,
        time: dom.fieldTime.value,
        notes: dom.fieldNotes.value.trim(),
        syncStatus: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso
      };
      state.appointments.push(savedAppointment);
    }

    saveAppointments(state.appointments);

    let syncMsg = ' Guardado localmente (sin conexión al servidor).';
    try {
      const apiRes = await ApiService.upsertAppointment(savedAppointment, isEdit);
      if (apiRes && apiRes.appointment) {
        const idx = state.appointments.findIndex((item) => item.id === savedAppointment.id);
        if (idx !== -1) {
          state.appointments[idx] = { ...apiRes.appointment, syncStatus: 'synced' };
          savedAppointment = state.appointments[idx];
          saveAppointments(state.appointments);
        }
        syncMsg = ' Sincronizado con el servidor.';
      }
    } catch (error) {
      console.info('[Sync Django] Cita guardada en localStorage pendiente de sincronizar:', error.message);
    }

    const notifResult = await NotificationService.scheduleForAppointment(savedAppointment);
    let notifMsg = '';
    if (notifResult.scheduledCount > 0) {
      notifMsg =
        notifResult.mode === 'native'
          ? ' Se programaron ' + notifResult.scheduledCount + ' recordatorio(s) en el teléfono.'
          : ' Recordatorios simulados en consola (modo navegador).';
    } else {
      notifMsg = ' La cita no tiene recordatorios futuros pendientes por programar.';
    }

    renderHomeView();
    renderListView();
    showView('home');
    showStatusBanner('✅ Hora médica guardada correctamente.' + syncMsg + notifMsg);

    await SpeechService.speak('Hora médica guardada');
  }

  /* ========================================================================
     CONFIRMACIÓN ACCESIBLE PARA ELIMINAR
     ======================================================================== */

  function openDeleteModal(apt) {
    state.pendingDeleteId = apt.id;
    state.lastFocusedBeforeModal = document.activeElement;
    dom.deleteModalDesc.textContent =
      apt.specialty +
      ' para ' +
      apt.patient +
      ' el ' +
      formatNaturalDate(apt.date) +
      ' a las ' +
      apt.time +
      ' hrs.';
    dom.deleteModal.classList.remove('hidden');
    dom.btnCancelDelete.focus();
  }

  function closeDeleteModal() {
    state.pendingDeleteId = null;
    dom.deleteModal.classList.add('hidden');
    if (
      state.lastFocusedBeforeModal &&
      typeof state.lastFocusedBeforeModal.focus === 'function'
    ) {
      state.lastFocusedBeforeModal.focus();
    }
    state.lastFocusedBeforeModal = null;
  }

  async function confirmDeleteAppointment() {
    if (!state.pendingDeleteId) {
      closeDeleteModal();
      return;
    }

    const deletedId = state.pendingDeleteId;
    const index = state.appointments.findIndex((item) => item.id === deletedId);
    if (index !== -1) {
      const removed = state.appointments[index];
      await NotificationService.cancelForAppointment(removed);
      state.appointments.splice(index, 1);
      saveAppointments(state.appointments);

      try {
        await ApiService.deleteAppointment(deletedId);
      } catch (error) {
        console.info('[Sync Django] Eliminación encolada para sincronizar luego:', error.message);
        queuePendingDelete(deletedId);
      }
    }

    closeDeleteModal();
    renderHomeView();
    renderListView();
    showStatusBanner('🗑️ La hora médica fue eliminada.');
    SpeechService.speak('Hora médica eliminada');
  }

  /* ========================================================================
     INICIALIZACIÓN Y EVENTOS
     ======================================================================== */

  function bindEvents() {
    dom.btnToggleTheme.addEventListener('click', () => {
      const nextTheme = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(nextTheme);
    });

    dom.btnCloseBanner.addEventListener('click', hideStatusBanner);

    dom.btnSpeakNext.addEventListener('click', () => {
      const nextApt = getNextAppointment();
      if (!nextApt) {
        SpeechService.speak(
          'No tienes próximas horas médicas guardadas. Presiona Agregar Hora para registrar una nueva cita.'
        );
        return;
      }
      SpeechService.speak(buildAppointmentSpeechText(nextApt, 'Tu próxima hora médica.'));
    });

    dom.btnGoAdd.addEventListener('click', () => {
      hideStatusBanner();
      openFormForCreate();
    });

    dom.btnGoList.addEventListener('click', () => {
      hideStatusBanner();
      renderListView();
      showView('list');
    });

    dom.btnFormBack.addEventListener('click', () => {
      renderHomeView();
      showView('home');
    });

    dom.btnCancelForm.addEventListener('click', () => {
      renderHomeView();
      showView('home');
    });

    dom.btnListBack.addEventListener('click', () => {
      renderHomeView();
      showView('home');
    });

    dom.btnListAdd.addEventListener('click', () => {
      openFormForCreate();
    });

    dom.appointmentForm.addEventListener('submit', handleFormSubmit);

    dom.btnConfirmDelete.addEventListener('click', confirmDeleteAppointment);
    dom.btnCancelDelete.addEventListener('click', closeDeleteModal);

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !dom.deleteModal.classList.contains('hidden')) {
        closeDeleteModal();
      }
    });

    // Pre-cargar voces del navegador cuando estén disponibles
    if ('speechSynthesis' in window && 'onvoiceschanged' in window.speechSynthesis) {
      window.speechSynthesis.onvoiceschanged = () => {
        SpeechService.pickSpanishVoice();
      };
    }
  }

  async function init() {
    state.appointments = loadAppointments();
    applyTheme(loadTheme());
    bindEvents();
    renderHomeView();
    renderListView();
    NotificationService.ensureReady();

    const synced = await ApiService.syncAll();
    if (synced) {
      renderHomeView();
      renderListView();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
