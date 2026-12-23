(function () {
  'use strict';

  const CONFIG = {
    USER_NAME: 'Héctor',
    CITY_NAME: 'Portugalete',
    LAT: 43.3208,
    LON: -3.0207,
    TIMEZONE: 'Europe/Madrid',
    WEATHER_REFRESH_MS: 15 * 60 * 1000,
    GOOGLE_REFRESH_MS: 5 * 60 * 1000,
    ALEXA_INIT_TIMEOUT_MS: 5000
  };

  const STORAGE_KEYS = {
    API_URL: 'echo_dashboard_api_url',
    API_TOKEN: 'echo_dashboard_api_token',
    NIGHT_OVERRIDE: 'echo_dashboard_night_override'
  };

  const state = {
    userName: CONFIG.USER_NAME,
    apiUrl: '',
    apiToken: '',
    alexaClient: null,
    isDemoMode: true,
    lastGoogleSync: null,
    calendar: { today: [], tomorrow: [] },
    tasks: { listId: null, listTitle: 'Tareas', items: [] },
    shopping: { found: true, listId: null, listTitle: 'Compra', items: [] },
    nightOverride: null
  };

  const dom = {
    dashboard: document.getElementById('dashboard'),
    greeting: document.getElementById('greeting'),
    connectionBadge: document.getElementById('connection-badge'),
    connectionLabel: document.getElementById('connection-label'),
    currentDate: document.getElementById('current-date'),
    clockHm: document.getElementById('clock-hm'),
    clockSs: document.getElementById('clock-ss'),
    weatherTemp: document.getElementById('weather-temp'),
    weatherDesc: document.getElementById('weather-desc'),
    weatherIcon: document.getElementById('weather-icon'),
    weatherMinMax: document.getElementById('weather-minmax'),
    weatherRain: document.getElementById('weather-rain'),
    weatherHourly: document.getElementById('weather-hourly'),
    syncText: document.getElementById('sync-text'),
    btnRefresh: document.getElementById('btn-refresh'),
    refreshIcon: document.getElementById('refresh-icon'),
    btnNight: document.getElementById('btn-night'),
    btnSettings: document.getElementById('btn-settings'),
    calendarBadge: document.getElementById('calendar-badge'),
    calendarNextSlot: document.getElementById('calendar-next-slot'),
    calendarList: document.getElementById('calendar-list'),
    tasksCounter: document.getElementById('tasks-counter'),
    tasksList: document.getElementById('tasks-list'),
    shoppingCounter: document.getElementById('shopping-counter'),
    shoppingGrid: document.getElementById('shopping-grid'),
    settingsModal: document.getElementById('settings-modal'),
    btnCloseSettings: document.getElementById('btn-close-settings'),
    btnClearSettings: document.getElementById('btn-clear-settings'),
    settingsForm: document.getElementById('settings-form'),
    inputApiUrl: document.getElementById('input-api-url'),
    inputApiToken: document.getElementById('input-api-token')
  };

  /* -------------------- Utilidades generales -------------------- */

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatTimeHHMM(date) {
    return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  }

  function setConnectionStatus(mode, label) {
    dom.connectionBadge.classList.remove('is-demo', 'is-live', 'is-error');
    dom.connectionBadge.classList.add(mode);
    dom.connectionLabel.textContent = label;
  }

  function updateNightMode() {
    const hour = new Date().getHours();
    const autoNight = hour >= 23 || hour < 7;
    const enabled = state.nightOverride !== null ? state.nightOverride : autoNight;
    dom.dashboard.classList.toggle('night-dim', enabled);
    dom.btnNight.setAttribute('aria-pressed', String(enabled));
  }

  function updateClock() {
    const now = new Date();
    dom.clockHm.textContent = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    dom.clockSs.textContent = pad2(now.getSeconds());

    const hour = now.getHours();
    if (hour >= 6 && hour < 13) {
      dom.greeting.textContent = `Buenos días, ${state.userName}`;
    } else if (hour >= 13 && hour < 21) {
      dom.greeting.textContent = `Buenas tardes, ${state.userName}`;
    } else {
      dom.greeting.textContent = `Buenas noches, ${state.userName}`;
    }

    const formatted = now.toLocaleDateString('es-ES', {
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    });
    dom.currentDate.textContent = formatted.charAt(0).toUpperCase() + formatted.slice(1);
    updateNightMode();
  }

  function updateSyncStatusText() {
    if (state.isDemoMode) {
      dom.syncText.textContent = 'Tiempo en vivo · Agenda y tareas en demo';
      return;
    }
    if (!state.lastGoogleSync) {
      dom.syncText.textContent = 'Conectando con Google…';
      return;
    }
    const diffMin = Math.max(0, Math.floor((Date.now() - state.lastGoogleSync.getTime()) / 60000));
    if (diffMin === 0) {
      dom.syncText.textContent = 'Actualizado ahora mismo';
    } else if (diffMin === 1) {
      dom.syncText.textContent = 'Actualizado hace 1 min';
    } else {
      dom.syncText.textContent = `Actualizado hace ${diffMin} min`;
    }
  }

  /* -------------------- Meteorología (Open-Meteo Portugalete) -------------------- */

  function getWeatherDescription(code) {
    if (code === 0) return 'Despejado';
    if (code === 1) return 'Mayormente despejado';
    if (code === 2) return 'Parcialmente nublado';
    if (code === 3) return 'Nublado';
    if (code === 45 || code === 48) return 'Niebla';
    if (code >= 51 && code <= 57) return 'Llovizna';
    if (code >= 61 && code <= 67) return 'Lluvia';
    if (code >= 71 && code <= 77) return 'Nieve';
    if (code >= 80 && code <= 82) return 'Chubascos';
    if (code >= 85 && code <= 86) return 'Chubascos de nieve';
    if (code >= 95) return 'Tormenta';
    return 'Variable';
  }

  function getWeatherSvg(code, isDay) {
    const sunColor = 'var(--accent)';
    const cloudColor = 'var(--text)';
    const mutedColor = 'var(--muted)';
    const rainColor = '#73B7E8';

    if (code === 0 || code === 1) {
      if (isDay) {
        return `<svg viewBox="0 0 48 48" fill="none"><circle cx="24" cy="24" r="9" fill="${sunColor}"/><path d="M24 6v5M24 37v5M6 24h5M37 24h5M11.3 11.3l3.5 3.5M33.2 33.2l3.5 3.5M36.7 11.3l-3.5 3.5M14.8 33.2l-3.5 3.5" stroke="${sunColor}" stroke-width="2.5" stroke-linecap="round"/></svg>`;
      }
      return `<svg viewBox="0 0 48 48" fill="none"><path d="M33.5 29.8A12.5 12.5 0 0 1 18.2 14.5a12.5 12.5 0 1 0 15.3 15.3Z" fill="${sunColor}" opacity="0.9"/></svg>`;
    }

    if (code === 2) {
      return `<svg viewBox="0 0 48 48" fill="none"><circle cx="19" cy="19" r="7" fill="${sunColor}" opacity="0.92"/><path d="M19 6v3M19 29v3M6 19h3M29 19h3M9.8 9.8l2.1 2.1M26.1 26.1l2.1 2.1M28.2 9.8l-2.1 2.1" stroke="${sunColor}" stroke-width="2" stroke-linecap="round"/><path d="M18 35h16.5a6.5 6.5 0 0 0 .8-12.95A8.5 8.5 0 0 0 19 21.5a6.75 6.75 0 0 0-1 13.5Z" fill="${cloudColor}" opacity="0.92"/></svg>`;
    }

    if (code === 3 || code === 45 || code === 48) {
      const fill = code === 3 ? cloudColor : mutedColor;
      return `<svg viewBox="0 0 48 48" fill="none"><path d="M14 34h21a7 7 0 0 0 1-13.92A9.5 9.5 0 0 0 17.5 18a7.5 7.5 0 0 0-3.5 16Z" fill="${fill}" opacity="0.9"/></svg>`;
    }

    if (code >= 95) {
      return `<svg viewBox="0 0 48 48" fill="none"><path d="M14 29h21a6.5 6.5 0 0 0 .8-12.95A8.5 8.5 0 0 0 18.5 14a7 7 0 0 0-4.5 15Z" fill="${cloudColor}" opacity="0.88"/><path d="M25 29l-4 7h5l-3 7" stroke="${sunColor}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }

    return `<svg viewBox="0 0 48 48" fill="none"><path d="M14 30h21a6.5 6.5 0 0 0 .8-12.95A8.5 8.5 0 0 0 18.5 15a7 7 0 0 0-4.5 15Z" fill="${cloudColor}" opacity="0.88"/><path d="M18 35l-1.5 4M24 35l-1.5 4M30 35l-1.5 4" stroke="${rainColor}" stroke-width="2.4" stroke-linecap="round"/></svg>`;
  }

  async function fetchWeather() {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${CONFIG.LAT}&longitude=${CONFIG.LON}` +
      `&current=temperature_2m,apparent_temperature,weather_code,is_day,precipitation` +
      `&hourly=temperature_2m,precipitation_probability,weather_code,is_day` +
      `&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&timezone=${encodeURIComponent(CONFIG.TIMEZONE)}&forecast_days=2`;

    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();

      const currentTemp = Math.round(data.current.temperature_2m);
      const weatherCode = Number(data.current.weather_code);
      const isDay = Boolean(data.current.is_day);
      const maxTemp = Math.round(data.daily.temperature_2m_max[0]);
      const minTemp = Math.round(data.daily.temperature_2m_min[0]);
      const rainProb = data.daily.precipitation_probability_max[0] ?? 0;

      dom.weatherTemp.textContent = `${currentTemp}°`;
      dom.weatherDesc.textContent = getWeatherDescription(weatherCode);
      dom.weatherIcon.innerHTML = getWeatherSvg(weatherCode, isDay);
      dom.weatherMinMax.innerHTML = `Máx <strong>${maxTemp}°</strong> · Mín <strong>${minTemp}°</strong>`;
      dom.weatherRain.textContent = `Lluvia ${rainProb}%`;

      renderHourlyForecast(data.hourly);
    } catch (err) {
      console.error('Error al cargar el tiempo:', err);
      dom.weatherDesc.textContent = 'Sin conexión meteorológica';
    }
  }

  function renderHourlyForecast(hourly) {
    if (!hourly || !Array.isArray(hourly.time)) return;
    const nowMs = Date.now();
    const picks = [];

    for (let i = 0; i < hourly.time.length; i += 1) {
      const slotDate = new Date(hourly.time[i]);
      if (slotDate.getTime() > nowMs + 30 * 60 * 1000) {
        if (picks.length === 0 || slotDate.getTime() - picks[picks.length - 1].ms >= 2.5 * 3600 * 1000) {
          picks.push({
            ms: slotDate.getTime(),
            label: `${pad2(slotDate.getHours())}h`,
            temp: Math.round(hourly.temperature_2m[i]),
            code: Number(hourly.weather_code[i]),
            isDay: Boolean(hourly.is_day[i])
          });
        }
      }
      if (picks.length === 4) break;
    }

    dom.weatherHourly.innerHTML = '';
    picks.forEach((slot) => {
      const pill = document.createElement('div');
      pill.className = 'hour-pill';
      pill.innerHTML = `
        <span class="hour-time">${slot.label}</span>
        ${getWeatherSvg(slot.code, slot.isDay)}
        <span class="hour-temp">${slot.temp}°</span>
      `;
      dom.weatherHourly.appendChild(pill);
    });
  }

  /* -------------------- Datos Demo (cuando no hay Apps Script configurado) -------------------- */

  function buildDemoData() {
    const now = new Date();
    const todayAt = (h, m) => {
      const d = new Date(now);
      d.setHours(h, m, 0, 0);
      return d.toISOString();
    };
    const tomorrowAt = (h, m) => {
      const d = new Date(now);
      d.setDate(d.getDate() + 1);
      d.setHours(h, m, 0, 0);
      return d.toISOString();
    };

    const nextHour = Math.min(22, now.getHours() + 1);
    return {
      calendar: {
        today: [
          {
            id: 'demo-1',
            title: 'Café y repaso de correo',
            startIso: todayAt(Math.max(8, now.getHours() - 2), 0),
            endIso: todayAt(Math.max(8, now.getHours() - 2), 45),
            isAllDay: false,
            location: 'Casa'
          },
          {
            id: 'demo-2',
            title: 'Planificación semanal',
            startIso: todayAt(nextHour, 0),
            endIso: todayAt(nextHour, 45),
            isAllDay: false,
            location: 'Google Meet'
          },
          {
            id: 'demo-3',
            title: 'Paseo por la ría',
            startIso: todayAt(Math.min(23, nextHour + 1), 15),
            endIso: todayAt(Math.min(23, nextHour + 2), 0),
            isAllDay: false,
            location: 'Portugalete'
          }
        ],
        tomorrow: [
          {
            id: 'demo-t1',
            title: 'Revisión de proyectos',
            startIso: tomorrowAt(9, 30),
            endIso: tomorrowAt(10, 30),
            isAllDay: false,
            location: 'Oficina'
          }
        ]
      },
      tasks: {
        listId: 'demo-tasks',
        listTitle: 'Tareas',
        items: [
          { id: 't1', listId: 'demo-tasks', title: 'Revisar factura de la luz', completed: false },
          { id: 't2', listId: 'demo-tasks', title: 'Enviar presupuesto pendiente', completed: false },
          { id: 't3', listId: 'demo-tasks', title: 'Pedir cita en el taller', completed: false },
          { id: 't4', listId: 'demo-tasks', title: 'Regar las plantas', completed: false }
        ]
      },
      shopping: {
        found: true,
        listId: 'demo-shopping',
        listTitle: 'Compra',
        items: [
          { id: 's1', listId: 'demo-shopping', title: 'Leche entera', completed: false },
          { id: 's2', listId: 'demo-shopping', title: 'Aguacates', completed: false },
          { id: 's3', listId: 'demo-shopping', title: 'Pan masa madre', completed: false },
          { id: 's4', listId: 'demo-shopping', title: 'Huevos camperos', completed: false },
          { id: 's5', listId: 'demo-shopping', title: 'Café en grano', completed: false },
          { id: 's6', listId: 'demo-shopping', title: 'Aceite de oliva', completed: false }
        ]
      }
    };
  }

  /* -------------------- Renderizado de Calendario, Tareas y Compra -------------------- */

  function formatCountdown(startDate, endDate) {
    const nowMs = Date.now();
    if (nowMs >= startDate.getTime() && nowMs <= endDate.getTime()) {
      return 'En curso';
    }
    const diffMin = Math.max(1, Math.round((startDate.getTime() - nowMs) / 60000));
    if (diffMin < 60) return `En ${diffMin} min`;
    const hours = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    return mins === 0 ? `En ${hours} h` : `En ${hours} h ${mins} min`;
  }

  function renderCalendar() {
    const events = state.calendar.today || [];
    const nowMs = Date.now();

    const parsed = events
      .map((ev) => ({
        ...ev,
        startDate: new Date(ev.startIso),
        endDate: new Date(ev.endIso)
      }))
      .sort((a, b) => a.startDate - b.startDate);

    const upcoming = parsed.filter((ev) => ev.endDate.getTime() > nowMs || ev.isAllDay);
    const past = parsed.filter((ev) => ev.endDate.getTime() <= nowMs && !ev.isAllDay);

    dom.calendarBadge.textContent = upcoming.length === 1 ? '1 restante' : `${upcoming.length} restantes`;
    dom.calendarNextSlot.innerHTML = '';
    dom.calendarList.innerHTML = '';

    if (upcoming.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = past.length > 0
        ? 'Has completado todos los eventos de hoy.'
        : 'No tienes eventos programados para hoy.';
      dom.calendarList.appendChild(empty);

      if (state.calendar.tomorrow && state.calendar.tomorrow.length > 0) {
        const firstTom = state.calendar.tomorrow[0];
        const tomStart = new Date(firstTom.startIso);
        const tomEnd = new Date(firstTom.endIso);
        const preview = document.createElement('div');
        preview.className = 'tomorrow-preview';
        const timeRange = firstTom.isAllDay
          ? 'Todo el día'
          : `${formatTimeHHMM(tomStart)} – ${formatTimeHHMM(tomEnd)}`;
        preview.innerHTML = `
          <div class="tomorrow-kicker">Mañana · Primer evento</div>
          <div class="event-title"></div>
          <div class="event-sub">${timeRange}${firstTom.location ? ' · ' + escapeHtml(firstTom.location) : ''}</div>
        `;
        preview.querySelector('.event-title').textContent = firstTom.title;
        dom.calendarList.appendChild(preview);
      }
      return;
    }

    const nextEv = upcoming[0];
    const nextRange = nextEv.isAllDay
      ? 'Todo el día'
      : `${formatTimeHHMM(nextEv.startDate)} – ${formatTimeHHMM(nextEv.endDate)}`;
    const countdownText = nextEv.isAllDay ? 'Hoy' : formatCountdown(nextEv.startDate, nextEv.endDate);

    const nextCard = document.createElement('div');
    nextCard.className = 'next-event-card';
    nextCard.innerHTML = `
      <div class="next-event-top">
        <span class="next-label">A continuación</span>
        <span class="next-countdown">${countdownText}</span>
      </div>
      <div class="next-title"></div>
      <div class="next-meta">
        <span>${nextRange}</span>
        <span></span>
      </div>
    `;
    nextCard.querySelector('.next-title').textContent = nextEv.title;
    nextCard.querySelector('.next-meta span:last-child').textContent = nextEv.location || '';
    dom.calendarNextSlot.appendChild(nextCard);

    if (past.length > 0) {
      const lastPast = past[past.length - 1];
      dom.calendarList.appendChild(createEventRow(lastPast, true));
    }

    upcoming.slice(1).forEach((ev) => {
      dom.calendarList.appendChild(createEventRow(ev, false));
    });
  }

  function createEventRow(ev, isPast) {
    const row = document.createElement('div');
    row.className = isPast ? 'event-row is-past' : 'event-row';
    const startLabel = ev.isAllDay ? 'Día' : formatTimeHHMM(ev.startDate);
    const rangeLabel = ev.isAllDay
      ? 'Todo el día'
      : `${formatTimeHHMM(ev.startDate)} – ${formatTimeHHMM(ev.endDate)}`;
    const subText = isPast
      ? 'Completado'
      : `${rangeLabel}${ev.location ? ' · ' + ev.location : ''}`;

    row.innerHTML = `
      <div class="event-time">${startLabel}</div>
      <div class="event-dot" aria-hidden="true"></div>
      <div class="event-info">
        <div class="event-title"></div>
        <div class="event-sub"></div>
      </div>
    `;
    row.querySelector('.event-title').textContent = ev.title;
    row.querySelector('.event-sub').textContent = subText;
    return row;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderTasks() {
    const items = state.tasks.items || [];
    const pending = items.filter((t) => !t.completed).length;
    dom.tasksCounter.textContent = pending === 1 ? '1 pendiente' : `${pending} pendientes`;
    dom.tasksList.innerHTML = '';

    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'Sin tareas pendientes.';
      dom.tasksList.appendChild(empty);
      return;
    }

    items.forEach((task) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = task.completed ? 'task-item is-done' : 'task-item';

      const check = document.createElement('span');
      check.className = 'task-check';
      check.setAttribute('aria-hidden', 'true');
      if (task.completed) {
        check.innerHTML =
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>';
      }

      const label = document.createElement('span');
      label.className = 'task-label';
      label.textContent = task.title;

      btn.appendChild(check);
      btn.appendChild(label);
      btn.addEventListener('click', () => handleToggleItem(task, 'task'));
      dom.tasksList.appendChild(btn);
    });
  }

  function renderShopping() {
    dom.shoppingGrid.innerHTML = '';

    if (!state.shopping.found) {
      dom.shoppingCounter.textContent = 'Sin lista';
      const notice = document.createElement('div');
      notice.className = 'empty-state shopping-notice';
      notice.textContent = 'Crea una lista llamada "Compra" en Google Tasks para verla aquí automáticamente.';
      dom.shoppingGrid.appendChild(notice);
      return;
    }

    const items = state.shopping.items || [];
    const pending = items.filter((s) => !s.completed).length;
    dom.shoppingCounter.textContent = pending === 1 ? '1 producto' : `${pending} productos`;

    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state shopping-notice';
      empty.textContent = 'Tu lista de la compra está vacía.';
      dom.shoppingGrid.appendChild(empty);
      return;
    }

    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = item.completed ? 'shopping-item is-done' : 'shopping-item';

      const dot = document.createElement('span');
      dot.className = 'shopping-dot';
      dot.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.className = 'shopping-label';
      label.textContent = item.title;

      btn.appendChild(dot);
      btn.appendChild(label);
      btn.addEventListener('click', () => handleToggleItem(item, 'shopping'));
      dom.shoppingGrid.appendChild(btn);
    });
  }

  async function handleToggleItem(item, kind) {
    const previousState = Boolean(item.completed);
    const nextState = !previousState;
    item.completed = nextState;

    if (kind === 'task') renderTasks();
    else renderShopping();

    if (state.isDemoMode || !state.apiUrl || !state.apiToken) {
      return;
    }

    try {
      const res = await fetch(state.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'toggleTask',
          token: state.apiToken,
          listId: item.listId,
          taskId: item.id,
          completed: nextState
        })
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || 'Error al actualizar Google Tasks');
      }
    } catch (err) {
      console.error('No se pudo actualizar la tarea:', err);
      item.completed = previousState;
      if (kind === 'task') renderTasks();
      else renderShopping();
      setConnectionStatus('is-error', 'Error al guardar');
    }
  }

  /* -------------------- Carga de datos desde Google Apps Script -------------------- */

  async function fetchGoogleDashboard() {
    if (!state.apiUrl || !state.apiToken) {
      state.isDemoMode = true;
      const demo = buildDemoData();
      state.calendar = demo.calendar;
      state.tasks = demo.tasks;
      state.shopping = demo.shopping;
      setConnectionStatus('is-demo', 'Modo demo');
      renderAllData();
      return;
    }

    try {
      const separator = state.apiUrl.includes('?') ? '&' : '?';
      const url = `${state.apiUrl}${separator}action=getDashboard&token=${encodeURIComponent(state.apiToken)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();

      if (!data.ok) {
        throw new Error(data.error || 'Respuesta inválida de Apps Script');
      }

      state.isDemoMode = false;
      state.lastGoogleSync = new Date();
      state.calendar = data.calendar || { today: [], tomorrow: [] };
      state.tasks = data.tasks || { listId: null, listTitle: 'Tareas', items: [] };
      state.shopping = data.shopping || { found: false, listId: null, listTitle: 'Compra', items: [] };

      setConnectionStatus('is-live', 'Google conectado');
      renderAllData();
    } catch (err) {
      console.error('Error al leer Google Apps Script:', err);
      setConnectionStatus('is-error', 'Error de conexión');
      dom.syncText.textContent = 'No se pudo conectar con Google';
    }
  }

  function renderAllData() {
    renderCalendar();
    renderTasks();
    renderShopping();
    updateSyncStatusText();
  }

  async function refreshAll() {
    dom.refreshIcon.classList.remove('spinning');
    void dom.refreshIcon.offsetWidth;
    dom.refreshIcon.classList.add('spinning');
    await Promise.all([fetchWeather(), fetchGoogleDashboard()]);
  }

  /* -------------------- Integración Alexa HTML SDK + Ajustes -------------------- */

  function loadStoredSettings() {
    try {
      const savedUrl = localStorage.getItem(STORAGE_KEYS.API_URL) || '';
      const savedToken = localStorage.getItem(STORAGE_KEYS.API_TOKEN) || '';
      const savedNight = localStorage.getItem(STORAGE_KEYS.NIGHT_OVERRIDE);
      if (savedUrl && savedToken) {
        state.apiUrl = savedUrl.trim();
        state.apiToken = savedToken.trim();
      }
      if (savedNight === 'true') state.nightOverride = true;
      if (savedNight === 'false') state.nightOverride = false;
    } catch (_) {
      // localStorage no disponible en algunos WebViews restringidos
    }
  }

  function initAlexaClient() {
    if (!window.Alexa || typeof window.Alexa.create !== 'function') {
      return Promise.resolve(null);
    }

    let timedOut = false;

    const createPromise = window.Alexa.create({ version: '1.1' })
      .then(({ alexa, message }) => {
        state.alexaClient = alexa;

        let shouldRefetch = false;
        if (message && typeof message === 'object') {
          if (message.userName && message.userName !== state.userName) {
            state.userName = String(message.userName);
            shouldRefetch = true;
          }
          if (message.apiUrl && !String(message.apiUrl).includes('PEGA_AQUI')) {
            const nextUrl = String(message.apiUrl).trim();
            if (nextUrl && nextUrl !== state.apiUrl) {
              state.apiUrl = nextUrl;
              shouldRefetch = true;
            }
          }
          if (message.apiToken && !String(message.apiToken).includes('PEGA_AQUI')) {
            const nextToken = String(message.apiToken).trim();
            if (nextToken && nextToken !== state.apiToken) {
              state.apiToken = nextToken;
              shouldRefetch = true;
            }
          }
        }

        if (alexa && alexa.skill && typeof alexa.skill.onMessage === 'function') {
          alexa.skill.onMessage((msg) => {
            if (msg && msg.action === 'refresh') {
              refreshAll();
            }
          });
        }

        if (timedOut && shouldRefetch) {
          updateClock();
          fetchGoogleDashboard();
        }

        return alexa;
      })
      .catch((err) => {
        console.warn('Alexa HTML SDK no activo (modo navegador):', err);
        return null;
      });

    return Promise.race([
      createPromise,
      new Promise((resolve) => setTimeout(() => {
        timedOut = true;
        resolve(null);
      }, CONFIG.ALEXA_INIT_TIMEOUT_MS))
    ]);
  }

  function setupEvents() {
    dom.btnRefresh.addEventListener('click', () => {
      refreshAll();
    });

    dom.btnNight.addEventListener('click', () => {
      const current = dom.dashboard.classList.contains('night-dim');
      state.nightOverride = !current;
      try {
        localStorage.setItem(STORAGE_KEYS.NIGHT_OVERRIDE, String(state.nightOverride));
      } catch (_) {}
      updateNightMode();
    });

    dom.btnSettings.addEventListener('click', () => {
      dom.inputApiUrl.value = state.apiUrl || '';
      dom.inputApiToken.value = state.apiToken || '';
      dom.settingsModal.hidden = false;
    });

    dom.btnCloseSettings.addEventListener('click', () => {
      dom.settingsModal.hidden = true;
    });

    dom.settingsModal.addEventListener('click', (ev) => {
      if (ev.target === dom.settingsModal) {
        dom.settingsModal.hidden = true;
      }
    });

    dom.settingsForm.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const url = dom.inputApiUrl.value.trim();
      const token = dom.inputApiToken.value.trim();
      state.apiUrl = url;
      state.apiToken = token;
      try {
        localStorage.setItem(STORAGE_KEYS.API_URL, url);
        localStorage.setItem(STORAGE_KEYS.API_TOKEN, token);
      } catch (_) {}
      dom.settingsModal.hidden = true;
      fetchGoogleDashboard();
    });

    dom.btnClearSettings.addEventListener('click', () => {
      state.apiUrl = '';
      state.apiToken = '';
      try {
        localStorage.removeItem(STORAGE_KEYS.API_URL);
        localStorage.removeItem(STORAGE_KEYS.API_TOKEN);
      } catch (_) {}
      dom.settingsModal.hidden = true;
      fetchGoogleDashboard();
    });
  }

  async function bootstrap() {
    loadStoredSettings();
    setupEvents();
    updateClock();
    setInterval(updateClock, 1000);

    await initAlexaClient();
    updateClock();
    await refreshAll();

    setInterval(fetchWeather, CONFIG.WEATHER_REFRESH_MS);
    setInterval(fetchGoogleDashboard, CONFIG.GOOGLE_REFRESH_MS);
    setInterval(updateSyncStatusText, 30 * 1000);
    setInterval(renderCalendar, 60 * 1000);
  }

  bootstrap();
})();
