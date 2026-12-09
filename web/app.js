/* ============================================================
   Расписание школы № 1788 — веб-версия / PWA
   ============================================================ */
(function () {
  'use strict';

  var SCHEDULE_URL = '../schedule.json';
  var VERSION_URL = '../version.json';
  var STORAGE_KEY = 'r1788.web.v1';
  var DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница'];
  var DAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт'];
  var THEME_IDS = ['dark', 'light', 'glass'];

  var $ = function (id) { return document.getElementById(id); };
  var scheduleView = $('scheduleView');
  var settingsView = $('settingsView');
  var weekEl = $('week');
  var dayTabs = $('dayTabs');
  var emptyState = $('emptyState');
  var modeBtn = $('modeBtn');
  var settingsBtn = $('settingsBtn');
  var classSelect = $('classSelect');
  var toastEl = $('toast');
  var modalRoot = $('modalRoot');
  var topSub = $('topSub');

  var jsDay = new Date().getDay();
  var TODAY = jsDay >= 1 && jsDay <= 5 ? jsDay - 1 : 'all';

  var data = null;
  var teacherMap = {};
  var prefs = loadPrefs();
  var ui = { view: 'schedule', day: prefs.day };
  var deferredPrompt = null;
  var installStandalone = false;

  function clone(value) { return JSON.parse(JSON.stringify(value)); }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  var toastTimer = null;
  function toast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  function defaultPrefs() {
    return {
      activeClass: '',
      day: TODAY,
      mode: 'mine',
      subgroupsByClass: {},
      theme: 'dark'
    };
  }

  function loadPrefs() {
    var base = defaultPrefs();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      var src = JSON.parse(raw) || {};
      var dayValue = base.day;
      if (src.day !== undefined && src.day !== null) {
        if (src.day === 'all') dayValue = 'all';
        else {
          var n = Number(src.day);
          if (isFinite(n) && n >= 0 && n <= 4) dayValue = n;
        }
      }
      return {
        activeClass: String(src.activeClass || ''),
        day: dayValue,
        mode: src.mode === 'all' ? 'all' : 'mine',
        subgroupsByClass: src.subgroupsByClass && typeof src.subgroupsByClass === 'object' ? src.subgroupsByClass : {},
        theme: THEME_IDS.indexOf(src.theme) >= 0 ? src.theme : 'dark'
      };
    } catch (e) {
      return base;
    }
  }

  function savePrefs() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch (e) {}
  }

  function teachersList() {
    return (data && Array.isArray(data.teachers)) ? data.teachers : [];
  }

  function callsList() {
    return (data && Array.isArray(data.calls)) ? data.calls : [];
  }

  function getTeacher(id) {
    return teacherMap[id] || { id: id, short: '—', name: id ? 'Педагог не найден' : 'Педагог не указан', subjects: '', room: '' };
  }

  function activeClass() {
    if (!data || !Array.isArray(data.classes)) return null;
    return data.classes.find(function (c) { return c.id === prefs.activeClass; }) ||
      data.classes.find(function (c) { return c.name === '7 Л'; }) ||
      data.classes[0] || null;
  }

  function groupsOf(cls) {
    return cls && cls.groups ? cls.groups : {};
  }

  function subgroupsMap(cls) {
    var target = cls || activeClass();
    if (!target) return {};
    if (!prefs.subgroupsByClass[target.id]) prefs.subgroupsByClass[target.id] = {};
    return prefs.subgroupsByClass[target.id];
  }

  function classTitle(cls) {
    if (!cls) return 'Школа № 1788';
    return cls.name + (cls.profile ? ' · ' + cls.profile : '');
  }

  function getCall(slot) {
    return callsList().find(function (c) { return Number(c.slot) === Number(slot); }) || { slot: slot, start: '—', end: '—' };
  }

  function groupMeta(cls, group) {
    if (!group) return null;
    var family = groupsOf(cls)[group.family];
    if (!family) return null;
    var option = family.options.find(function (o) { return o.teacherId === group.key; }) || null;
    return { family: family, option: option, teacher: option ? getTeacher(option.teacherId) : null };
  }

  function roomLabel(room) {
    if (!room) return '—';
    if (/^\d/.test(room)) return 'кабинет ' + esc(room);
    return esc(room);
  }

  function dateLabel() {
    try {
      return new Intl.DateTimeFormat('ru-RU', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date());
    } catch (e) { return ''; }
  }

  function lessonVisible(cls, lesson) {
    if (prefs.mode === 'all') return true;
    if (!lesson.group) return true;
    var selected = subgroupsMap(cls)[lesson.group.family];
    return !selected || selected === lesson.group.key;
  }

  /* ---------- Тема ---------- */
  function applyTheme(theme) {
    var next = THEME_IDS.indexOf(theme) >= 0 ? theme : 'dark';
    document.documentElement.dataset.theme = next;
    prefs.theme = next;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'light' ? '#fef7ff' : '#0c0c0c');
  }

  function setTheme(theme, silent) {
    applyTheme(theme);
    savePrefs();
    render();
    if (!silent) {
      toast('Тема: ' + (theme === 'glass' ? 'жидкое стекло' : theme === 'light' ? 'светлая' : 'тёмная'));
    }
  }

  /* ---------- Загрузка данные ---------- */
  function applySchedule(payload) {
    if (!payload || !Array.isArray(payload.classes) || !payload.classes.length) {
      throw new Error('Нет данных расписания');
    }
    data = payload;
    teacherMap = {};
    (payload.teachers || []).forEach(function (t) { teacherMap[t.id] = t; });
    if (!data.classes.some(function (c) { return c.id === prefs.activeClass; })) {
      var fallback = data.classes.find(function (c) { return c.name === '7 Л'; }) || data.classes[0];
      prefs.activeClass = fallback.id;
      savePrefs();
    }
    renderClassSelect();
    render();
  }

  function cachedSchedule() {
    if (!('caches' in window)) return Promise.reject(new Error('Кэш недоступен'));
    var absolute = new URL(SCHEDULE_URL, location.href).href;
    return caches.match(absolute).then(function (response) {
      if (!response) throw new Error('В кэше нет расписания');
      return response.json();
    });
  }

  function loadSchedule(force) {
    var url = SCHEDULE_URL + (force ? '?v=' + Date.now() : '');
    return fetch(url, { cache: force ? 'no-store' : 'default' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      })
      .then(applySchedule)
      .catch(function (error) {
        return cachedSchedule().then(applySchedule).catch(function () { throw error; });
      });
  }

  function checkVersion() {
    if (!data) return;
    fetch(VERSION_URL, { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (ver) {
        if (!ver) return;
        var remote = Number(ver.scheduleVersion) || 0;
        var local = Number(data.version) || 0;
        if (remote > local) {
          toast('Найдено обновление расписания');
          loadSchedule(true).then(function () {
            toast('Расписание обновлено до версии ' + remote);
          }).catch(function () {});
        }
      })
      .catch(function () { /* офлайн — используем кэш service worker */ });
  }

  /* ---------- Отображение ---------- */
  function renderClassSelect() {
    if (!classSelect || !data) return;
    var classes = data.classes || [];
    if (classes.length < 2) {
      classSelect.hidden = true;
      return;
    }
    classSelect.hidden = false;
    var byGrade = {};
    classes.forEach(function (cls) {
      var grade = cls.grade || 0;
      if (!byGrade[grade]) byGrade[grade] = [];
      byGrade[grade].push(cls);
    });
    var html = '';
    Object.keys(byGrade).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (grade) {
      html += '<optgroup label="' + (Number(grade) ? grade + ' класс' : 'Отдельные группы') + '">';
      byGrade[grade].forEach(function (cls) {
        html += '<option value="' + esc(cls.id) + '"' + (cls.id === prefs.activeClass ? ' selected' : '') + '>' +
          esc(cls.name) + (cls.profile ? ' · ' + esc(cls.profile) : '') + '</option>';
      });
      html += '</optgroup>';
    });
    classSelect.innerHTML = html;
  }

  function renderHeader() {
    var all = prefs.mode === 'all';
    modeBtn.textContent = all ? 'Все группы' : 'Мои подгруппы';
    modeBtn.classList.toggle('is-all', all);
    modeBtn.title = all ? 'Показать только мои подгруппы' : 'Показать все группы';
    var cls = activeClass();
    topSub.textContent = classTitle(cls) + ' · ' + dateLabel();
  }

  function renderDayTabs(visible) {
    var counts = [0, 0, 0, 0, 0];
    visible.forEach(function (l) { counts[l.day] += 1; });
    var total = counts.reduce(function (a, b) { return a + b; }, 0);

    var html = '<button type="button" class="tab ' + (ui.day === 'all' ? 'is-active' : '') +
      '" data-day="all">Вся неделя <small>' + total + '</small></button>';

    DAYS_SHORT.forEach(function (name, index) {
      html += '<button type="button" class="tab ' + (ui.day === index ? 'is-active' : '') +
        '" data-day="' + index + '">' + name + ' <small>' + counts[index] + '</small></button>';
    });
    dayTabs.innerHTML = html;
  }

  function calendarIcon() {
    return '<div class="empty-icon"><svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M19 4h-1V2h-2v2H8V2H6v2H5a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h14a3 3 0 0 0 3-3V7a3 3 0 0 0-3-3zm1 15a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9h16zm0-11H4V7a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1z"/>' +
      '</svg></div>';
  }

  function showEmpty(kind) {
    emptyState.hidden = false;
    weekEl.innerHTML = '';
    var icon = calendarIcon();

    if (kind === 'base') {
      emptyState.innerHTML = icon + '<h2>Расписание пустое</h2>' +
        '<p>Не удалось получить уроки для этого класса.</p>' +
        '<button type="button" class="btn primary" data-empty-action="settings">Открыть настройки</button>';
      return;
    }

    var title = ui.day === 'all' ? 'Нет уроков для показа' : 'В этот день уроков нет';
    var text = prefs.mode === 'mine'
      ? 'В режиме «Мои подгруппы» часть уроков может быть скрыта. Покажите все группы или выберите другую подгруппу в настройках.'
      : 'Выберите другой день или вернитесь ко всей неделе.';
    var actions = '';
    if (prefs.mode === 'mine') {
      actions += '<button type="button" class="btn primary" data-empty-action="all">Показать все группы</button>';
    }
    if (ui.day !== 'all') {
      actions += '<button type="button" class="btn ghost" data-empty-action="week">Вся неделя</button>';
    }
    if (!actions) {
      actions = '<button type="button" class="btn primary" data-empty-action="settings">Настройки</button>';
    }
    emptyState.innerHTML = icon + '<h2>' + title + '</h2><p>' + text + '</p>' +
      '<div class="section-actions" style="justify-content:center">' + actions + '</div>';
  }

  function renderSchedule() {
    var cls = activeClass();
    if (!cls) return;
    var lessons = cls.lessons || [];

    var allVisible = lessons.filter(function (l) { return lessonVisible(cls, l); });
    var visible = allVisible.filter(function (l) { return ui.day === 'all' || Number(l.day) === Number(ui.day); });

    renderDayTabs(allVisible);

    if (!lessons.length) {
      showEmpty('base');
      return;
    }
    if (!visible.length) {
      showEmpty('filter');
      return;
    }

    emptyState.hidden = true;

    var byDay = DAYS.map(function () { return new Map(); });
    visible.forEach(function (lesson) {
      var dayMap = byDay[lesson.day];
      if (!dayMap) return;
      var key = lesson.slot + '|' + String(lesson.subject).toLowerCase();
      if (!dayMap.has(key)) dayMap.set(key, []);
      dayMap.get(key).push(lesson);
    });

    var html = '';
    byDay.forEach(function (dayMap, dayIndex) {
      if (ui.day !== 'all' && ui.day !== dayIndex) return;
      if (!dayMap.size) return;

      var cards = Array.from(dayMap.values())
        .map(function (items) {
          return { lessons: items, slot: items[0].slot, subject: items[0].subject };
        })
        .sort(function (a, b) {
          return a.slot - b.slot || a.subject.localeCompare(b.subject, 'ru');
        })
        .map(function (item) {
          var call = getCall(item.slot);
          var sorted = item.lessons.slice().sort(function (a, b) {
            return getTeacher(a.teacherId).short.localeCompare(getTeacher(b.teacherId).short, 'ru');
          });

          var rows = sorted.map(function (lesson) {
            var teacher = getTeacher(lesson.teacherId);
            var meta = groupMeta(cls, lesson.group);
            var note = meta && meta.option && meta.option.note ? meta.option.note : '';
            return '<button type="button" class="lesson-row" data-lesson="' + esc(lesson.id) + '">' +
              '<span class="row-dot"></span>' +
              '<span class="row-teacher">' + esc(teacher.name) + '</span>' +
              '<span class="row-room">' + roomLabel(lesson.room) + '</span>' +
              (note ? '<span class="row-group">' + esc(note) + '</span>' : '') +
              '</button>';
          }).join('');

          return '<article class="lesson-card">' +
            '<div class="time-rail"><span class="slot">' + item.slot + '</span>' +
            '<span class="times">' + esc(call.start) + '<br>' + esc(call.end) + '</span></div>' +
            '<div class="lesson-body"><div class="lesson-head"><h3>' + esc(item.subject) + '</h3>' +
            (sorted.length > 1 ? '<span class="count">' + sorted.length + ' гр.</span>' : '') +
            '</div><div class="lesson-rows">' + rows + '</div></div></article>';
        }).join('');

      var count = Array.from(dayMap.values()).reduce(function (sum, list) { return sum + list.length; }, 0);
      html += '<section class="day-block' + (dayIndex === TODAY ? ' is-today' : '') + '">' +
        '<header class="day-head"><h2>' + DAYS[dayIndex] + '</h2>' +
        '<span class="day-count">' + count + '</span></header>' +
        '<div class="lessons">' + cards + '</div></section>';
    });

    weekEl.innerHTML = html;
  }

  function render() {
    renderHeader();
    scheduleView.hidden = ui.view !== 'schedule';
    settingsView.hidden = ui.view !== 'settings';
    modeBtn.hidden = ui.view !== 'schedule';
    if (classSelect) classSelect.hidden = ui.view !== 'schedule' || !data || (data.classes || []).length < 2;

    if (ui.view === 'settings') renderSettings();
    else renderSchedule();
  }

  /* ---------- Модальные окна ---------- */
  function openModal(options) {
    var opts = options || {};
    var title = opts.title || '';
    var subtitle = opts.subtitle || '';
    var body = opts.body || '';
    var actions = opts.actions || [];
    var dismissible = opts.dismissible !== false;

    var existing = modalRoot.querySelectorAll('.overlay');
    Array.prototype.forEach.call(existing, function (node) { node.remove(); });

    var overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML =
      '<div class="sheet ' + (opts.wide ? 'sheet-wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" tabindex="-1">' +
        '<header class="sheet-head">' +
          '<div><h2>' + esc(title) + '</h2>' + (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</div>' +
          (dismissible ? '<button type="button" class="icon-btn" data-close aria-label="Закрыть">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>' +
            '</button>' : '') +
        '</header>' +
        '<div class="sheet-body">' + body + '</div>' +
        (actions.length ? '<footer class="sheet-foot">' + actions.map(function (action, index) {
          return '<button type="button" class="btn ' + (action.variant || '') + '" data-act="' + index + '">' +
            esc(action.label) + '</button>';
        }).join('') + '</footer>' : '') +
      '</div>';

    var closed = false;
    function close() {
      if (closed) return;
      closed = true;
      document.removeEventListener('keydown', onKey);
      overlay.classList.add('closing');
      setTimeout(function () {
        overlay.remove();
        syncScrollLock();
      }, 170);
    }

    function onKey(event) {
      if (event.key === 'Escape' && dismissible) close();
    }

    overlay.addEventListener('click', function (event) {
      if (event.target.closest('[data-close]') && dismissible) { close(); return; }
      if (event.target === overlay && dismissible) { close(); return; }
      var button = event.target.closest('[data-act]');
      if (!button) return;
      var action = actions[Number(button.dataset.act)];
      if (!action) return;
      if (typeof action.onClick === 'function') action.onClick(close, overlay);
      else close();
    });

    document.addEventListener('keydown', onKey);
    modalRoot.appendChild(overlay);
    document.body.classList.add('modal-open');

    var sheet = overlay.querySelector('.sheet');
    if (sheet) {
      try { sheet.focus({ preventScroll: true }); } catch (e) { sheet.focus(); }
    }
    if (typeof opts.onMount === 'function') opts.onMount(close, overlay);
    return close;
  }

  function syncScrollLock() {
    if (!modalRoot.querySelector('.overlay')) document.body.classList.remove('modal-open');
  }

  function openLessonDetail(id) {
    var cls = activeClass();
    if (!cls) return;
    var lesson = (cls.lessons || []).find(function (l) { return l.id === id; });
    if (!lesson) return;
    var teacher = getTeacher(lesson.teacherId);
    var call = getCall(lesson.slot);
    var meta = groupMeta(cls, lesson.group);
    var groupText = lesson.group
      ? (meta ? meta.family.title : 'Подгруппа') +
        (meta && meta.option && meta.option.note ? ' · ' + meta.option.note : '') +
        (meta && meta.teacher ? ' · ' + meta.teacher.short : '')
      : 'Весь класс';

    var body = '<div class="detail-grid">' +
      '<div class="detail-item wide"><span class="k">Педагог</span><div class="v">' + esc(teacher.name) +
        '<small>' + esc(teacher.short) + (teacher.subjects ? ' · ' + esc(teacher.subjects) : '') + '</small></div></div>' +
      '<div class="detail-item"><span class="k">День</span><div class="v">' + DAYS[lesson.day] + '</div></div>' +
      '<div class="detail-item"><span class="k">Урок</span><div class="v">' + lesson.slot + '-й · ' + esc(call.start) + '–' + esc(call.end) + '</div></div>' +
      '<div class="detail-item"><span class="k">Кабинет</span><div class="v">' + (lesson.room ? esc(lesson.room) : '—') + '</div></div>' +
      '<div class="detail-item"><span class="k">Подгруппа</span><div class="v">' + esc(groupText) + '</div></div>' +
      (lesson.note ? '<div class="detail-item wide"><span class="k">Примечание</span><div class="v">' + esc(lesson.note) + '</div></div>' : '') +
      '</div>';

    openModal({
      title: lesson.subject,
      subtitle: DAYS[lesson.day] + ' · ' + lesson.slot + '-й урок',
      body: body
    });
  }

  /* ---------- Настройки ---------- */
  function renderSettings() {
    var cls = activeClass();
    var groups = groupsOf(cls);
    var mine = subgroupsMap(cls);

    var subgroupRows = Object.keys(groups).map(function (family) {
      var group = groups[family];
      var options = '<option value="">Все группы / не выбрано</option>' +
        group.options.map(function (option) {
          var teacher = getTeacher(option.teacherId);
          return '<option value="' + esc(option.teacherId) + '"' +
            (mine[family] === option.teacherId ? ' selected' : '') + '>' +
            esc(teacher.name) + (option.note ? ' · ' + esc(option.note) : '') + '</option>';
        }).join('');
      return '<div class="field-row"><label>' + esc(group.title) +
        '<span class="sub">Моя подгруппа</span></label>' +
        '<select class="select" data-subgroup="' + esc(family) + '">' + options + '</select></div>';
    }).join('');
    if (!subgroupRows) {
      subgroupRows = '<p class="hint">У класса «' + esc(cls ? cls.name : '') + '» нет деления на подгруппы в расписании.</p>';
    }

    var callsRows = callsList().slice().sort(function (a, b) { return a.slot - b.slot; }).map(function (call) {
      return '<div class="call-row"><span class="num">' + call.slot + '</span>' +
        '<span class="call-time">' + esc(call.start) + '</span>' +
        '<span class="dash">–</span>' +
        '<span class="call-time">' + esc(call.end) + '</span></div>';
    }).join('');

    var teacherRows = teachersList().map(function (teacher) {
      return '<div class="teacher-row">' +
        '<span class="teacher-ava">' + esc(String(teacher.short || teacher.name || '—').slice(0, 3)) + '</span>' +
        '<span class="teacher-meta"><span class="teacher-name">' + esc(teacher.name) + '</span>' +
        '<span class="teacher-sub">' + esc(teacher.subjects || '—') + '</span></span>' +
        '<span class="teacher-room">' + (teacher.room ? esc(teacher.room) : '—') + '</span></div>';
    }).join('');

    var themes = [
      { id: 'dark', label: 'Тёмная', colors: ['#E6E0E9', '#4F378B', '#CCC2DC'] },
      { id: 'light', label: 'Светлая', colors: ['#6750A4', '#EADDFF', '#625B71'] },
      { id: 'glass', label: 'Жидкое стекло', colors: ['#D0BCFF', '#6b6382', '#B9C6E6'] }
    ];

    var themeButtons = themes.map(function (item) {
      var active = prefs.theme === item.id;
      return '<button type="button" class="palette' + (active ? ' is-active' : '') +
        '" data-theme-choice="' + item.id + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
        '<span class="palette-swatches">' +
          item.colors.map(function (color) { return '<i style="background:' + color + '"></i>'; }).join('') +
        '</span>' +
        '<span class="palette-name">' + esc(item.label) + '</span>' +
        '</button>';
    }).join('');

    var installLabel = installStandalone ? 'Установлено' : 'Установить на экран';
    var installDisabled = installStandalone ? ' disabled' : '';

    settingsView.innerHTML =
      '<div class="page-head">' +
        '<button type="button" class="back-btn" id="backBtn" aria-label="К расписанию">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20z"/></svg>' +
        '</button>' +
        '<div><h1>Настройки</h1><p>Подгруппы, тема, звонки и справочники</p></div>' +
      '</div>' +
      '<div class="settings">' +
        '<section class="settings-card">' +
          '<h2>Мои подгруппы</h2>' +
          '<p class="hint">Класс: ' + esc(cls ? classTitle(cls) : '—') + '. В режиме «Мои подгруппы» в расписании остаются только выбранные педагоги.</p>' +
          subgroupRows +
        '</section>' +
        '<section class="settings-card">' +
          '<h2>Отображение</h2>' +
          '<p class="hint">Можно временно показывать все группы, не меняя свои подгруппы.</p>' +
          '<div class="segmented">' +
            '<button type="button" data-mode="mine" class="' + (prefs.mode === 'mine' ? 'is-active' : '') + '">Мои подгруппы</button>' +
            '<button type="button" data-mode="all" class="' + (prefs.mode === 'all' ? 'is-active' : '') + '">Все группы</button>' +
          '</div>' +
        '</section>' +
        '<section class="settings-card">' +
          '<h2>Тема</h2>' +
          '<p class="hint">Оформление интерфейса сохраняется на устройстве и применяется сразу. «Жидкое стекло» — полупрозрачные слои с мягким размытием.</p>' +
          '<div class="palette-grid">' + themeButtons + '</div>' +
        '</section>' +
        '<section class="settings-card">' +
          '<h2>Установка</h2>' +
          '<p class="hint">Добавьте расписание на домашний экран. После установки приложение работает офлайн.</p>' +
          '<div class="section-actions">' +
            '<button type="button" class="btn primary" id="installBtn"' + installDisabled + '>' + installLabel + '</button>' +
            '<button type="button" class="btn ghost" id="installHelp">Инструкция</button>' +
          '</div>' +
        '</section>' +
        '<details class="settings-card collapsible">' +
          '<summary class="collapse-head">' +
            '<span class="collapse-title"><b>Звонки</b><small>' + callsList().length + ' уроков · начало и конец</small></span>' +
            '<svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg>' +
          '</summary>' +
          '<div class="collapse-body"><div class="calls">' + callsRows + '</div></div>' +
        '</details>' +
        '<details class="settings-card collapsible">' +
          '<summary class="collapse-head">' +
            '<span class="collapse-title"><b>Педагоги и кабинеты</b><small>' + teachersList().length + ' педагогов</small></span>' +
            '<svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/></svg>' +
          '</summary>' +
          '<div class="collapse-body"><div class="teacher-list">' + teacherRows + '</div></div>' +
        '</details>' +
        '<section class="settings-card">' +
          '<h2>О приложении</h2>' +
          '<div class="about-brand">' +
            '<img src="../www/assets/icon-180.png" alt="" width="64" height="64">' +
            '<div class="about">' +
              '<span><b>Расписание школы № 1788</b> — офлайн-планировщик</span>' +
              '<span>Авторы: Текунов Д. А., Цуканов М. И.</span>' +
              '<span>Данные расписания: schedule.json · версия ' + (data ? esc(data.version || '—') : '—') + '</span>' +
              '<span>Настройки хранятся только на этом устройстве.</span>' +
              '<span class="ver">Веб-версия · Material 3</span>' +
            '</div>' +
          '</div>' +
        '</section>' +
      '</div>';
  }

  /* ---------- Действия ---------- */
  function setClass(id) {
    if (!data) return;
    var cls = data.classes.find(function (c) { return c.id === id; });
    if (!cls || id === prefs.activeClass) return;
    prefs.activeClass = id;
    if (!prefs.subgroupsByClass[id]) prefs.subgroupsByClass[id] = {};
    savePrefs();
    ui.day = 'all';
    prefs.day = 'all';
    render();
    toast('Класс: ' + cls.name);
  }

  function setMode(mode) {
    prefs.mode = mode === 'all' ? 'all' : 'mine';
    savePrefs();
    render();
    toast(prefs.mode === 'all' ? 'Показаны все группы' : 'Показаны мои подгруппы');
  }

  function showInstallHelp() {
    var body = '<p class="dialog-text">Установка не требует магазина приложений. После добавления на домашний экран расписание открывается офлайн.</p>' +
      '<div class="step"><b>1</b><span><b>iPhone / iPad:</b> Safari → «Поделиться» → «На экран "Домой"» → «Добавить».</span></div>' +
      '<div class="step"><b>2</b><span><b>Android:</b> Chrome → меню ⋮ → «Установить приложение» или «Добавить на главный экран».</span></div>' +
      '<div class="step"><b>3</b><span><b>Компьютер:</b> иконка установки в адресной строке браузера.</span></div>' +
      '<div class="step"><b>4</b><span>Готово. Открывайте с домашнего экрана — интернет не обязателен.</span></div>';
    openModal({ title: 'Установка', subtitle: 'Домашний экран', body: body, actions: [{ label: 'Понятно', variant: 'primary' }] });
  }

  function runInstall() {
    if (installStandalone) return;
    if (deferredPrompt) {
      deferredPrompt.prompt();
      deferredPrompt.userChoice.then(function () {
        deferredPrompt = null;
        renderSettings();
      });
      return;
    }
    showInstallHelp();
  }

  function initInstall() {
    installStandalone = Boolean(
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      window.navigator.standalone
    );
    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      deferredPrompt = event;
    });
    window.addEventListener('appinstalled', function () {
      installStandalone = true;
      deferredPrompt = null;
      toast('Приложение установлено');
      renderSettings();
    });
  }

  /* ---------- События ---------- */
  function bindEvents() {
    classSelect.addEventListener('change', function () { setClass(classSelect.value); });

    modeBtn.addEventListener('click', function () {
      setMode(prefs.mode === 'all' ? 'mine' : 'all');
    });

    settingsBtn.addEventListener('click', function () {
      ui.view = ui.view === 'settings' ? 'schedule' : 'settings';
      render();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    dayTabs.addEventListener('click', function (event) {
      var tab = event.target.closest('[data-day]');
      if (!tab) return;
      ui.day = tab.dataset.day === 'all' ? 'all' : Number(tab.dataset.day);
      prefs.day = ui.day;
      savePrefs();
      renderSchedule();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    scheduleView.addEventListener('click', function (event) {
      var row = event.target.closest('[data-lesson]');
      if (row) {
        openLessonDetail(row.dataset.lesson);
        return;
      }
      var action = event.target.closest('[data-empty-action]');
      if (!action) return;
      var kind = action.dataset.emptyAction;
      if (kind === 'all') setMode('all');
      else if (kind === 'week') {
        ui.day = 'all';
        prefs.day = 'all';
        savePrefs();
        render();
      } else if (kind === 'settings') {
        ui.view = 'settings';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });

    settingsView.addEventListener('click', function (event) {
      if (event.target.closest('#backBtn')) {
        ui.view = 'schedule';
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      var modeTarget = event.target.closest('[data-mode]');
      if (modeTarget) { setMode(modeTarget.dataset.mode); return; }

      var themeTarget = event.target.closest('[data-theme-choice]');
      if (themeTarget) { setTheme(themeTarget.dataset.themeChoice); return; }

      if (event.target.closest('#installBtn')) { runInstall(); return; }
      if (event.target.closest('#installHelp')) { showInstallHelp(); return; }
    });

    settingsView.addEventListener('change', function (event) {
      var select = event.target.closest('[data-subgroup]');
      if (!select) return;
      var cls = activeClass();
      if (!cls || !groupsOf(cls)[select.dataset.subgroup]) return;
      subgroupsMap(cls)[select.dataset.subgroup] = select.value || null;
      savePrefs();
      toast('Подгруппа сохранена');
    });
  }

  /* ---------- Запуск ---------- */
  function init() {
    applyTheme(prefs.theme);
    initInstall();
    bindEvents();

    loadSchedule(false)
      .then(function () {
        render();
        checkVersion();
      })
      .catch(function () {
        renderHeader();
        ui.view = 'schedule';
        scheduleView.hidden = false;
        settingsView.hidden = true;
        weekEl.innerHTML = '<div class="empty"><h2>Не удалось загрузить расписание</h2>' +
          '<p>Проверьте интернет и обновите страницу. Если приложение уже открывалось, данные могут быть в офлайн-кэше.</p></div>';
        emptyState.hidden = true;
      });

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
      navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(function () {});
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
