/* ============================================================
   Расписание школы № 1788 — логика приложения
   ============================================================ */
(function () {
  'use strict';

  var SEED = window.SEED_DATA;
  var SCHOOL = window.SCHOOL_SCHEDULE || null;
  var STORAGE_KEY = 'raspisanie7l.v2';
  var LEGACY_KEY = 'raspisanie7l.v1';
  var SCHEMA_VERSION = 4;
  var DAYS = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница'];
  var DAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт'];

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

  var state;
  var ui = { view: 'schedule', day: TODAY };

  /* ---------- Утилиты ---------- */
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
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2800);
  }

  function getTeacher(id) {
    if (!id) return { id: '', short: '—', name: 'Педагог не указан', subjects: '', room: '' };
    return state.teachers.find(function (t) { return t.id === id; }) || {
      id: id, short: '—', name: 'Педагог не найден', subjects: '', room: ''
    };
  }

  /* ---------- Классы и подгруппы ---------- */
  function activeClass() {
    if (!state) return null;
    var list = state.classes || [];
    var found = list.find(function (c) { return c.id === state.activeClass; });
    return found || list[0] || null;
  }

  function groupsOf(cls) {
    var target = cls || activeClass();
    if (target && target.groups) return target.groups;
    if (!state || !state.classes || !state.classes.length) return SEED.groups || {};
    return {};
  }

  function subgroupsMap() {
    if (!state.settings.subgroupsByClass) state.settings.subgroupsByClass = {};
    var id = state.activeClass || '7-л';
    if (!state.settings.subgroupsByClass[id]) state.settings.subgroupsByClass[id] = {};
    return state.settings.subgroupsByClass[id];
  }

  function classTitle(cls) {
    if (!cls) return '';
    return cls.name + (cls.profile ? ' · ' + cls.profile : '');
  }

  function getCall(slot) {
    return state.calls.find(function (c) { return Number(c.slot) === Number(slot); }) || {
      slot: slot, start: '—', end: '—'
    };
  }

  function groupMeta(group) {
    if (!group) return null;
    var family = groupsOf()[group.family];
    if (!family) return null;
    var option = family.options.find(function (o) { return o.teacherId === group.key; }) || null;
    return { family: family, option: option, teacher: option ? getTeacher(option.teacherId) : null };
  }

  function groupSelectValue(group) {
    return group ? group.family + ':' + group.key : '';
  }

  function parseGroupValue(value) {
    if (!value) return null;
    var idx = value.indexOf(':');
    if (idx < 1) return null;
    var family = value.slice(0, idx);
    var key = value.slice(idx + 1);
    if (!groupsOf()[family]) return null;
    return { family: family, key: key };
  }

  function groupKey(group) {
    return group ? group.family + ':' + group.key : '';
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

  /* ---------- Хранилище ---------- */
  function defaultSettings() {
    return {
      subgroupsByClass: {},
      subgroups: {},
      mode: 'mine',
      onboarded: false,
      classChosen: false,
      palette: { id: 'mono', custom: '#8AB4F8' },
      notifications: { enabled: false }
    };
  }

  function normalizeGroups(rawGroups) {
    var out = {};
    if (!rawGroups || typeof rawGroups !== 'object') return out;
    Object.keys(rawGroups).forEach(function (family) {
      var g = rawGroups[family];
      if (!g || !Array.isArray(g.options)) return;
      var options = g.options.filter(function (o) {
        return o && typeof o.teacherId === 'string' && o.teacherId;
      }).map(function (o) {
        return { teacherId: o.teacherId, note: String(o.note || '') };
      });
      if (!options.length) return;
      out[String(family)] = {
        title: String(g.title || family),
        short: String(g.short || g.title || family),
        options: options
      };
    });
    return out;
  }

  function normalizeLesson(raw, seenIds, groups) {
    if (!raw || typeof raw !== 'object') return null;
    var day = Number(raw.day);
    var slot = Number(raw.slot);
    if (!(day >= 0 && day <= 4) || !(slot >= 1 && slot <= 10)) return null;
    var subject = String(raw.subject || '').trim();
    if (!subject) return null;
    var id = typeof raw.id === 'string' && raw.id ? raw.id : SEED.makeId();
    if (seenIds[id]) id = SEED.makeId();
    seenIds[id] = true;
    var group = null;
    if (raw.group && groups[raw.group.family] && raw.group.key &&
        groups[raw.group.family].options.some(function (o) { return o.teacherId === raw.group.key; })) {
      group = { family: String(raw.group.family), key: String(raw.group.key) };
    }
    return {
      id: id,
      day: day,
      slot: slot,
      subject: subject,
      teacherId: String(raw.teacherId || ''),
      room: String(raw.room || ''),
      group: group,
      note: String(raw.note || '')
    };
  }

  function normalizeClass(rawClass, seenIds) {
    var src = rawClass && typeof rawClass === 'object' ? rawClass : {};
    var groups = normalizeGroups(src.groups);
    var lessons = (Array.isArray(src.lessons) ? src.lessons : [])
      .map(function (l) { return normalizeLesson(l, seenIds, groups); })
      .filter(Boolean);
    var id = String(src.id || '');
    var name = String(src.name || '').trim();
    if (!id || !name) return null;
    return {
      id: id,
      name: name,
      grade: Number(src.grade) || 0,
      profile: String(src.profile || ''),
      groups: groups,
      lessons: lessons
    };
  }

  function seedState() {
    var settings = defaultSettings();
    var classes;
    var calls = clone(SEED.calls);
    var teachers = clone(SEED.teachers);
    var scheduleVersion = 1;

    if (SCHOOL && Array.isArray(SCHOOL.classes) && SCHOOL.classes.length) {
      var seen = {};
      classes = SCHOOL.classes.map(function (c) { return normalizeClass(c, seen); }).filter(Boolean);
      calls = Array.isArray(SCHOOL.calls) && SCHOOL.calls.length ? clone(SCHOOL.calls) : calls;
      teachers = Array.isArray(SCHOOL.teachers) && SCHOOL.teachers.length ? clone(SCHOOL.teachers) : teachers;
      scheduleVersion = Number(SCHOOL.version) || 1;
    }

    if (!classes || !classes.length) {
      classes = [{
        id: '7-л', name: '7 Л', grade: 7, profile: '',
        groups: normalizeGroups(clone(SEED.groups)),
        lessons: SEED.buildLessons().map(function (l) { return l; })
      }];
    }

    var active = classes.find(function (c) { return c.id === '7-л'; }) || classes[0];
    settings.subgroupsByClass[active.id] = active.id === '7-л'
      ? { fk: null, math: null, russian: null, tech: null }
      : {};
    settings.subgroups = settings.subgroupsByClass[active.id];

    return {
      version: SCHEMA_VERSION,
      scheduleVersion: scheduleVersion,
      activeClass: active.id,
      classes: classes,
      lessons: active.lessons,
      calls: calls,
      teachers: teachers,
      settings: settings,
      updatedAt: Date.now()
    };
  }

  function normalize(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};

    var teachers = Array.isArray(src.teachers) && src.teachers.length
      ? src.teachers.filter(function (t) { return t && t.id; }).map(function (t) {
          return {
            id: String(t.id),
            short: String(t.short || t.name || '—'),
            name: String(t.name || '—'),
            subjects: String(t.subjects || ''),
            room: String(t.room || ''),
            full: t.full !== false
          };
        })
      : clone(SEED.teachers);

    var calls = Array.isArray(src.calls) && src.calls.length
      ? src.calls.filter(function (c) { return c && c.slot; }).map(function (c) {
          return {
            slot: Number(c.slot),
            start: String(c.start || '08:00'),
            end: String(c.end || '08:40')
          };
        }).sort(function (a, b) { return a.slot - b.slot; })
      : clone(SEED.calls);

    var seen = {};
    var classes;
    if (Array.isArray(src.classes) && src.classes.length) {
      classes = src.classes.map(function (c) { return normalizeClass(c, seen); }).filter(Boolean);
    } else {
      var groups = normalizeGroups(src.groups || clone(SEED.groups));
      var lessons = (Array.isArray(src.lessons) ? src.lessons : [])
        .map(function (l) { return normalizeLesson(l, seen, groups); })
        .filter(Boolean);
      classes = [{
        id: '7-л', name: '7 Л', grade: 7, profile: '',
        groups: groups, lessons: lessons
      }];
    }
    if (!classes.length) classes = seedState().classes;

    var st = src.settings && typeof src.settings === 'object' ? src.settings : {};
    var subgroupsByClass = {};
    if (st.subgroupsByClass && typeof st.subgroupsByClass === 'object') {
      Object.keys(st.subgroupsByClass).forEach(function (classId) {
        var cls = classes.find(function (c) { return c.id === classId; });
        if (!cls) return;
        var rawMap = st.subgroupsByClass[classId] || {};
        var map = {};
        Object.keys(rawMap).forEach(function (family) {
          var value = rawMap[family];
          var group = cls.groups[family];
          if (group && typeof value === 'string' && group.options.some(function (o) { return o.teacherId === value; })) {
            map[family] = value;
          }
        });
        subgroupsByClass[classId] = map;
      });
    }

    var activeId = String(src.activeClass || '');
    var active = classes.find(function (c) { return c.id === activeId; }) ||
      classes.find(function (c) { return c.id === '7-л'; }) || classes[0];

    if (!subgroupsByClass[active.id]) {
      var legacy = {};
      if (st.subgroups && typeof st.subgroups === 'object') {
        Object.keys(st.subgroups).forEach(function (family) {
          var value = st.subgroups[family];
          var group = active.groups[family];
          if (group && typeof value === 'string' && group.options.some(function (o) { return o.teacherId === value; })) {
            legacy[family] = value;
          }
        });
      }
      subgroupsByClass[active.id] = legacy;
    }

    var paletteSrc = st.palette && typeof st.palette === 'object' ? st.palette : {};
    var paletteId = paletteSrc.id === 'custom' || (window.M3 && window.M3.themes[paletteSrc.id])
      ? paletteSrc.id
      : 'mono';
    var customColor = /^#[0-9a-fA-F]{6}$/.test(String(paletteSrc.custom || ''))
      ? String(paletteSrc.custom)
      : '#8AB4F8';
    var notifySrc = st.notifications && typeof st.notifications === 'object' ? st.notifications : {};

    return {
      version: SCHEMA_VERSION,
      scheduleVersion: Number(src.scheduleVersion) || 1,
      activeClass: active.id,
      classes: classes,
      lessons: active.lessons,
      calls: calls,
      teachers: teachers,
      settings: {
        subgroupsByClass: subgroupsByClass,
        subgroups: subgroupsByClass[active.id] || {},
        mode: st.mode === 'all' ? 'all' : 'mine',
        onboarded: Boolean(st.onboarded),
        classChosen: Boolean(st.classChosen),
        palette: { id: paletteId, custom: customColor },
        notifications: { enabled: Boolean(notifySrc.enabled) }
      },
      updatedAt: Number(src.updatedAt) || Date.now()
    };
  }


  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        /* Обновление со схемы 3: полное расписание школы, настройки сохраняем. */
        if (Number(parsed.version) < SCHEMA_VERSION && SCHOOL) {
          var fresh = seedState();
          var migrated = normalize({
            classes: fresh.classes,
            teachers: fresh.teachers,
            calls: fresh.calls,
            scheduleVersion: fresh.scheduleVersion,
            activeClass: '7-л',
            settings: parsed.settings
          });
          migrated.settings.onboarded = parsed.settings && parsed.settings.onboarded !== undefined
            ? Boolean(parsed.settings.onboarded)
            : migrated.settings.onboarded;
          return migrated;
        }
        return normalize(parsed);
      }

      /* Обновление с версии 1: сохраняем настройки, данные расписания берём новые. */
      var legacy = localStorage.getItem(LEGACY_KEY);
      if (legacy) {
        var old = JSON.parse(legacy);
        var fresh = seedState();
        if (old && old.settings) {
          var migrated = normalize({
            lessons: [],
            teachers: SEED.teachers,
            calls: SEED.calls,
            settings: old.settings
          });
          fresh.settings = migrated.settings;
        }
        try { localStorage.removeItem(LEGACY_KEY); } catch (e) {}
        return fresh;
      }
    } catch (e) {
      console.warn('Не удалось прочитать сохранённые данные', e);
    }
    return seedState();
  }

  function save() {
    state.updatedAt = Date.now();
    var cls = activeClass();
    if (cls) state.lessons = cls.lessons;
    if (state.settings.subgroupsByClass) state.settings.subgroups = subgroupsMap();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      if (window.RaspNotifications) window.RaspNotifications.refresh();
      if (window.RaspWidgets) window.RaspWidgets.refresh();
    } catch (e) {
      console.warn('Не удалось сохранить данные', e);
      toast('Не удалось сохранить данные на устройстве');
    }
  }

  /* ---------- Отображение расписания ---------- */
  function lessonVisible(lesson) {
    if (state.settings.mode === 'all') return true;
    if (!lesson.group) return true;
    var selected = subgroupsMap()[lesson.group.family];
    return !selected || selected === lesson.group.key;
  }

  function renderClassSelect() {
    if (!classSelect) return;
    var classes = state.classes || [];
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
        html += '<option value="' + esc(cls.id) + '"' + (cls.id === state.activeClass ? ' selected' : '') + '>' +
          esc(cls.name) + (cls.profile ? ' · ' + esc(cls.profile) : '') + '</option>';
      });
      html += '</optgroup>';
    });
    classSelect.innerHTML = html;
  }

  function renderHeader() {
    var all = state.settings.mode === 'all';
    modeBtn.textContent = all ? 'Все группы' : 'Мои подгруппы';
    modeBtn.classList.toggle('is-all', all);
    modeBtn.title = all ? 'Показать только мои подгруппы' : 'Показать все группы';
    var cls = activeClass();
    topSub.textContent = (cls ? classTitle(cls) : 'Школа № 1788') + ' · ' + dateLabel();
    renderClassSelect();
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

  function showEmpty(kind) {
    emptyState.hidden = false;
    weekEl.innerHTML = '';

    var icon = '<div class="empty-icon"><img src="assets/icons/calendar.svg" alt="" width="30" height="30"></div>';

    if (kind === 'base') {
      emptyState.innerHTML = icon +
        '<h2>Расписание пустое</h2>' +
        '<p>Загрузите резервную копию JSON или верните исходное расписание в настройках.</p>' +
        '<button type="button" class="btn primary" data-empty-action="settings">Открыть настройки</button>';
      return;
    }

    var title = ui.day === 'all' ? 'Нет уроков для показа' : 'В этот день уроков нет';
    var text = state.settings.mode === 'mine'
      ? 'В режиме «Мои подгруппы» часть уроков может быть скрыта. Покажите все группы или выберите другую подгруппу в настройках.'
      : 'Выберите другой день или вернитесь ко всей неделе.';
    var actions = '';
    if (state.settings.mode === 'mine') {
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
    var visible = state.lessons.filter(function (l) {
      return (ui.day === 'all' || l.day === ui.day) && lessonVisible(l);
    });
    var allVisible = state.lessons.filter(lessonVisible);

    renderDayTabs(allVisible);

    if (!state.lessons.length) {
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
      var key = lesson.slot + '|' + lesson.subject.toLowerCase();
      if (!dayMap.has(key)) dayMap.set(key, []);
      dayMap.get(key).push(lesson);
    });

    var html = '';
    byDay.forEach(function (dayMap, dayIndex) {
      if (ui.day !== 'all' && ui.day !== dayIndex) return;
      if (!dayMap.size) return;

      var cards = Array.from(dayMap.values())
        .map(function (lessons) {
          return { lessons: lessons, slot: lessons[0].slot, subject: lessons[0].subject };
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
            var meta = groupMeta(lesson.group);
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

      var count = dayMap.size && Array.from(dayMap.values()).reduce(function (sum, list) { return sum + list.length; }, 0);
      html += '<section class="day-block' + (dayIndex === TODAY ? ' is-today' : '') + '">' +
        '<header class="day-head"><h2>' + DAYS[dayIndex] + '</h2>' +
        '<span class="day-count">' + count + '</span></header>' +
        '<div class="lessons">' + cards + '</div></section>';
    });

    weekEl.innerHTML = html;
  }

  function render() {
    var wasSettings = ui.view === 'settings' && !settingsView.hidden;
    renderHeader();
    scheduleView.hidden = ui.view !== 'schedule';
    settingsView.hidden = ui.view !== 'settings';
    modeBtn.hidden = ui.view !== 'schedule';
    if (classSelect) classSelect.hidden = ui.view !== 'schedule' || (state.classes || []).length < 2;

    if (ui.view === 'settings') {
      var y = wasSettings ? window.scrollY : 0;
      renderSettings();
      if (wasSettings) {
        requestAnimationFrame(function () { window.scrollTo(0, y); });
      }
    } else {
      renderSchedule();
    }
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
    existing.forEach(function (node) { node.remove(); });

    var overlay = document.createElement('div');
    overlay.className = 'overlay';
    overlay.innerHTML =
      '<div class="sheet ' + (opts.wide ? 'sheet-wide' : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" tabindex="-1">' +
        '<header class="sheet-head">' +
          '<div><h2>' + esc(title) + '</h2>' + (subtitle ? '<p>' + esc(subtitle) + '</p>' : '') + '</div>' +
          (dismissible ? '<button type="button" class="icon-btn" data-close aria-label="Закрыть">' +
            '<img src="assets/icons/close.svg" alt="" width="16" height="16">' +
            '</button>' : '') +
        '</header>' +
        '<div class="sheet-body">' + body + '</div>' +
        (actions.length ? '<footer class="sheet-foot">' + actions.map(function (action, index) {
          return '<button type="button" class="btn ' + (action.variant || '') + '" data-act="' + index + '">' +
            (action.icon ? '<img class="btn-icon" src="' + esc(action.icon) + '" alt="">' : '') +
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

  function confirmModal(config) {
    openModal({
      title: config.title,
      body: '<p class="dialog-text">' + esc(config.text) + '</p>',
      actions: [
        { label: 'Отмена' },
        {
          label: config.confirmLabel || 'Подтвердить',
          variant: 'danger',
          onClick: function (close) {
            config.onConfirm();
            close();
          }
        }
      ]
    });
  }

  /* ---------- Просмотр / удаление урока ---------- */
  function openLessonDetail(id) {
    var lesson = state.lessons.find(function (l) { return l.id === id; });
    if (!lesson) return;
    var teacher = getTeacher(lesson.teacherId);
    var call = getCall(lesson.slot);
    var meta = groupMeta(lesson.group);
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
      body: body,
      actions: [
        {
          label: 'Удалить',
          variant: 'danger',
          icon: 'assets/icons/delete.svg',
          onClick: function (close) { close(); askDeleteLesson(lesson); }
        },
        {
          label: 'Изменить',
          variant: 'primary',
          icon: 'assets/icons/edit.svg',
          onClick: function (close) { close(); openLessonForm(lesson); }
        }
      ]
    });
  }

  function askDeleteLesson(lesson) {
    confirmModal({
      title: 'Удалить урок?',
      text: '«' + lesson.subject + '», ' + DAYS[lesson.day] + ', ' + lesson.slot + '-й урок. Действие нельзя отменить.',
      confirmLabel: 'Удалить',
      onConfirm: function () {
        state.lessons = state.lessons.filter(function (l) { return l.id !== lesson.id; });
        save();
        render();
        toast('Урок удалён');
      }
    });
  }

  /* ---------- Форма урока ---------- */
  function buildGroupOptions(selected) {
    var html = '<option value="">Без подгруппы (весь класс)</option>';
    var groups = groupsOf();
    Object.keys(groups).forEach(function (family) {
      var group = groups[family];
      html += '<optgroup label="' + esc(group.title) + '">';
      group.options.forEach(function (option) {
        var teacher = getTeacher(option.teacherId);
        var value = family + ':' + option.teacherId;
        html += '<option value="' + esc(value) + '"' + (value === selected ? ' selected' : '') + '>' +
          esc(teacher.short) + (option.note ? ' · ' + esc(option.note) : '') + '</option>';
      });
      html += '</optgroup>';
    });
    return html;
  }

  function validateLesson(data, ignoreId) {
    if (!data.subject) return 'Укажите название предмета.';
    if (data.subject.length > 80) return 'Название предмета слишком длинное.';
    if (!data.teacherId || !state.teachers.some(function (t) { return t.id === data.teacherId; })) {
      return 'Выберите педагога из справочника.';
    }
    if (!(data.day >= 0 && data.day <= 4)) return 'Выберите день недели.';
    if (!(data.slot >= 1 && data.slot <= 10)) return 'Выберите номер урока с 1 по 10.';
    if (data.room.length > 20) return 'Название кабинета слишком длинное.';

    var duplicate = state.lessons.some(function (l) {
      return l.id !== ignoreId &&
        l.day === data.day &&
        l.slot === data.slot &&
        l.subject.toLowerCase() === data.subject.toLowerCase() &&
        groupKey(l.group) === groupKey(data.group);
    });
    if (duplicate) return 'Такой урок уже стоит в это время. Проверьте день, номер урока и подгруппу.';
    return '';
  }

  function openLessonForm(lesson) {
    if (!lesson) return;
    var base = lesson;

    var dayOptions = DAYS.map(function (name, index) {
      return '<option value="' + index + '"' + (index === base.day ? ' selected' : '') + '>' + name + '</option>';
    }).join('');

    var slotOptions = state.calls.map(function (c) {
      return '<option value="' + c.slot + '"' + (Number(c.slot) === Number(base.slot) ? ' selected' : '') + '>' +
        c.slot + ' урок · ' + esc(c.start) + '–' + esc(c.end) + '</option>';
    }).join('');

    var teacherOptions = '<option value="">— выберите педагога —</option>' +
      state.teachers.map(function (t) {
        return '<option value="' + esc(t.id) + '"' + (t.id === base.teacherId ? ' selected' : '') + '>' +
          esc(t.name) + '</option>';
      }).join('');

    var body =
      '<form id="lessonForm" class="form" novalidate>' +
        '<div class="form-grid">' +
          '<div class="form-field"><label for="fDay">День</label><select class="select" id="fDay">' + dayOptions + '</select></div>' +
          '<div class="form-field"><label for="fSlot">Урок</label><select class="select" id="fSlot">' + slotOptions + '</select></div>' +
          '<div class="form-field full"><label for="fSubject">Предмет</label>' +
            '<input class="input" id="fSubject" list="subjectList" maxlength="80" autocomplete="off" placeholder="например, Алгебра" value="' + esc(base.subject) + '">' +
            '<datalist id="subjectList">' + SEED.subjects.map(function (s) { return '<option value="' + esc(s) + '"></option>'; }).join('') + '</datalist>' +
          '</div>' +
          '<div class="form-field full"><label for="fTeacher">Педагог</label><select class="select" id="fTeacher">' + teacherOptions + '</select></div>' +
          '<div class="form-field"><label for="fRoom">Кабинет</label>' +
            '<input class="input" id="fRoom" maxlength="30" placeholder="например, 2.019" value="' + esc(base.room) + '">' +
          '</div>' +
          '<div class="form-field"><label for="fGroup">Подгруппа</label><select class="select" id="fGroup">' + buildGroupOptions(groupSelectValue(base.group)) + '</select></div>' +
          '<div class="form-field full"><label for="fNote">Примечание</label>' +
            '<input class="input" id="fNote" maxlength="160" placeholder="необязательно" value="' + esc(base.note) + '">' +
          '</div>' +
        '</div>' +
        '<div class="form-error" id="formError" hidden></div>' +
      '</form>';

    openModal({
      title: 'Изменить урок',
      subtitle: 'Редактирование записи расписания',
      body: body,
      actions: [
        { label: 'Отмена' },
        {
          label: 'Сохранить',
          variant: 'primary',
          onClick: function (close, overlay) {
            var form = overlay.querySelector('#lessonForm');
            if (form) form.requestSubmit();
          }
        }
      ],
      onMount: function (close, overlay) {
        var form = overlay.querySelector('#lessonForm');
        var errorEl = overlay.querySelector('#formError');
        var fTeacher = overlay.querySelector('#fTeacher');
        var fRoom = overlay.querySelector('#fRoom');
        var fGroup = overlay.querySelector('#fGroup');
        var autoRoom = '';

        function fillRoom(force) {
          var teacher = state.teachers.find(function (t) { return t.id === fTeacher.value; });
          if (!teacher) return;
          if (force || !fRoom.value.trim() || fRoom.value === autoRoom) {
            fRoom.value = teacher.room || '';
            autoRoom = teacher.room || '';
          }
        }

        fGroup.addEventListener('change', function () {
          var group = parseGroupValue(fGroup.value);
          if (!group) return;
          fTeacher.value = group.key;
          fillRoom(true);
        });

        fTeacher.addEventListener('change', function () {
          var currentGroup = parseGroupValue(fGroup.value);
          if (currentGroup && currentGroup.key !== fTeacher.value) fGroup.value = '';
          fillRoom(false);
        });

        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var data = {
            day: Number(overlay.querySelector('#fDay').value),
            slot: Number(overlay.querySelector('#fSlot').value),
            subject: overlay.querySelector('#fSubject').value.trim(),
            teacherId: fTeacher.value,
            room: fRoom.value.trim(),
            group: parseGroupValue(fGroup.value),
            note: overlay.querySelector('#fNote').value.trim()
          };

          var error = validateLesson(data, lesson.id);
          if (error) {
            errorEl.hidden = false;
            errorEl.textContent = error;
            return;
          }

          Object.assign(lesson, data);
          save();
          if (ui.day !== 'all') ui.day = data.day;
          close();
          render();
          toast('Урок сохранён');
        });
      }
    });
  }

  /* ---------- Настройки ---------- */
  function renderSettings() {
    var settings = state.settings;
    var cls = activeClass();
    var mine = subgroupsMap();
    var groups = groupsOf(cls);

    var subgroupRows = Object.keys(groups).map(function (family) {
      var group = groups[family];
      var options = '<option value="">Все группы / не выбрано</option>' +
        group.options.map(function (option) {
          var teacher = getTeacher(option.teacherId);
          return '<option value="' + esc(option.teacherId) + '"' +
            (mine[family] === option.teacherId ? ' selected' : '') + '>' +
            esc(teacher.name) +
            (option.note ? ' · ' + esc(option.note) : '') + '</option>';
        }).join('');
      return '<div class="field-row"><label>' + esc(group.title) +
        '<span class="sub">Моя подгруппа</span></label>' +
        '<select class="select" data-subgroup="' + family + '">' + options + '</select></div>';
    }).join('');
    if (!subgroupRows) {
      subgroupRows = '<p class="hint">У класса «' + esc(cls ? cls.name : '') + '» нет деления на подгруппы в расписании.</p>';
    }

    var callsRows = state.calls.slice().sort(function (a, b) { return a.slot - b.slot; }).map(function (call) {
      return '<div class="call-row" data-call="' + call.slot + '">' +
        '<span class="num">' + call.slot + '</span>' +
        '<input type="time" value="' + esc(call.start) + '" data-field="start" aria-label="Начало ' + call.slot + ' урока">' +
        '<span class="dash">–</span>' +
        '<input type="time" value="' + esc(call.end) + '" data-field="end" aria-label="Конец ' + call.slot + ' урока">' +
        '</div>';
    }).join('');

    var teacherRows = state.teachers.map(function (teacher) {
      return '<button type="button" class="teacher-row" data-edit-teacher="' + esc(teacher.id) + '">' +
        '<span class="teacher-ava">' + esc(teacher.short.slice(0, 3)) + '</span>' +
        '<span class="teacher-meta"><span class="teacher-name">' + esc(teacher.name) + '</span>' +
        '<span class="teacher-sub">' + esc(teacher.subjects || (teacher.full === false ? 'ФИО сокращено в PDF' : '—')) + '</span></span>' +
        '<span class="teacher-room">' + (teacher.room ? esc(teacher.room) : '—') + '</span>' +
        '<span class="teacher-edit">›</span></button>';
    }).join('');

    var palette = settings.palette || { id: 'mono', custom: '#8AB4F8' };
    var paletteButtons = Object.keys(window.M3.themes).map(function (id) {
      var theme = window.M3.themes[id];
      return '<button type="button" class="palette' + (palette.id === id ? ' is-active' : '') +
        '" data-palette="' + id + '" aria-pressed="' + (palette.id === id ? 'true' : 'false') + '">' +
        '<span class="palette-swatches">' +
          '<i style="background:' + esc(theme.vars['--accent']) + '"></i>' +
          '<i style="background:' + esc(theme.vars['--primary-container']) + '"></i>' +
          '<i style="background:' + esc(theme.vars['--secondary']) + '"></i>' +
        '</span>' +
        '<span class="palette-name">' + esc(theme.label) + '</span>' +
        '</button>';
    }).join('');

    var customTheme = window.M3.custom(palette.custom);
    paletteButtons += '<button type="button" class="palette' + (palette.id === 'custom' ? ' is-active' : '') +
      '" data-palette="custom" aria-pressed="' + (palette.id === 'custom' ? 'true' : 'false') + '">' +
      '<span class="palette-swatches">' +
        '<i style="background:' + esc(customTheme.vars['--accent']) + '"></i>' +
        '<i style="background:' + esc(customTheme.vars['--primary-container']) + '"></i>' +
        '<i style="background:' + esc(customTheme.vars['--secondary']) + '"></i>' +
      '</span>' +
      '<span class="palette-name">Custom</span>' +
      '</button>';

    var notifyEnabled = Boolean(settings.notifications && settings.notifications.enabled);
    var notifyStatus = window.RaspNotifications
      ? window.RaspNotifications.status()
      : { native: false, permission: 'unsupported', webSupported: false };
    var notifySupported = notifyStatus.native || notifyStatus.webSupported;
    var notifyPermission = notifyStatus.native
      ? (notifyEnabled ? 'APK · уведомления работают в фоне' : 'APK · разрешение запросим при включении')
      : notifyStatus.permission === 'denied'
        ? 'Разрешение заблокировано в системе'
        : notifyStatus.permission === 'granted'
          ? 'Разрешение получено'
          : 'Разрешение запросим при включении';

    settingsView.innerHTML =
      '<div class="page-head">' +
        '<button type="button" class="back-btn" id="backBtn" aria-label="К расписанию">' +
          '<img src="assets/icons/arrow-back.svg" alt="" width="19" height="19">' +
        '</button>' +
        '<div><h1>Настройки</h1><p>Подгруппы, палитра, звонки и справочники</p></div>' +
      '</div>' +
      '<div class="settings">' +
        '<section class="settings-card">' +
          '<h2>Мои подгруппы</h2>' +
          '<p class="hint">Класс: ' + esc(cls ? classTitle(cls) : '—') + '. В режиме «Мои подгруппы» в расписании остаются только выбранные педагоги.</p>' +
          subgroupRows +
          '<div class="section-actions">' +
            '<button type="button" class="btn ghost" id="showGroupsBtn">Показать все подгруппы</button>' +
            '<button type="button" class="btn ghost" id="onboardBtn">Мастер выбора</button>' +
          '</div>' +
        '</section>' +
        '<section class="settings-card">' +
          '<h2>Отображение</h2>' +
          '<p class="hint">Можно временно показывать все группы, не меняя свои подгруппы.</p>' +
          '<div class="segmented">' +
            '<button type="button" data-mode="mine" class="' + (settings.mode === 'mine' ? 'is-active' : '') + '">Мои подгруппы</button>' +
            '<button type="button" data-mode="all" class="' + (settings.mode === 'all' ? 'is-active' : '') + '">Все группы</button>' +
          '</div>' +
        '</section>' +
        '<section class="settings-card">' +
          '<h2>Уведомления</h2>' +
          '<p class="hint">За 10 минут до урока, в начале урока и на больших переменах. Учитываются только выбранные подгруппы — по чужим группам уведомления не приходят.</p>' +
          '<div class="notify-row">' +
            '<img class="notify-icon" src="assets/icons/notifications.svg" alt="" width="36" height="36">' +
            '<div class="notify-state"><b>' + (notifyEnabled ? 'Включены' : 'Выключены') + '</b>' +
              '<small>' + esc(notifyPermission) + '</small></div>' +
            '<button type="button" class="btn ' + (notifyEnabled ? 'ghost' : 'primary') + '" id="notifyToggle"' +
              (!notifySupported ? ' disabled' : '') + '>' + (notifyEnabled ? 'Выключить' : 'Включить') + '</button>' +
          '</div>' +
          '<div class="section-actions"><button type="button" class="btn ghost" id="notifyTest"' +
            (!notifyEnabled ? ' disabled' : '') + '>Проверить уведомление</button></div>' +
          '<p class="note watch-note">Желательно иметь смарт-часы: уведомления удобно читать на ходу, не доставая телефон.</p>' +
        '</section>' +
        '<section class="settings-card">' +
          '<h2>Палитра</h2>' +
          '<p class="hint">Тёмная тема. Выбор палитры сохраняется на устройстве и применяется сразу.</p>' +
          '<div class="palette-grid">' + paletteButtons + '</div>' +
          '<div class="custom-color">' +
            '<label for="customColor">Свой акцент</label>' +
            '<input type="color" id="customColor" value="' + esc(palette.custom) + '" aria-label="Свой акцентный цвет">' +
            '<span class="palette-hex" id="customHex">' + esc(palette.custom.toUpperCase()) + '</span>' +
          '</div>' +
        '</section>' +
        '<details class="settings-card collapsible">' +
          '<summary class="collapse-head">' +
            '<span class="collapse-title"><b>Звонки</b><small>' + state.calls.length + ' уроков · начало и конец</small></span>' +
            '<img class="chevron" src="assets/icons/chevron-down.svg" alt="" width="20" height="20">' +
          '</summary>' +
          '<div class="collapse-body">' +
            '<p class="hint">Время начала и окончания уроков. Начало должно быть раньше конца.</p>' +
            '<div class="calls">' + callsRows + '</div>' +
            '<div class="section-actions"><button type="button" class="btn primary" id="saveCallsBtn">Сохранить звонки</button></div>' +
          '</div>' +
        '</details>' +
        '<details class="settings-card collapsible">' +
          '<summary class="collapse-head">' +
            '<span class="collapse-title"><b>Педагоги и кабинеты</b><small>' + state.teachers.length + ' педагогов</small></span>' +
            '<img class="chevron" src="assets/icons/chevron-down.svg" alt="" width="20" height="20">' +
          '</summary>' +
          '<div class="collapse-body">' +
            '<p class="hint">Нажмите на педагога, чтобы изменить ФИО, предметы или кабинет.</p>' +
            '<div class="teacher-list">' + teacherRows + '</div>' +
          '</div>' +
        '</details>' +
        '<section class="settings-card">' +
          '<h2>Данные</h2>' +
          '<p class="hint">Резервная копия в JSON и перенос расписания на другое устройство.</p>' +
          '<div class="section-actions">' +
            '<button type="button" class="btn" id="exportBtn"><img class="btn-icon" src="assets/icons/download.svg" alt="" width="16" height="16">Экспорт JSON</button>' +
            '<button type="button" class="btn" id="importBtn"><img class="btn-icon" src="assets/icons/upload.svg" alt="" width="16" height="16">Импорт JSON</button>' +
          '</div>' +
          '<div class="section-actions">' +
            '<button type="button" class="btn danger" id="resetBtn">Сбросить к исходному</button>' +
            '<button type="button" class="btn danger" id="clearBtn">Удалить все уроки</button>' +
          '</div>' +
        '</section>' +
        '<section class="settings-card">' +
          '<h2 class="with-icon"><img src="assets/icons/info.svg" alt="" width="16" height="16"><span>О приложении</span></h2>' +
          '<div class="about-brand">' +
            '<img src="assets/icon-180.png" alt="Иконка Расписание школы № 1788" width="64" height="64">' +
            '<div class="about">' +
              '<span><b>Расписание школы № 1788</b> — офлайн-планировщик</span>' +
              '<span>Авторы: Текунов Д. А., Цуканов М. И.</span>' +
              '<span>55 классов корпуса 8А: 5–11 классы и профили.</span>' +
              '<span>Данные хранятся только на этом устройстве.</span>' +
              '<span>Виджеты: «Следующий урок» и «Расписание на сегодня».</span>' +
              '<span class="ver">Версия 1.4.2 · Expressive</span>' +
            '</div>' +
          '</div>' +
        '</section>' +
      '</div>';
  }

  function setMode(mode) {
    state.settings.mode = mode === 'all' ? 'all' : 'mine';
    save();
    render();
    toast(state.settings.mode === 'all' ? 'Показаны все группы' : 'Показаны мои подгруппы');
  }

  function toggleNotifications() {
    if (!state.settings.notifications) state.settings.notifications = { enabled: false };
    var notifier = window.RaspNotifications;

    if (state.settings.notifications.enabled) {
      state.settings.notifications.enabled = false;
      save();
      render();
      toast('Уведомления выключены');
      return;
    }

    if (!notifier) {
      toast('Уведомления не поддерживаются на этом устройстве');
      return;
    }

    notifier.requestPermission().then(function (allowed) {
      if (!allowed) {
        toast('Разрешите уведомления в настройках устройства');
        return;
      }
      state.settings.notifications.enabled = true;
      save();
      render();
      toast('Уведомления включены');
    });
  }

  function testNotifications() {
    var notifier = window.RaspNotifications;
    if (!notifier) {
      toast('Уведомления не поддерживаются на этом устройстве');
      return;
    }
    notifier.test().then(function (sent) {
      toast(sent ? 'Проверочное уведомление отправлено' : 'Не удалось отправить уведомление');
    });
  }

  function applyPalette() {
    if (window.M3) window.M3.apply(state.settings.palette);
  }

  function setPalette(id) {
    if (id !== 'custom' && !window.M3.themes[id]) return;
    state.settings.palette.id = id;
    save();
    applyPalette();
    render();
    toast('Палитра: ' + (id === 'custom' ? 'Custom' : window.M3.themes[id].label));
  }

  function updateCustomColor(hex, persist) {
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return;
    state.settings.palette.custom = hex;
    state.settings.palette.id = 'custom';
    applyPalette();

    var hexEl = settingsView.querySelector('#customHex');
    if (hexEl) hexEl.textContent = hex.toUpperCase();

    var customBtn = settingsView.querySelector('[data-palette="custom"]');
    if (customBtn) {
      customBtn.classList.add('is-active');
      customBtn.setAttribute('aria-pressed', 'true');
      var vars = window.M3.custom(hex).vars;
      var swatches = customBtn.querySelectorAll('.palette-swatches i');
      if (swatches[0]) swatches[0].style.background = vars['--accent'];
      if (swatches[1]) swatches[1].style.background = vars['--primary-container'];
      if (swatches[2]) swatches[2].style.background = vars['--secondary'];
    }
    settingsView.querySelectorAll('[data-palette]').forEach(function (button) {
      if (button !== customBtn) {
        button.classList.remove('is-active');
        button.setAttribute('aria-pressed', 'false');
      }
    });

    if (persist) save();
  }

  function saveCalls() {
    var valid = true;
    var next = state.calls.map(function (call) {
      var row = settingsView.querySelector('[data-call="' + call.slot + '"]');
      if (!row) return call;
      var startInput = row.querySelector('[data-field="start"]');
      var endInput = row.querySelector('[data-field="end"]');
      var start = startInput.value;
      var end = endInput.value;
      var ok = Boolean(start && end && start < end);
      startInput.classList.toggle('invalid', !ok);
      endInput.classList.toggle('invalid', !ok);
      if (!ok) valid = false;
      return Object.assign({}, call, { start: start, end: end });
    });

    if (!valid) {
      toast('Проверьте звонки: начало должно быть раньше конца');
      return;
    }

    state.calls = next;
    save();
    render();
    toast('Звонки сохранены');
  }

  function openGroupsDirectory() {
    var groups = groupsOf();
    var body = Object.keys(groups).map(function (family) {
      var group = groups[family];
      var rows = group.options.map(function (option) {
        var teacher = getTeacher(option.teacherId);
        return '<div class="dir-row"><span class="n">' + esc(teacher.name) + '</span>' +
          (option.note ? '<span class="tag">' + esc(option.note) + '</span>' : '') +
          '<span class="r">' + roomLabel(teacher.room) + '</span></div>';
      }).join('');
      return '<div class="dir-group"><h3>' + esc(group.title) + '</h3>' + rows + '</div>';
    }).join('');
    if (!body) body = '<p class="hint">У этого класса нет подгрупп.</p>';

    openModal({
      title: 'Все подгруппы',
      subtitle: classTitle(activeClass()) + ' · педагоги и кабинеты',
      body: body,
      wide: true
    });
  }

  function openTeacherForm(id) {
    var teacher = state.teachers.find(function (t) { return t.id === id; });
    if (!teacher) return;

    var body = '<form id="teacherForm" class="form" novalidate>' +
      '<div class="form-grid">' +
        '<div class="form-field"><label for="tShort">Сокращение</label>' +
          '<input class="input" id="tShort" maxlength="20" value="' + esc(teacher.short) + '"></div>' +
        '<div class="form-field"><label for="tRoom">Кабинет</label>' +
          '<input class="input" id="tRoom" maxlength="20" value="' + esc(teacher.room) + '" placeholder="например, 2.019"></div>' +
        '<div class="form-field full"><label for="tName">ФИО</label>' +
          '<input class="input" id="tName" maxlength="100" value="' + esc(teacher.name) + '"></div>' +
        '<div class="form-field full"><label for="tSubjects">Предметы</label>' +
          '<input class="input" id="tSubjects" maxlength="120" value="' + esc(teacher.subjects) + '"></div>' +
      '</div>' +
      '<div class="form-error" id="teacherError" hidden></div>' +
      '</form>';

    openModal({
      title: 'Педагог',
      subtitle: 'Справочник учителей и кабинетов',
      body: body,
      actions: [
        { label: 'Отмена' },
        {
          label: 'Сохранить',
          variant: 'primary',
          onClick: function (close, overlay) {
            var form = overlay.querySelector('#teacherForm');
            if (form) form.requestSubmit();
          }
        }
      ],
      onMount: function (close, overlay) {
        var form = overlay.querySelector('#teacherForm');
        var errorEl = overlay.querySelector('#teacherError');

        form.addEventListener('submit', function (event) {
          event.preventDefault();
          var short = overlay.querySelector('#tShort').value.trim();
          var name = overlay.querySelector('#tName').value.trim();
          var room = overlay.querySelector('#tRoom').value.trim();
          var subjects = overlay.querySelector('#tSubjects').value.trim();

          if (!short || !name) {
            errorEl.hidden = false;
            errorEl.textContent = 'Заполните сокращение и ФИО педагога.';
            return;
          }
          if (room.length > 20) {
            errorEl.hidden = false;
            errorEl.textContent = 'Название кабинета слишком длинное.';
            return;
          }

          var oldRoom = teacher.room;
          teacher.short = short;
          teacher.name = name;
          teacher.room = room;
          teacher.subjects = subjects;

          if (room !== oldRoom) {
            state.lessons.forEach(function (lesson) {
              if (lesson.teacherId === teacher.id && (!lesson.room || lesson.room === oldRoom)) {
                lesson.room = room;
              }
            });
          }

          save();
          close();
          render();
          toast('Педагог обновлён');
        });
      }
    });
  }

  /* ---------- Экспорт / импорт ---------- */
  function downloadJson(json) {
    try {
      var blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = 'raspisanie-1788-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
      toast('Файл сформирован');
    } catch (e) {
      toast('Не удалось скачать файл, используйте копирование');
    }
  }

  function openExport() {
    var json;
    try {
      json = JSON.stringify(state, null, 2);
    } catch (e) {
      toast('Не удалось подготовить данные');
      return;
    }

    var body = '<p class="dialog-text">Файл содержит уроки, звонки, педагогов и настройки подгрупп. Сохраните его как резервную копию.</p>' +
      '<textarea class="code-box" id="exportJson" readonly>' + esc(json) + '</textarea>' +
      '<p class="note">В APK скачивание может быть недоступно — тогда нажмите «Копировать» и сохраните текст вручную.</p>';

    openModal({
      title: 'Экспорт JSON',
      subtitle: 'Резервная копия',
      body: body,
      wide: true,
      actions: [
        {
          label: 'Копировать',
          onClick: function () {
            function done() { toast('JSON скопирован'); }
            function fallback() {
              var area = document.getElementById('exportJson');
              if (!area) return;
              area.focus();
              area.select();
              try { document.execCommand('copy'); done(); }
              catch (e) { toast('Скопируйте текст вручную'); }
            }
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(json).then(done).catch(fallback);
            } else {
              fallback();
            }
          }
        },
        { label: 'Скачать', variant: 'primary', onClick: function () { downloadJson(json); } }
      ]
    });
  }

  function openImport() {
    var body = '<p class="dialog-text">Выберите JSON-файл или вставьте текст. <b>Текущие данные будут заменены.</b></p>' +
      '<div class="field-row" style="border-top:0;padding-top:0">' +
        '<label class="btn file-btn">Выбрать файл<input type="file" id="importFile" accept=".json,application/json"></label>' +
        '<span class="note" style="margin:0">до 2 МБ</span>' +
      '</div>' +
      '<textarea class="code-box" id="importJson" placeholder="{\n  &quot;lessons&quot;: [ ... ]\n}"></textarea>' +
      '<div class="form-error" id="importError" hidden></div>';

    openModal({
      title: 'Импорт JSON',
      subtitle: 'Замена текущих данных',
      body: body,
      wide: true,
      actions: [
        { label: 'Отмена' },
        {
          label: 'Импортировать',
          variant: 'primary',
          onClick: function (close, overlay) {
            var errorEl = overlay.querySelector('#importError');
            var text = overlay.querySelector('#importJson').value.trim();
            try {
              if (!text) throw new Error('Вставьте JSON или выберите файл.');
              var parsed = JSON.parse(text);
              if (!parsed || !Array.isArray(parsed.lessons)) {
                throw new Error('В файле нет массива «lessons».');
              }
              var next = normalize(parsed);
              if (!next.teachers.length) next.teachers = clone(SEED.teachers);
              if (!next.calls.length) next.calls = clone(SEED.calls);
              state = next;
              state.settings.onboarded = true;
              applyPalette();
              save();
              close();
              ui.day = 'all';
              render();
              toast('Данные импортированы');
            } catch (e) {
              errorEl.hidden = false;
              errorEl.textContent = 'Не удалось импортировать: ' + e.message;
            }
          }
        }
      ],
      onMount: function (close, overlay) {
        var fileInput = overlay.querySelector('#importFile');
        var area = overlay.querySelector('#importJson');
        fileInput.addEventListener('change', function () {
          var file = fileInput.files && fileInput.files[0];
          if (!file) return;
          var reader = new FileReader();
          reader.onload = function () {
            area.value = String(reader.result || '');
            area.focus();
          };
          reader.onerror = function () { toast('Не удалось прочитать файл'); };
          reader.readAsText(file);
        });
      }
    });
  }

  function askReset() {
    confirmModal({
      title: 'Сбросить всё?',
      text: 'Уроки, звонки, педагоги и настройки вернутся к исходному расписанию школы. Текущие изменения будут потеряны.',
      confirmLabel: 'Сбросить',
      onConfirm: function () {
        state = seedState();
        applyPalette();
        save();
        ui.day = TODAY;
        render();
        toast('Данные сброшены к исходному расписанию');
      }
    });
  }

  function askClear() {
    var cls = activeClass();
    confirmModal({
      title: 'Удалить уроки класса?',
      text: 'Расписание класса «' + (cls ? cls.name : '') + '» станет пустым. Педагоги, звонки и настройки подгрупп сохранятся. Это действие нельзя отменить.',
      confirmLabel: 'Удалить',
      onConfirm: function () {
        var target = activeClass();
        if (target) {
          target.lessons.length = 0;
          state.lessons = target.lessons;
        } else {
          state.lessons = [];
        }
        save();
        ui.view = 'schedule';
        ui.day = 'all';
        render();
        toast('Уроки класса удалены');
      }
    });
  }

  /* ---------- Выбор класса при первом запуске ---------- */
  function openClassChooser(thenOnboard) {
    var classes = state.classes || [];
    if (!classes.length) {
      state.settings.classChosen = true;
      save();
      if (thenOnboard) openOnboarding();
      return;
    }

    var byGrade = {};
    classes.forEach(function (cls) {
      var grade = cls.grade || 0;
      if (!byGrade[grade]) byGrade[grade] = [];
      byGrade[grade].push(cls);
    });

    var html = '<div class="class-picker">' +
      '<p class="onboard-lead">Сначала выбери свой класс. Потом можно будет выбрать подгруппы. Класс в любой момент меняется в шапке.</p>';
    Object.keys(byGrade).sort(function (a, b) { return Number(a) - Number(b); }).forEach(function (grade) {
      var items = byGrade[grade].map(function (cls) {
        return '<button type="button" class="class-pick" data-choose-class="' + esc(cls.id) + '">' +
          '<b>' + esc(cls.name) + '</b>' +
          (cls.profile ? '<small>' + esc(cls.profile) + '</small>' : '') +
          '</button>';
      }).join('');
      html += '<section class="class-grade"><h3>' + (Number(grade) ? grade + ' класс' : 'Отдельные группы') + '</h3>' +
        '<div class="class-grid">' + items + '</div></section>';
    });
    html += '</div>';

    openModal({
      title: 'Выберите класс',
      subtitle: 'Школа № 1788 · корпус 8А',
      body: html,
      wide: true,
      dismissible: false,
      onMount: function (close, overlay) {
        overlay.querySelectorAll('[data-choose-class]').forEach(function (button) {
          button.addEventListener('click', function () {
            setClass(button.dataset.chooseClass);
            state.settings.classChosen = true;
            save();
            close();
            if (thenOnboard) setTimeout(function () { openOnboarding(); }, 240);
          });
        });
      }
    });
  }

  /* ---------- Мастер подгрупп ---------- */
  function openOnboarding() {
    var groups = groupsOf();
    var mine = subgroupsMap();
    if (!Object.keys(groups).length) {
      state.settings.onboarded = true;
      save();
      toast('У этого класса нет подгрупп');
      return;
    }

    var blocks = Object.keys(groups).map(function (family) {
      var group = groups[family];
      var none = '<label class="opt"><input type="radio" name="ob-' + family + '" value=""' +
        (!mine[family] ? ' checked' : '') + '>' +
        '<span class="opt-body"><span class="opt-short">Не выбрано</span>' +
        '<span class="opt-full">Показывать все группы этого предмета</span>' +
        '<span class="opt-room">все</span></span></label>';

      var options = group.options.map(function (option) {
        var teacher = getTeacher(option.teacherId);
        var full = teacher.name + (teacher.subjects ? ' · ' + teacher.subjects : '');
        return '<label class="opt"><input type="radio" name="ob-' + family + '" value="' + esc(option.teacherId) + '"' +
          (mine[family] === option.teacherId ? ' checked' : '') + '>' +
          '<span class="opt-body"><span class="opt-short">' + esc(teacher.name) +
          (option.note ? ' · ' + esc(option.note) : '') + '</span>' +
          '<span class="opt-full">' + esc(full) + '</span>' +
          '<span class="opt-room">' + (teacher.room ? roomLabel(teacher.room) : '') + '</span>' +
          '</span></label>';
      }).join('');

      return '<div class="onboard-block"><h3>' + esc(group.title) +
        ' <span>' + group.options.length + ' варианта</span></h3>' +
        '<div class="opts">' + none + options + '</div></div>';
    }).join('');

    var body = '<div class="onboard" id="onboard">' +
      '<p class="onboard-lead">Класс: ' + esc(classTitle(activeClass())) + '. Выберите свои подгруппы — в расписании будут показываться только ваши педагоги. Это можно изменить в любой момент.</p>' +
      blocks +
      '<div class="onboard-tools"><button type="button" class="btn ghost" id="expandOnboard">Показать все подгруппы</button></div>' +
      '</div>';

    openModal({
      title: 'Ваши подгруппы',
      subtitle: 'Быстрый мастер · ' + Object.keys(groups).length + ' предметов',
      body: body,
      wide: true,
      dismissible: false,
      actions: [
        {
          label: 'Пропустить',
          onClick: function (close) {
            state.settings.onboarded = true;
            save();
            close();
            toast('Подгруппы можно выбрать в настройках');
          }
        },
        {
          label: 'Сохранить',
          variant: 'primary',
          onClick: function (close, overlay) {
            var map = subgroupsMap();
            Object.keys(groups).forEach(function (family) {
              var checked = overlay.querySelector('input[name="ob-' + family + '"]:checked');
              map[family] = checked && checked.value ? checked.value : null;
            });
            state.settings.onboarded = true;
            save();
            close();
            render();
            toast('Подгруппы сохранены');
          }
        }
      ],
      onMount: function (close, overlay) {
        var panel = overlay.querySelector('#onboard');
        var expand = overlay.querySelector('#expandOnboard');
        expand.addEventListener('click', function () {
          panel.classList.toggle('expanded');
          expand.textContent = panel.classList.contains('expanded')
            ? 'Скрыть полные названия'
            : 'Показать все подгруппы';
        });
      }
    });
  }

  /* ---------- События ---------- */
  function setClass(id) {
    var cls = (state.classes || []).find(function (c) { return c.id === id; });
    if (!cls || id === state.activeClass) return;
    state.activeClass = id;
    state.lessons = cls.lessons;
    if (!state.settings.subgroupsByClass[id]) state.settings.subgroupsByClass[id] = {};
    state.settings.subgroups = state.settings.subgroupsByClass[id];
    save();
    ui.day = 'all';
    render();
    toast('Класс: ' + cls.name);
  }

  function bindEvents() {
    if (classSelect) {
      classSelect.addEventListener('change', function () { setClass(classSelect.value); });
    }

    modeBtn.addEventListener('click', function () {
      setMode(state.settings.mode === 'all' ? 'mine' : 'all');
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
      else if (kind === 'week') { ui.day = 'all'; render(); }
      else if (kind === 'settings') {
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

      var paletteTarget = event.target.closest('[data-palette]');
      if (paletteTarget) { setPalette(paletteTarget.dataset.palette); return; }

      if (event.target.closest('#notifyToggle')) { toggleNotifications(); return; }
      if (event.target.closest('#notifyTest')) { testNotifications(); return; }
      if (event.target.closest('#saveCallsBtn')) { saveCalls(); return; }
      if (event.target.closest('#showGroupsBtn')) { openGroupsDirectory(); return; }
      if (event.target.closest('#onboardBtn')) { openOnboarding(); return; }
      if (event.target.closest('#exportBtn')) { openExport(); return; }
      if (event.target.closest('#importBtn')) { openImport(); return; }
      if (event.target.closest('#resetBtn')) { askReset(); return; }
      if (event.target.closest('#clearBtn')) { askClear(); return; }

      var teacherRow = event.target.closest('[data-edit-teacher]');
      if (teacherRow) openTeacherForm(teacherRow.dataset.editTeacher);
    });

    settingsView.addEventListener('change', function (event) {
      if (event.target.id === 'customColor') {
        updateCustomColor(event.target.value, true);
        toast('Свой акцент сохранён');
        return;
      }
      var select = event.target.closest('[data-subgroup]');
      if (!select) return;
      var family = select.dataset.subgroup;
      if (!groupsOf()[family]) return;
      subgroupsMap()[family] = select.value || null;
      save();
      toast('Подгруппа сохранена');
    });

    settingsView.addEventListener('input', function (event) {
      if (event.target.id === 'customColor') updateCustomColor(event.target.value, false);
    });
  }

  function checkScheduleUpdate() {
    if (typeof fetch !== 'function') return;
    fetch('updates/version.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (ver) {
        var remoteVersion = ver ? Number(ver.scheduleVersion) : 0;
        if (!remoteVersion || remoteVersion <= Number(state.scheduleVersion || 0)) return null;
        return fetch('updates/schedule.json', { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (remote) {
            if (!remote || !Array.isArray(remote.classes) || !remote.classes.length) return;
            var prevClass = state.activeClass;
            var next = normalize({
              classes: remote.classes,
              teachers: remote.teachers,
              calls: remote.calls,
              scheduleVersion: remote.version,
              settings: state.settings
            });
            next.activeClass = next.classes.some(function (c) { return c.id === prevClass; })
              ? prevClass : next.classes[0].id;
            var cls = next.classes.find(function (c) { return c.id === next.activeClass; });
            next.lessons = cls ? cls.lessons : [];
            next.settings.subgroups = next.settings.subgroupsByClass[next.activeClass] || {};
            state = next;
            save();
            render();
            toast('Расписание обновлено до версии ' + remoteVersion);
          });
      })
      .catch(function () { /* офлайн — работаем с встроенным расписанием */ });
  }

  function init() {
    state = loadState();
    applyPalette();
    save();
    bindEvents();
    render();
    if (window.RaspNotifications) window.RaspNotifications.init();
    if (window.RaspWidgets) window.RaspWidgets.refreshNow();
    if (!state.settings.classChosen) {
      setTimeout(function () { openClassChooser(true); }, 300);
    } else if (!state.settings.onboarded) {
      setTimeout(function () { openOnboarding(); }, 380);
    }
    setTimeout(checkScheduleUpdate, 900);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

