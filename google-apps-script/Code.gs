/**
 * Google Apps Script para el Panel de Echo Show 8 (2025)
 *
 * Pasos previos en script.google.com:
 * 1. Cambia API_TOKEN por una clave secreta larga (o guárdala en Propiedades del script).
 * 2. En el menú izquierdo, pulsa "+" en "Servicios" y añade "Tasks API".
 * 3. Implementa como "Aplicación web":
 *    - Ejecutar como: "Yo"
 *    - Quién tiene acceso: "Cualquier usuario"
 */

var API_TOKEN = 'CAMBIA_ESTE_TOKEN_POR_UNO_LARGO_Y_SECRETO';
var SHOPPING_LIST_NAMES = ['compra', 'lista de la compra', 'supermercado', 'shopping'];
var TIMEZONE = 'Europe/Madrid';

function getExpectedToken_() {
  var propToken = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  return propToken || API_TOKEN;
}

function isAuthorized_(providedToken) {
  var expected = getExpectedToken_();
  if (!expected || expected === 'CAMBIA_ESTE_TOKEN_POR_UNO_LARGO_Y_SECRETO') {
    return String(providedToken || '') === expected && expected.length > 0;
  }
  return String(providedToken || '') === expected;
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function normalizeName_(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    if (!isAuthorized_(params.token)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized' });
    }

    var action = params.action || 'getDashboard';
    if (action !== 'getDashboard') {
      return jsonResponse_({ ok: false, error: 'Unsupported action' });
    }

    var payload = {
      ok: true,
      updatedAt: new Date().toISOString(),
      timezone: TIMEZONE,
      calendar: getCalendarSummary_(),
      tasks: null,
      shopping: null
    };

    var tasksData = getTasksAndShopping_();
    payload.tasks = tasksData.tasks;
    payload.shopping = tasksData.shopping;

    return jsonResponse_(payload);
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var body = JSON.parse(raw);

    if (!isAuthorized_(body.token)) {
      return jsonResponse_({ ok: false, error: 'Unauthorized' });
    }

    if (body.action === 'toggleTask') {
      if (!body.listId || !body.taskId) {
        return jsonResponse_({ ok: false, error: 'Missing listId or taskId' });
      }

      var completed = Boolean(body.completed);
      var patchBody = completed
        ? { status: 'completed' }
        : { status: 'needsAction', completed: null };

      Tasks.Tasks.patch(patchBody, body.listId, body.taskId);
      return jsonResponse_({
        ok: true,
        taskId: body.taskId,
        completed: completed
      });
    }

    return jsonResponse_({ ok: false, error: 'Unsupported action' });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err) });
  }
}

function getCalendarSummary_() {
  var calendar = CalendarApp.getDefaultCalendar();
  var now = new Date();

  var todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  var todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59);

  var tomorrowStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
  var tomorrowEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 23, 59, 59);

  var mapEvent = function (ev) {
    return {
      id: ev.getId(),
      title: ev.getTitle() || 'Sin título',
      startIso: ev.getStartTime().toISOString(),
      endIso: ev.getEndTime().toISOString(),
      isAllDay: ev.isAllDayEvent(),
      location: ev.getLocation() || ''
    };
  };

  var todayEvents = calendar.getEvents(todayStart, todayEnd).map(mapEvent);
  var tomorrowEvents = calendar.getEvents(tomorrowStart, tomorrowEnd).slice(0, 3).map(mapEvent);

  return {
    today: todayEvents,
    tomorrow: tomorrowEvents
  };
}

function getTasksAndShopping_() {
  var listsResp = Tasks.Tasklists.list({ maxResults: 50 });
  var lists = (listsResp && listsResp.items) ? listsResp.items : [];

  var shoppingList = null;
  var mainTasksList = null;

  for (var i = 0; i < lists.length; i++) {
    var current = lists[i];
    var normalized = normalizeName_(current.title);
    if (!shoppingList && SHOPPING_LIST_NAMES.indexOf(normalized) !== -1) {
      shoppingList = current;
    } else if (!mainTasksList) {
      mainTasksList = current;
    }
  }

  var fetchPendingItems = function (listId) {
    if (!listId) return [];
    var resp = Tasks.Tasks.list(listId, {
      showCompleted: false,
      showHidden: false,
      maxResults: 25
    });
    var items = (resp && resp.items) ? resp.items : [];
    return items
      .filter(function (item) {
        return item.title && String(item.title).trim().length > 0;
      })
      .map(function (item) {
        return {
          id: item.id,
          listId: listId,
          title: String(item.title).trim(),
          due: item.due || null,
          notes: item.notes || '',
          completed: item.status === 'completed'
        };
      });
  };

  var mainListId = mainTasksList ? mainTasksList.id : '@default';
  var mainListTitle = mainTasksList ? mainTasksList.title : 'Tareas';

  return {
    tasks: {
      listId: mainListId,
      listTitle: mainListTitle,
      items: fetchPendingItems(mainListId)
    },
    shopping: {
      found: Boolean(shoppingList),
      listId: shoppingList ? shoppingList.id : null,
      listTitle: shoppingList ? shoppingList.title : 'Compra',
      items: shoppingList ? fetchPendingItems(shoppingList.id) : []
    }
  };
}
