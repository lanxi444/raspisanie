/* ============================================================
   Исходные данные 7 Л. Реальное расписание, без генератора.
   ============================================================ */
(function () {
  'use strict';

  const teachers = [
    { id: 'haydar',      short: 'Хайдар',      name: 'Хайдар Эльмира Джейхуновна',       subjects: 'математика, алгебра, геометрия',              room: '1.022' },
    { id: 'ponomarenko', short: 'Пономаренко', name: 'Пономаренко Камила Эргашевна',     subjects: 'математика, алгебра, геометрия',              room: '2.057' },
    { id: 'tsvetkov',    short: 'Цветков',     name: 'Цветков Олег Борисович',           subjects: 'математика, алгебра, геометрия',              room: '3.011' },
    { id: 'ivanova',     short: 'Иванова',     name: 'Иванова Наталья Ивановна',         subjects: 'литература, русский язык, английский язык',   room: '2.019' },
    { id: 'kost',        short: 'Костюкова',   name: 'Костюкова Ольга Анатольевна',      subjects: 'география',                                   room: '2.049' },
    { id: 'shiklin',     short: 'Шиклин',      name: 'Шиклин Владислав Викторович',      subjects: 'история',                                     room: '1.031' },
    { id: 'rzyanin',     short: 'Рзянин',      name: 'Рзянин Алексей Владимирович',      subjects: 'изобразительное искусство',                   room: '1.028' },
    { id: 'dorzhinova',  short: 'Доржинова',   name: 'Доржинова Алла Харитоновна',       subjects: 'английский язык',                             room: '2.053А' },
    { id: 'fedorova',    short: 'Федорова',    name: 'Федорова Анна Витальевна',         subjects: 'физика',                                      room: '3.046' },
    { id: 'elfimova',    short: 'Елфимова',    name: 'Елфимова Олеся Владимировна',      subjects: 'русский язык',                                room: '2.011' },
    { id: 'sall',        short: 'Салова',      name: 'Салова Лилия Юрьевна',             subjects: 'русский язык',                                room: '2.017' },
    { id: 'rodm',        short: 'Родопи',      name: 'Родопи Марк Владимирович',         subjects: 'музыка',                                      room: '' },
    { id: 'suvorov',     short: 'Суворов',     name: 'Суворов Евгений Анатольевич',      subjects: 'информатика, технология и робототехника',     room: '2.050' },
    { id: 'rozanova',    short: 'Розанова',    name: 'Розанова Кристина Изудиновна',     subjects: 'технология и робототехника',                  room: '1.024А' },
    { id: 'vasilenko',   short: 'Василенко',   name: 'Василенко Илья Николаевич',        subjects: 'технология и робототехника',                  room: '1.024Б' },
    { id: 'voloshina',   short: 'Волошина',    name: 'Волошина Екатерина Владимировна',  subjects: 'физическая культура',                         room: 'спортивный зал' },
    { id: 'kosenko',     short: 'Косенко',     name: 'Косенко Алексей Владимирович',     subjects: 'физическая культура',                         room: 'спортивный зал' },
    { id: 'homutov',     short: 'Хомутцов',    name: 'Хомутцов Дмитрий Юрьевич',         subjects: 'физическая культура',                         room: 'спортивный зал' },
    { id: 'shevel',      short: 'Шевель',      name: 'Шевель Александр Владимирович',    subjects: 'физическая культура',                         room: 'спортивный зал' },
    { id: 'vas_t_v',     short: 'Васильева',   name: 'Васильева Екатерина Валентиновна', subjects: 'проектно-исследовательская деятельность',     room: '3.053А' },
    { id: 'zhurina',     short: 'Журина',     name: 'Журина Софья Сергеевна',           subjects: 'биология',                                    room: '3.023' }
  ];

  const calls = [
    { slot: 1, start: '08:00', end: '08:40' },
    { slot: 2, start: '08:50', end: '09:30' },
    { slot: 3, start: '09:50', end: '10:30' },
    { slot: 4, start: '10:40', end: '11:20' },
    { slot: 5, start: '11:30', end: '12:10' },
    { slot: 6, start: '12:30', end: '13:10' },
    { slot: 7, start: '13:30', end: '14:10' },
    { slot: 8, start: '14:20', end: '15:00' },
    { slot: 9, start: '15:10', end: '15:50' },
    { slot: 10, start: '16:00', end: '16:40' }
  ];

  /* Подгруппы: ключ = id педагога, ведущего группу. */
  const groups = {
    fk: {
      title: 'Физическая культура',
      short: 'ФК',
      options: [
        { teacherId: 'voloshina', note: '' },
        { teacherId: 'kosenko', note: '' },
        { teacherId: 'homutov', note: '' },
        { teacherId: 'shevel', note: '' }
      ]
    },
    math: {
      title: 'Алгебра / Геометрия',
      short: 'Мат.',
      options: [
        { teacherId: 'haydar', note: '3-я группа' },
        { teacherId: 'ponomarenko', note: '1-я группа' },
        { teacherId: 'tsvetkov', note: '2-я группа' }
      ]
    },
    russian: {
      title: 'Русский язык',
      short: 'Рус.',
      options: [
        { teacherId: 'ivanova', note: '2-я группа' },
        { teacherId: 'elfimova', note: '1-я группа' },
        { teacherId: 'sall', note: '3-я группа' }
      ]
    },
    tech: {
      title: 'Технология / Робототехника',
      short: 'Техн.',
      options: [
        { teacherId: 'suvorov', note: '1-я часть класса' },
        { teacherId: 'rozanova', note: '2-я часть класса' },
        { teacherId: 'vasilenko', note: '3-я часть класса' }
      ]
    }
  };

  const subjects = [
    'Разговоры о важном', 'Алгебра', 'Геометрия', 'Литература', 'Русский язык',
    'Английский язык', 'География', 'История', 'Физика', 'Физическая культура',
    'Биология', 'Музыка', 'Изобразительное искусство', 'Вероятность и статистика',
    'Информатика', 'Технология / Робототехника', 'Проектная деятельность',
    'Практикум по русскому языку', 'Внеурочная деятельность: Россия — мои горизонты'
  ];

  function makeId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'l-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function teacherById(id) {
    return teachers.find(function (t) { return t.id === id; });
  }

  function lesson(day, slot, subject, teacherId, extra) {
    const t = teacherById(teacherId);
    const e = extra || {};
    return {
      id: makeId(),
      day: day,
      slot: slot,
      subject: subject,
      teacherId: teacherId,
      room: e.room !== undefined ? e.room : (t ? t.room : ''),
      group: e.group || null,
      note: e.note || ''
    };
  }

  /* Один урок на каждую подгруппу предмета. */
  function family(day, slot, subject, familyKey, note) {
    return groups[familyKey].options.map(function (opt) {
      return lesson(day, slot, subject, opt.teacherId, {
        group: { family: familyKey, key: opt.teacherId },
        note: note || ''
      });
    });
  }

  function buildLessons() {
    const out = [];
    function add(list) { list.forEach(function (l) { out.push(l); }); }

    /* Понедельник */
    add([
      lesson(0, 1, 'Разговоры о важном', 'haydar'),
      ...family(0, 2, 'Алгебра', 'math'),
      lesson(0, 3, 'Литература', 'ivanova'),
      lesson(0, 4, 'География', 'kost'),
      lesson(0, 5, 'История', 'shiklin'),
      lesson(0, 6, 'Изобразительное искусство', 'rzyanin')
    ]);

    /* Вторник */
    add([
      ...family(1, 1, 'Алгебра', 'math'),
      lesson(1, 2, 'Английский язык', 'dorzhinova'),
      lesson(1, 3, 'Физика', 'fedorova'),
      ...family(1, 4, 'Русский язык', 'russian'),
      lesson(1, 5, 'Вероятность и статистика', 'haydar'),
      ...family(1, 6, 'Технология / Робототехника', 'tech'),
      ...family(1, 7, 'Технология / Робототехника', 'tech')
    ]);

    /* Среда */
    add([
      lesson(2, 1, 'Биология', 'zhurina'),
      ...family(2, 2, 'Физическая культура', 'fk'),
      lesson(2, 3, 'Литература', 'ivanova'),
      ...family(2, 4, 'Русский язык', 'russian'),
      ...family(2, 5, 'Геометрия', 'math'),
      lesson(2, 6, 'География', 'kost')
    ]);

    /* Четверг */
    add([
      ...family(3, 1, 'Русский язык', 'russian'),
      lesson(3, 2, 'Английский язык', 'dorzhinova'),
      lesson(3, 3, 'История', 'shiklin'),
      ...family(3, 4, 'Физическая культура', 'fk'),
      lesson(3, 5, 'Музыка', 'rodm'),
      ...family(3, 6, 'Геометрия', 'math'),
      ...family(3, 7, 'Алгебра', 'math'),
      lesson(3, 8, 'Внеурочная деятельность: Россия — мои горизонты', 'haydar')
    ]);

    /* Пятница */
    add([
      lesson(4, 1, 'Физика', 'fedorova'),
      lesson(4, 2, 'Проектная деятельность', 'vas_t_v'),
      lesson(4, 3, 'Практикум по русскому языку', 'ivanova'),
      lesson(4, 4, 'Английский язык', 'dorzhinova'),
      lesson(4, 5, 'История', 'shiklin'),
      ...family(4, 6, 'Русский язык', 'russian'),
      lesson(4, 7, 'Информатика', 'suvorov')
    ]);

    return out;
  }

  window.SEED_DATA = {
    teachers: teachers,
    calls: calls,
    groups: groups,
    subjects: subjects,
    buildLessons: buildLessons,
    makeId: makeId,
    teacherById: teacherById
  };
})();
