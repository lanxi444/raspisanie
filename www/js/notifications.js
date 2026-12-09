/* ============================================================
   Уведомления: старт урока и большие перемены
   Web (пока приложение открыто) + Capacitor LocalNotifications
   ============================================================ */
(function () {
  'use strict';

  var STATE_KEY = 'raspisanie7l.v2';
  var FIRED_KEY = 'raspisanie7l.notify.fired';
  var NATIVE_BASE = 810000;
  var NATIVE_COUNT = 420;
  var CHECK_MS = 20000;
  var ICON = 'assets/icon-192.png';
  var COLOR = '#0FC3C3';

  var refreshTimer = null;
  var checkTimer = null;
  var swRegistration = null;
  var lastSignature = '';
  var listenersBound = false;

  function readState() {
    try {
      var raw = localStorage.getItem(STATE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function pad(value) { return value < 10 ? '0' + value : String(value); }

  function dateKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function atTime(date, hhmm) {
    var parts = String(hhmm || '00:00').split(':');
    var result = new Date(date.getFullYear(), date.getMonth(), date.getDate(), Number(parts[0]) || 0, Number(parts[1]) || 0, 0, 0);
    return result.getTime();
  }

  function toMinutes(hhmm) {
    var parts = String(hhmm || '00:00').split(':');
    return (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0);
  }

  function teacher(state, id) {
    return (state.teachers || []).find(function (t) { return t.id === id; }) || {
      name: 'Педагог', room: ''
    };
  }

  function roomText(room) {
    if (!room) return '';
    if (/^\d/.test(room)) return 'кабинет ' + room;
    return room;
  }

  function isMine(lesson, state) {
    if (!lesson.group) return true;
    var selected = state.settings && state.settings.subgroups
      ? state.settings.subgroups[lesson.group.family]
      : null;
    return !selected || selected === lesson.group.key;
  }

  function buildEvents(state, startDate, days) {
    var events = [];
    if (!state || !Array.isArray(state.lessons) || !Array.isArray(state.calls)) return events;
    var calls = state.calls.slice().sort(function (a, b) { return Number(a.slot) - Number(b.slot); });

    for (var offset = 0; offset < days; offset += 1) {
      var date = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + offset);
      var dayIndex = date.getDay() - 1;
      if (dayIndex < 0 || dayIndex > 4) continue;
      var lessons = state.lessons.filter(function (lesson) {
        return Number(lesson.day) === dayIndex && isMine(lesson, state);
      });
      if (!lessons.length) continue;

      lessons.forEach(function (lesson) {
        var call = calls.find(function (c) { return Number(c.slot) === Number(lesson.slot); });
        if (!call) return;
        var person = teacher(state, lesson.teacherId);
        var body = 'Сейчас урок · ' + call.start + '–' + call.end +
          (person.name ? ' · ' + person.name : '') +
          (roomText(lesson.room) ? ' · ' + roomText(lesson.room) : '');
        events.push({
          id: 'L|' + dateKey(date) + '|' + lesson.id,
          at: atTime(date, call.start),
          title: lesson.subject,
          body: body,
          kind: 'lesson'
        });
        events.push({
          id: 'P|' + dateKey(date) + '|' + lesson.id,
          at: atTime(date, call.start) - 10 * 60 * 1000,
          title: 'Следующий урок: ' + lesson.subject,
          body: 'Через 10 минут · начало в ' + call.start +
            (roomText(lesson.room) ? ' · ' + roomText(lesson.room) : '') +
            (person.name ? ' · ' + person.name : ''),
          kind: 'pre'
        });
      });

      for (var i = 0; i < calls.length - 1; i += 1) {
        var gap = toMinutes(calls[i + 1].start) - toMinutes(calls[i].end);
        if (gap < 15) continue;
        var hasBefore = lessons.some(function (lesson) { return Number(lesson.slot) === Number(calls[i].slot); });
        var nextLessons = lessons.filter(function (lesson) { return Number(lesson.slot) === Number(calls[i + 1].slot); });
        if (!hasBefore || !nextLessons.length) continue;
        var next = nextLessons[0];
        var nextTeacher = teacher(state, next.teacherId);
        events.push({
          id: 'B|' + dateKey(date) + '|' + calls[i].slot + '-' + calls[i + 1].slot,
          at: atTime(date, calls[i].end),
          title: 'Большая перемена',
          body: gap + ' минут · далее ' + next.subject +
            (roomText(next.room) ? ' · ' + roomText(next.room) : '') +
            (nextTeacher.name ? ' · ' + nextTeacher.name : ''),
          kind: 'break'
        });
      }
    }

    return events.sort(function (a, b) { return a.at - b.at; });
  }

  function signature(state) {
    if (!state) return '';
    return JSON.stringify({
      enabled: Boolean(state.settings && state.settings.notifications && state.settings.notifications.enabled),
      subgroups: state.settings ? state.settings.subgroups : null,
      calls: (state.calls || []).map(function (c) { return [c.slot, c.start, c.end]; }),
      lessons: (state.lessons || []).map(function (l) {
        return [l.id, l.day, l.slot, l.subject, l.teacherId, l.room, l.group ? l.group.family + ':' + l.group.key : ''];
      })
    });
  }

  function firedMap() {
    try { return JSON.parse(localStorage.getItem(FIRED_KEY) || '{}'); }
    catch (e) { return {}; }
  }

  function saveFired(map) {
    var cutoff = Date.now() - 8 * 24 * 60 * 60 * 1000;
    Object.keys(map).forEach(function (key) {
      if (Number(map[key]) < cutoff) delete map[key];
    });
    try { localStorage.setItem(FIRED_KEY, JSON.stringify(map)); } catch (e) {}
  }

  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.register('./sw.js').then(function (registration) {
      swRegistration = registration;
    }).catch(function () {});
    navigator.serviceWorker.ready.then(function (registration) {
      swRegistration = registration;
    }).catch(function () {});
  }

  function webSupported() {
    return typeof Notification !== 'undefined';
  }

  function nativePlugin() {
    var cap = window.Capacitor;
    if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return null;
    return cap.Plugins && cap.Plugins.LocalNotifications ? cap.Plugins.LocalNotifications : null;
  }

  async function createNativeChannel(plugin) {
    if (!plugin.createChannel) return;
    try {
      await plugin.createChannel({
        id: 'schedule',
        name: 'Расписание',
        description: 'Уроки и большие перемены',
        importance: 4,
        visibility: 1,
        vibration: true,
        lights: true,
        lightColor: COLOR
      });
    } catch (e) {}
  }

  function showWeb(event) {
    if (!webSupported() || Notification.permission !== 'granted') return false;
    var options = {
      body: event.body,
      icon: ICON,
      badge: ICON,
      tag: event.id,
      renotify: false,
      data: { url: './index.html' },
      vibrate: [120, 60, 120]
    };
    try {
      if (swRegistration && swRegistration.showNotification) {
        swRegistration.showNotification(event.title, options).catch(function () {
          try { new Notification(event.title, options); } catch (e) {}
        });
      } else {
        new Notification(event.title, options);
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function checkWeb() {
    var state = readState();
    if (!state || !state.settings || !state.settings.notifications || !state.settings.notifications.enabled) return;
    if (!webSupported() || Notification.permission !== 'granted') return;

    var now = Date.now();
    var events = buildEvents(state, new Date(), 1);
    var fired = firedMap();
    var changed = false;

    events.forEach(function (event) {
      if (fired[event.id]) return;
      var windowMs = event.kind === 'lesson' ? 5 * 60 * 1000 : event.kind === 'pre' ? 6 * 60 * 1000 : 3 * 60 * 1000;
      if (now < event.at || now > event.at + windowMs) return;
      if (event.kind === 'pre') {
        var minutesLeft = Math.max(1, Math.round((event.at + 10 * 60 * 1000 - now) / 60000));
        event.body = event.body.replace(/^Через 10 минут/, 'Осталось ' + minutesLeft + ' мин');
      }
      if (showWeb(event)) {
        fired[event.id] = now;
        changed = true;
      }
    });

    if (changed) saveFired(fired);
  }

  function startWeb() {
    if (checkTimer) return;
    checkWeb();
    checkTimer = setInterval(checkWeb, CHECK_MS);
  }

  function stopWeb() {
    if (checkTimer) clearInterval(checkTimer);
    checkTimer = null;
  }

  async function clearNative(plugin) {
    var ids = [];
    for (var i = 0; i < NATIVE_COUNT; i += 1) ids.push({ id: NATIVE_BASE + i });
    try { await plugin.cancel({ notifications: ids }); } catch (e) {}
  }

  async function scheduleNative(state, plugin) {
    await createNativeChannel(plugin);
    try {
      var permission = await plugin.checkPermissions();
      if (!permission || permission.display !== 'granted') return;
    } catch (e) { return; }

    await clearNative(plugin);
    var events = buildEvents(state, new Date(), 7)
      .filter(function (event) { return event.at > Date.now() + 30000; })
      .slice(0, NATIVE_COUNT);

    if (!events.length) return;
    try {
      await plugin.schedule({
        notifications: events.map(function (event, index) {
          return {
            id: NATIVE_BASE + index,
            title: event.title,
            body: event.body,
            smallIcon: 'ic_stat_icon',
            largeIcon: 'ic_notification_large',
            iconColor: COLOR,
            channelId: 'schedule',
            schedule: { at: new Date(event.at), allowWhileIdle: true },
            extra: { eventId: event.id }
          };
        })
      });
    } catch (e) {}
  }

  async function syncNative(state) {
    var plugin = nativePlugin();
    if (!plugin) return;
    var enabled = Boolean(state && state.settings && state.settings.notifications && state.settings.notifications.enabled);
    if (!enabled) {
      await clearNative(plugin);
      return;
    }
    await scheduleNative(state, plugin);
  }

  function refreshNow() {
    var state = readState();
    if (!state) return;
    var enabled = Boolean(state.settings && state.settings.notifications && state.settings.notifications.enabled);

    if (!enabled) {
      lastSignature = signature(state);
      stopWeb();
      syncNative(state);
      return;
    }

    var plugin = nativePlugin();
    if (plugin) {
      var nextSignature = signature(state);
      if (nextSignature === lastSignature) return;
      lastSignature = nextSignature;
      syncNative(state);
      return;
    }

    lastSignature = signature(state);
    startWeb();
    syncNative(state);
  }

  function refresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refreshNow, 350);
  }

  async function requestPermission() {
    var plugin = nativePlugin();
    if (plugin) {
      await createNativeChannel(plugin);
      try {
        var permission = await plugin.checkPermissions();
        if (permission && permission.display === 'granted') return true;
        permission = await plugin.requestPermissions();
        return Boolean(permission && permission.display === 'granted');
      } catch (e) { return false; }
    }

    if (!webSupported()) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    try {
      return (await Notification.requestPermission()) === 'granted';
    } catch (e) { return false; }
  }

  async function test() {
    var allowed = await requestPermission();
    if (!allowed) return false;

    var state = readState();
    var events = state ? buildEvents(state, new Date(), 7) : [];
    var event = events.find(function (item) { return item.at > Date.now(); }) || {
      title: 'Проверка уведомлений',
      body: 'Уведомления о уроках и больших переменах работают.'
    };

    var plugin = nativePlugin();
    if (plugin) {
      await createNativeChannel(plugin);
      try {
        await plugin.schedule({
          notifications: [{
            id: 899999,
            title: 'Проверка уведомлений',
            body: 'Уведомления о уроках и больших переменах работают.',
            smallIcon: 'ic_stat_icon',
            largeIcon: 'ic_notification_large',
            iconColor: COLOR,
            channelId: 'schedule',
            schedule: { at: new Date(Date.now() + 1500) }
          }]
        });
        return true;
      } catch (e) { return false; }
    }

    return showWeb({
      id: 'test|' + Date.now(),
      title: 'Проверка уведомлений',
      body: event.body ? 'Следующее событие: ' + event.title : 'Уведомления работают.'
    });
  }

  function status() {
    var state = readState();
    var enabled = Boolean(state && state.settings && state.settings.notifications && state.settings.notifications.enabled);
    var native = Boolean(nativePlugin());
    var permission = native ? 'native' : (webSupported() ? Notification.permission : 'unsupported');
    return { enabled: enabled, native: native, permission: permission, webSupported: webSupported() };
  }

  function bindLifecycle() {
    if (listenersBound) return;
    listenersBound = true;
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        checkWeb();
        refreshNow();
      }
    });
    var cap = window.Capacitor;
    if (cap && cap.Plugins && cap.Plugins.App && cap.Plugins.App.addListener) {
      try {
        cap.Plugins.App.addListener('resume', function () {
          checkWeb();
          refreshNow();
        });
      } catch (e) {}
    }
  }

  function init() {
    registerServiceWorker();
    bindLifecycle();
    refreshNow();
  }

  window.RaspNotifications = {
    init: init,
    refresh: refresh,
    checkNow: checkWeb,
    requestPermission: requestPermission,
    test: test,
    status: status
  };
})();
