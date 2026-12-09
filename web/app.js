(function () {
  'use strict';

  var SCHEDULE_URL = '../schedule.json';
  var VERSION_URL = '../version.json';
  var LS_KEY = 'r1788.web.v1';
  var THEME_KEY = 'r1788.theme';
  var DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница'];
  var DAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт'];

  var $ = function (id) { return document.getElementById(id); };
  var classSelect = $('classSelect');
  var classLabel = $('classLabel');
  var modeBtn = $('modeBtn');
  var groupBox = $('groupBox');
  var groupPanel = $('groupPanel');
  var groupCount = $('groupCount');
  var dayTabs = $('dayTabs');
  var week = $('week');
  var statusEl = $('status');
  var versionBadge = $('versionBadge');
  var themeBtn = $('themeBtn');
  var installBtn = $('installBtn');
  var installHelp = $('installHelp');
  var installModal = $('installModal');
  var installModalClose = $('installModalClose');
  var toastEl = $('toast');

  var schedule = null;
  var teacherMap = {};
  var deferredPrompt = null;
  var prefs = loadPrefs();

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var toastTimer = null;
  function toast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2400);
  }

  function loadPrefs() {
    try {
      var raw = localStorage.getItem(LS_KEY);
      var data = raw ? JSON.parse(raw) : {};
      var dayValue = 'all';
      if (data.day !== undefined && data.day !== 'all' && data.day !== null) {
        var n = Number(data.day);
        if (isFinite(n) && n >= 0 && n <= 4) dayValue = n;
      }
      return {
        activeClass: data.activeClass || '',
        day: dayValue,
        mode: data.mode === 'all' ? 'all' : 'mine',
        subgroupsByClass: data.subgroupsByClass && typeof data.subgroupsByClass === 'object' ? data.subgroupsByClass : {}
      };
    } catch (e) {
      return { activeClass: '', day: 'all', mode: 'mine', subgroupsByClass: {} };
    }
  }

  function savePrefs() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function activeClass() {
    if (!schedule || !Array.isArray(schedule.classes)) return null;
    var found = schedule.classes.find(function (c) { return c.id === prefs.activeClass; });
    return found || schedule.classes.find(function (c) { return c.name === '7 Л'; }) || schedule.classes[0] || null;
  }

  function groupsOf(cls) {
    return cls && cls.groups ? cls.groups : {};
  }

  function subgroupsOf(cls) {
    if (!cls) return {};
    if (!prefs.subgroupsByClass[cls.id]) prefs.subgroupsByClass[cls.id] = {};
    return prefs.subgroupsByClass[cls.id];
  }

  function teacher(id) {
    return teacherMap[id] || { name: id ? 'Педагог' : 'Педагог не указан', room: '' };
  }

  function roomText(room) {
    if (!room) return '';
    if (/^\d/.test(room)) return 'каб. ' + room;
    return room;
  }

  function visibleLessons(cls) {
    var map = subgroupsOf(cls);
    return (cls.lessons || []).filter(function (lesson) {
      if (prefs.mode === 'all') return true;
      if (!lesson.group) return true;
      var selected = map[lesson.group.family];
      return !selected || selected === lesson.group.key;
    });
  }

  function classTitle(cls) {
    return cls ? cls.name + (cls.profile ? ' · ' + cls.profile : '') : '';
  }

  function renderClassSelect() {
    var html = '';
    var byGrade = {};
    schedule.classes.forEach(function (cls) {
      var grade = cls.grade || 0;
      if (!byGrade[grade]) byGrade[grade] = [];
      byGrade[grade].push(cls);
    });
    Object.keys(byGrade).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (grade) {
      html += '<optgroup label="' + (Number(grade) ? grade + ' класс' : 'Отдельные группы') + '">';
      byGrade[grade].forEach(function (cls) {
        html += '<option value="' + esc(cls.id) + '">' + esc(cls.name) + (cls.profile ? ' · ' + esc(cls.profile) : '') + '</option>';
      });
      html += '</optgroup>';
    });
    classSelect.innerHTML = html;
  }

  function renderGroups() {
    var cls = activeClass();
    var groups = groupsOf(cls);
    var keys = Object.keys(groups);
    var mine = subgroupsOf(cls);
    groupBox.hidden = keys.length === 0;
    groupCount.textContent = keys.length + (keys.length === 1 ? ' предмет' : ' предмета');
    if (!keys.length) {
      groupPanel.innerHTML = '';
      return;
    }
    groupPanel.innerHTML = keys.map(function (family) {
      var group = groups[family];
      var value = mine[family] || '';
      var options = '<option value="">Все группы</option>' + group.options.map(function (option) {
        var t = teacher(option.teacherId);
        return '<option value="' + esc(option.teacherId) + '"' + (value === option.teacherId ? ' selected' : '') + '>' +
          esc(t.name) + (option.note ? ' · ' + esc(option.note) : '') + '</option>';
      }).join('');
      return '<div class="group-row"><label for="grp-' + esc(family) + '">' + esc(group.title) + '</label>' +
        '<select id="grp-' + esc(family) + '" data-family="' + esc(family) + '">' + options + '</select></div>';
    }).join('');
  }

  function renderDayTabs(visible) {
    var counts = [0, 0, 0, 0, 0];
    visible.forEach(function (l) { counts[l.day] += 1; });
    var total = counts.reduce(function (a, b) { return a + b; }, 0);
    var html = '<button type="button" class="tab ' + (prefs.day === 'all' ? 'is-active' : '') + '" data-day="all">Вся неделя <small>' + total + '</small></button>';
    DAYS_SHORT.forEach(function (name, index) {
      html += '<button type="button" class="tab ' + (prefs.day === index ? 'is-active' : '') + '" data-day="' + index + '">' +
        name + ' <small>' + counts[index] + '</small></button>';
    });
    dayTabs.innerHTML = html;
  }

  function renderWeek() {
    var cls = activeClass();
    if (!cls) return;
    var visible = visibleLessons(cls);
    renderDayTabs(visible);

    var filtered = visible.filter(function (l) {
      return prefs.day === 'all' || Number(l.day) === Number(prefs.day);
    });

    classLabel.textContent = classTitle(cls);
    modeBtn.textContent = prefs.mode === 'all' ? 'Все группы' : 'Мои подгруппы';

    if (!filtered.length) {
      week.innerHTML = '<div class="empty">✨ Здесь пока пусто.<br>Смени день или включи «Все группы».</div>';
      return;
    }

    var byDay = DAYS.map(function () { return new Map(); });
    filtered.forEach(function (lesson) {
      var map = byDay[lesson.day];
      if (!map) return;
      var key = lesson.slot + '|' + String(lesson.subject).toLowerCase();
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(lesson);
    });

    var today = new Date().getDay() - 1;
    var html = '';
    byDay.forEach(function (dayMap, dayIndex) {
      if (!dayMap.size) return;
      if (prefs.day !== 'all' && Number(prefs.day) !== dayIndex) return;
      var cards = Array.from(dayMap.values()).map(function (items) {
        var first = items[0];
        var call = (schedule.calls || []).find(function (c) { return Number(c.slot) === Number(first.slot); }) || { start: '—', end: '—' };
        var rows = items.slice().sort(function (a, b) {
          return teacher(a.teacherId).name.localeCompare(teacher(b.teacherId).name, 'ru');
        }).map(function (lesson) {
          var t = teacher(lesson.teacherId);
          var group = lesson.group ? groupsOf(cls)[lesson.group.family] : null;
          var option = group && group.options.find(function (o) { return o.teacherId === lesson.group.key; });
          var note = option && option.note ? option.note : '';
          return '<div class="lesson-row"><span class="teacher">' + esc(t.name) + '</span>' +
            '<span class="room">' + esc(roomText(lesson.room)) + '</span>' +
            '<span class="group-note">' + esc(note) + '</span></div>';
        }).join('');
        return '<article class="lesson-card"><div class="time-rail"><span class="slot">' + esc(first.slot) + '</span>' +
          '<span class="times">' + esc(call.start) + '<br>' + esc(call.end) + '</span></div>' +
          '<div class="lesson-body"><div class="lesson-head"><h3>' + esc(first.subject) + '</h3>' +
          (items.length > 1 ? '<span class="count">' + items.length + ' гр.</span>' : '') +
          '</div><div class="lesson-rows">' + rows + '</div></div></article>';
      }).join('');
      var count = dayMap.size && Array.from(dayMap.values()).reduce(function (sum, list) { return sum + list.length; }, 0);
      html += '<section class="day-block' + (dayIndex === today ? ' is-today' : '') + '">' +
        '<header class="day-head"><h2>' + DAYS[dayIndex] + '</h2><span>' + count + ' уроков</span></header>' +
        '<div class="lessons">' + cards + '</div></section>';
    });
    week.innerHTML = html || '<div class="empty">✨ На этот день уроков нет.</div>';
  }

  function renderAll() {
    if (!schedule) return;
    var cls = activeClass();
    if (!cls) return;
    prefs.activeClass = cls.id;
    classSelect.value = cls.id;
    renderGroups();
    renderWeek();
    savePrefs();
  }

  function setClass(id) {
    var cls = schedule.classes.find(function (c) { return c.id === id; });
    if (!cls) return;
    prefs.activeClass = id;
    prefs.day = 'all';
    savePrefs();
    renderAll();
    toast('Класс: ' + cls.name);
  }

  function loadSchedule(force) {
    statusEl.textContent = '⏳ загружаем расписание…';
    var url = SCHEDULE_URL + (force ? '?v=' + Date.now() : '');
    return fetch(url, { cache: force ? 'no-store' : 'default' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        if (!data || !Array.isArray(data.classes) || !data.classes.length) throw new Error('Нет классов');
        schedule = data;
        teacherMap = {};
        (data.teachers || []).forEach(function (t) { teacherMap[t.id] = t; });
        renderClassSelect();
        renderAll();
        statusEl.textContent = '✅ ' + data.classes.length + ' классов · ' + (data.teachers || []).length + ' педагогов · офлайн';
        versionBadge.textContent = '📅 версия ' + (data.version || '—');
      })
      .catch(function (err) {
        statusEl.textContent = '⚠️ Не удалось загрузить /schedule.json';
        week.innerHTML = '<div class="error">Не получилось загрузить расписание.<br>' +
          'Проверь интернет или открой приложение позже.<br><small>' + esc(err.message) + '</small></div>';
      });
  }

  function checkVersion() {
    if (!schedule) return;
    fetch(VERSION_URL, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) {
        if (!v) return;
        var remote = Number(v.scheduleVersion) || 0;
        var local = Number(schedule.version) || 0;
        versionBadge.textContent = '📅 версия ' + local + (remote > local ? ' · 🔄 есть ' + remote : '');
        if (remote > local) {
          toast('🔄 Найдено обновление расписания');
          loadSchedule(true).then(function () { versionBadge.textContent = '✅ версия ' + remote; });
        }
      })
      .catch(function () {});
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch (e) {}
  }

  function initTheme() {
    var saved = null;
    try { saved = localStorage.getItem(THEME_KEY); } catch (e) {}
    var prefersLight = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches;
    applyTheme(saved || (prefersLight ? 'light' : 'dark'));
  }

  function showInstallHelp() {
    installModal.hidden = false;
    document.body.style.overflow = 'hidden';
  }
  function hideInstallHelp() {
    installModal.hidden = true;
    document.body.style.overflow = '';
  }

  function initInstall() {
    var standalone = window.matchMedia && window.matchMedia('(display-mode: standalone)').matches;
    if (standalone || window.navigator.standalone) installBtn.hidden = true;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferredPrompt = e;
      installBtn.hidden = false;
    });
    installBtn.addEventListener('click', function () {
      if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(function () { deferredPrompt = null; installBtn.hidden = true; });
      } else {
        showInstallHelp();
      }
    });
    installHelp.addEventListener('click', showInstallHelp);
    installModalClose.addEventListener('click', hideInstallHelp);
    installModal.addEventListener('click', function (e) { if (e.target === installModal) hideInstallHelp(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') hideInstallHelp(); });
    window.addEventListener('appinstalled', function () { installBtn.hidden = true; toast('📲 Приложение установлено'); });
  }

  function initSW() {
    if (!('serviceWorker' in navigator)) return;
    if (!/^https?:$/.test(location.protocol)) return;
    navigator.serviceWorker.register('./sw.js').catch(function () {});
  }

  function bindEvents() {
    classSelect.addEventListener('change', function () { setClass(classSelect.value); });
    modeBtn.addEventListener('click', function () {
      prefs.mode = prefs.mode === 'all' ? 'mine' : 'all';
      savePrefs();
      renderWeek();
      toast(prefs.mode === 'all' ? '👀 Показаны все группы' : '🧩 Показаны мои подгруппы');
    });
    groupPanel.addEventListener('change', function (e) {
      var select = e.target.closest('[data-family]');
      if (!select) return;
      var cls = activeClass();
      if (!cls) return;
      var map = subgroupsOf(cls);
      map[select.dataset.family] = select.value || '';
      savePrefs();
      renderWeek();
      toast('Подгруппа сохранена');
    });
    dayTabs.addEventListener('click', function (e) {
      var tab = e.target.closest('[data-day]');
      if (!tab) return;
      prefs.day = tab.dataset.day === 'all' ? 'all' : Number(tab.dataset.day);
      savePrefs();
      renderWeek();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    themeBtn.addEventListener('click', function () {
      var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      toast(next === 'dark' ? '🌙 Тёмная тема' : '☀️ Светлая тема');
    });
  }

  function init() {
    initTheme();
    initInstall();
    initSW();
    bindEvents();
    loadSchedule(false).then(checkVersion);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
