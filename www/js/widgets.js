/* ============================================================
   Снимок расписания для Android-виджетов
   ============================================================ */
(function () {
  'use strict';

  var STATE_KEY = 'raspisanie7l.v2';
  var DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница'];
  var lastSignature = '';
  var timer = null;

  function readState() {
    try {
      var raw = localStorage.getItem(STATE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function teacher(state, id) {
    return (state.teachers || []).find(function (t) { return t.id === id; }) || { name: '' };
  }

  function roomText(room) {
    if (!room) return '';
    if (/^\d/.test(room)) return 'кабинет ' + room;
    return room;
  }

  function isVisible(lesson, state) {
    if (!lesson.group) return true;
    var selected = state.settings && state.settings.subgroups
      ? state.settings.subgroups[lesson.group.family]
      : null;
    return !selected || selected === lesson.group.key;
  }

  function groupNote(lesson, state) {
    if (!lesson.group) return '';
    var cls = (state.classes || []).find(function (item) { return item.id === state.activeClass; });
    var group = cls && cls.groups ? cls.groups[lesson.group.family] : null;
    if (!group) return '';
    var option = group.options.find(function (item) { return item.teacherId === lesson.group.key; });
    return option && option.note ? option.note : '';
  }

  function buildSnapshot(state) {
    var calls = (state.calls || []).slice().sort(function (a, b) {
      return Number(a.slot) - Number(b.slot);
    });

    var days = DAY_NAMES.map(function (name, dayIndex) {
      var lessons = (state.lessons || [])
        .filter(function (lesson) {
          return Number(lesson.day) === dayIndex && isVisible(lesson, state);
        })
        .sort(function (a, b) { return Number(a.slot) - Number(b.slot); })
        .map(function (lesson) {
          var call = calls.find(function (item) { return Number(item.slot) === Number(lesson.slot); });
          if (!call) return null;
          return {
            start: call.start,
            end: call.end,
            subject: lesson.subject,
            room: roomText(lesson.room),
            teacher: teacher(state, lesson.teacherId).name,
            note: groupNote(lesson, state)
          };
        })
        .filter(Boolean);
      return { name: name, lessons: lessons };
    });

    return { updatedAt: Date.now(), days: days };
  }

  function nativePlugin() {
    var cap = window.Capacitor;
    if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return null;
    return cap.Plugins && cap.Plugins.ScheduleWidget ? cap.Plugins.ScheduleWidget : null;
  }

  function refreshNow() {
    var plugin = nativePlugin();
    if (!plugin || typeof plugin.update !== 'function') return;

    var state = readState();
    if (!state) return;

    var snapshot = buildSnapshot(state);
    var signature = JSON.stringify(snapshot.days);
    if (signature === lastSignature) return;
    lastSignature = signature;

    try {
      var result = plugin.update({ snapshot: JSON.stringify(snapshot) });
      if (result && typeof result.catch === 'function') result.catch(function () {});
    } catch (e) {}
  }

  function refresh() {
    clearTimeout(timer);
    timer = setTimeout(refreshNow, 450);
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') refreshNow();
  });

  window.RaspWidgets = { refresh: refresh, refreshNow: refreshNow };
})();
