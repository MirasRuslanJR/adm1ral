// Сборка презентации Toqta: node build_deck.js (из папки presentation/build).
// Цифры взяты из backend/artifacts/metrics.json и прогона backend/scripts/check_scenarios.py.
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require("./apply_theme.js");

const OUT = path.resolve(__dirname, "..", "ITU_HACKATHON_2026.pptx");
const SHOTS = path.resolve(__dirname, "..", "..", "docs", "screenshots");

const THEME = {
  name: "Toqta",
  headFontFace: "Calibri",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "121826", // чернила
    lt1: "FFFFFF",
    dk2: "0F3D3E", // петроль, фирменный
    lt2: "EEF3F2", // светлая подложка
    accent1: "1F7A4D", // Пропустить
    accent2: "A86F00", // Предупредить
    accent3: "C2410C", // Пауза
    accent4: "B42318", // Остановить
    accent5: "E8A317", // сигнальный янтарь
    accent6: "47505E", // приглушённый текст
    hlink: "0F3D3E",
    folHlink: "47505E",
  },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 10 x 5.625 дюйма
pres.title = "Toqta: ITU HACKATHON-2026";
pres.subject = "Оценка риска перевода: контекст манипуляции, сеть получателя, личная норма";
pres.author = "Команда Toqta";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const LADDER = [C.accent1, C.accent2, C.accent3, C.accent4];

// ---------------------------------------------------------------- layouts

pres.defineSlideMaster({
  title: "TITLE_DARK",
  background: { color: HEX.dk2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 1.25, w: 5.6, h: 1.0, fontSize: 60, bold: true, color: C.background1, margin: 0, valign: "bottom", align: "left" }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.6, y: 2.4, w: 5.4, h: 1.9, fontSize: 20, color: C.background1, margin: 0, valign: "top", align: "left" }, text: "" } },
  ],
});

pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: HEX.lt1 },
  margin: [0.5, 0.5, 0.6, 0.5],
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.3, w: 9.0, h: 0.7, fontSize: 28, bold: true, color: C.text1, margin: 0, valign: "middle", align: "left" }, text: "" } },
    // Фирменный мотив: маленькая «лестница реакций» у подписи.
    { rect: { x: 0.5, y: 5.3, w: 0.07, h: 0.07, fill: { color: HEX.accent1 } } },
    { rect: { x: 0.6, y: 5.25, w: 0.07, h: 0.12, fill: { color: HEX.accent2 } } },
    { rect: { x: 0.7, y: 5.2, w: 0.07, h: 0.17, fill: { color: HEX.accent3 } } },
    { rect: { x: 0.8, y: 5.15, w: 0.07, h: 0.22, fill: { color: HEX.accent4 } } },
    { text: { text: "Toqta · ITU HACKATHON-2026 · FinTech-кейс BCC", options: { x: 0.98, y: 5.15, w: 5.5, h: 0.25, fontSize: 9, color: HEX.accent6, margin: 0, valign: "bottom" } } },
  ],
  slideNumber: { x: 9.0, y: 5.15, w: 0.5, h: 0.25, fontSize: 9, color: HEX.accent6, align: "right", valign: "bottom", margin: 0 },
});

// ---------------------------------------------------------------- helpers

const text = (slide, t, o) => slide.addText(t, { isTextBox: true, margin: 0, color: C.text1, fontSize: 14, valign: "top", ...o });
const card = (slide, x, y, w, h, fill = C.background2, name = "card") =>
  slide.addShape(pres.shapes.RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: fill, width: 0 }, objectName: name });

function ladderGlyph(slide, x, y, unit, labels) {
  // Четыре ступени, растущие слева направо, как лестница реакций в интерфейсе.
  const names = ["Пропустить", "Предупредить", "Пауза", "Остановить"];
  names.forEach((n, i) => {
    const h = unit * (i + 1);
    slide.addShape(pres.shapes.RECTANGLE, {
      x: x + i * (unit * 0.95),
      y: y + unit * 4 - h,
      w: unit * 0.82,
      h,
      fill: { color: LADDER[i] },
      line: { color: LADDER[i], width: 0 },
      objectName: `ladder-${i}`,
    });
    if (labels) {
      text(slide, n, { x: x + i * (unit * 0.95), y: y + unit * 4 + 0.08, w: unit * 0.95, h: 0.3, fontSize: 10, color: C.background1 });
    }
  });
}

function sources(slide, t) {
  text(slide, t, { x: 0.5, y: 4.75, w: 9.0, h: 0.35, fontSize: 9, color: C.accent6, valign: "bottom" });
}

// ---------------------------------------------------------------- slides

pres.addSection({ title: "Открытие" });
{
  const s = pres.addSlide({ masterName: "TITLE_DARK", sectionTitle: "Открытие" });
  s.addText("Toqta", { placeholder: "title" });
  s.addText(
    [
      { text: "Останавливает мошенника, а не клиента", options: { bold: true, breakLine: true } },
      { text: "Оценка риска перевода по трём линзам: контекст сессии, сеть получателя, личная норма клиента", options: { fontSize: 15, breakLine: true } },
      { text: " ", options: { fontSize: 10, breakLine: true } },
      { text: "ITU HACKATHON-2026 · FinTech-кейс Банка ЦентрКредит", options: { fontSize: 13, color: C.accent5 } },
    ],
    { placeholder: "body" },
  );
  ladderGlyph(s, 6.9, 1.25, 0.66, false);
  s.addNotes("Тоқта по-казахски значит «стой». Это слово клиенту нужно услышать в ту секунду, когда мошенник диктует ему реквизиты «безопасного счёта».");
}

pres.addSection({ title: "Проблема" });
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Проблема" });
  s.addText("Мошенники не взламывают, а уговаривают", { placeholder: "title" });
  const stats = [
    ["28,9 тыс.", "фактов интернет-мошенничества в Казахстане за 2025 год: 23,3% всех преступлений"],
    ["11,2 млрд ₸", "ущерб за январь-ноябрь 2025 года, 96,7% пришлось на физических лиц"],
    ["ст. 232-1", "УК РК: с 16.09.2025 уголовная ответственность за дропперство"],
  ];
  stats.forEach(([big, small], i) => {
    const x = 0.5 + i * 3.05;
    card(s, x, 1.3, 2.85, 2.4, C.background2, `stat-${i}`);
    text(s, big, { x: x + 0.25, y: 1.5, w: 2.4, h: 0.8, fontSize: 34, bold: true, color: C.text2 });
    text(s, small, { x: x + 0.25, y: 2.35, w: 2.4, h: 1.2, fontSize: 14 });
  });
  text(s, "Самые частые схемы: вишинг и ложные SMS от имени банков и правоохранительных органов. Клиент сам открывает приложение, сам вводит пароль и сам подтверждает перевод.", {
    x: 0.5, y: 3.9, w: 9.0, h: 0.75, fontSize: 15,
  });
  sources(s, "Источники: Finprom по данным Генпрокуратуры в изложении NUR.KZ, Finratings, Inbusiness; gov.kz. Вторичные источники, перед защитой сверить с первоисточниками.");
  s.addNotes("Цифры из открытых источников со ссылками в docs/PROJECT_DESCRIPTION.md. Главная мысль: клиент проходит все проверки сам.");
}

{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Проблема" });
  s.addText("Почему проверки банка видят зелёный свет", { placeholder: "title" });
  card(s, 0.5, 1.2, 4.35, 3.5, C.background2, "seen");
  text(s, "Что видит транзакционный антифрод", { x: 0.75, y: 1.45, w: 3.9, h: 0.4, fontSize: 16, bold: true });
  text(
    s,
    ["Своё устройство клиента", "Верный пароль", "Подтверждение самим клиентом", "Сумма в пределах лимита"].map((t, i, a) => ({
      text: t,
      options: { bullet: true, breakLine: i < a.length - 1 },
    })),
    { x: 0.75, y: 1.9, w: 3.9, h: 1.7, fontSize: 14, paraSpaceAfter: 4 },
  );
  text(s, "Итог: риск низкий", { x: 0.75, y: 4.15, w: 3.9, h: 0.4, fontSize: 16, bold: true, color: C.accent1 });

  card(s, 5.15, 1.2, 4.35, 3.5, "FBE4E2", "real");
  text(s, "Что происходит на самом деле", { x: 5.4, y: 1.45, w: 3.9, h: 0.4, fontSize: 16, bold: true });
  text(
    s,
    [
      "Болат (66) 24 минуты на линии со «службой безопасности»",
      "Запущено приложение удалённого доступа",
      "3,1 млн ₸ из 3,4 млн новому получателю",
      "Счёту получателя 6 дней, 23 отправителя за неделю",
    ].map((t, i, a) => ({ text: t, options: { bullet: true, breakLine: i < a.length - 1 } })),
    { x: 5.4, y: 1.9, w: 3.9, h: 2.1, fontSize: 14, paraSpaceAfter: 4 },
  );
  text(s, "Итог: деньги у мошенников", { x: 5.4, y: 4.15, w: 3.9, h: 0.4, fontSize: 16, bold: true, color: C.accent4 });
  s.addNotes("Это сценарий 4 из демо. Классические сигналы чистые, потому что действует настоящий клиент на своём телефоне.");
}

pres.addSection({ title: "Решение" });
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Решение" });
  s.addText("Три линзы: управляют ли клиентом", { placeholder: "title" });
  const lenses = [
    ["Контекст сессии", "Идёт ли звонок с неизвестного номера, открыто ли приложение во время звонка, есть ли удалённый доступ, как долго клиент колеблется"],
    ["Получатель и сеть", "Возраст счёта, сколько разных людей ему платят, уходят ли деньги дальше, связан ли он с подтверждёнными дропами"],
    ["Личная норма", "Сумма относительно обычной для клиента, доля баланса, нетипичное время, новые получатели за неделю"],
  ];
  lenses.forEach(([h, b], i) => {
    const x = 0.5 + i * 3.05;
    card(s, x, 1.2, 2.85, 2.15, C.background2, `lens-${i}`);
    text(s, h, { x: x + 0.2, y: 1.35, w: 2.45, h: 0.4, fontSize: 17, bold: true, color: C.text2 });
    text(s, b, { x: x + 0.2, y: 1.8, w: 2.45, h: 1.45, fontSize: 13 });
  });
  s.addShape(pres.shapes.DOWN_ARROW, { x: 4.75, y: 3.42, w: 0.5, h: 0.32, fill: { color: C.text2 }, line: { color: C.text2, width: 0 }, objectName: "arrow" });
  card(s, 0.5, 3.82, 9.0, 0.95, C.text2, "model");
  text(s, [
    { text: "Модель: 21 признак, 6 классов. ", options: { bold: true } },
    { text: "На выходе вероятность мошенничества и тип схемы: «безопасный счёт», захват аккаунта, предоплата, инвестиции, «родственник в беде»" },
  ], { x: 0.75, y: 3.9, w: 8.5, h: 0.8, fontSize: 14, color: C.background1, valign: "middle" });
  s.addNotes("Ключевое отличие: модель называет схему. От схемы зависит текст, который увидит клиент.");
}

{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Решение" });
  s.addText("Реакция соразмерна риску", { placeholder: "title" });
  const steps = [
    ["Пропустить", "риск < 0,30", "Клиент ничего не замечает"],
    ["Предупредить", "0,30-0,60", "Короткий текст под распознанную схему"],
    ["Пауза", "0,60-0,85", "Удержание на 30 минут, 2-3 вопроса, доверенное лицо"],
    ["Остановить", "≥ 0,85", "«Положите трубку». Банк перезвонит с официального номера"],
  ];
  steps.forEach(([name, range, what], i) => {
    const x = 0.5 + i * 2.27;
    const top = 2.85 - i * 0.42;
    s.addShape(pres.shapes.RECTANGLE, { x, y: top, w: 2.12, h: 3.55 - top + 0.85, fill: { color: LADDER[i] }, line: { color: LADDER[i], width: 0 }, objectName: `step-${i}` });
    text(s, name, { x: x + 0.15, y: top + 0.12, w: 1.85, h: 0.35, fontSize: 16, bold: true, color: C.background1 });
    text(s, range, { x: x + 0.15, y: top + 0.47, w: 1.85, h: 0.3, fontSize: 12, color: C.background1 });
    text(s, what, { x: x + 0.15, y: top + 0.82, w: 1.85, h: 1.05, fontSize: 12, color: C.background1 });
  });
  text(s, [
    { text: "Ответы клиента могут только повысить защиту. ", options: { bold: true } },
    { text: "Жертву часто заранее учат, что отвечать, поэтому подсказки о «правильных» ответах не уходят в приложение." },
  ], { x: 0.5, y: 1.15, w: 5.6, h: 0.95, fontSize: 14 });
  s.addNotes("Пороги настраиваются банком. Честный клиент, переводящий маме, не видит ничего.");
}

{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Решение" });
  s.addText("Архитектура: один вызов до платежа", { placeholder: "title" });
  const box = (x, y, w, h, t, fill, color, name, size = 13) => {
    card(s, x, y, w, h, fill, name);
    text(s, t, { x: x + 0.12, y, w: w - 0.24, h, fontSize: size, color, align: "center", valign: "middle" });
  };
  box(0.5, 1.6, 1.9, 1.3, "Мобильное приложение: перевод и сигналы SDK", C.background2, C.text1, "app");
  s.addShape(pres.shapes.RIGHT_ARROW, { x: 2.5, y: 2.08, w: 0.4, h: 0.32, fill: { color: C.text2 }, line: { color: C.text2, width: 0 }, objectName: "a1" });
  card(s, 3.0, 1.15, 4.0, 2.25, C.text2, "api");
  text(s, "Toqta Scoring API (FastAPI)", { x: 3.15, y: 1.22, w: 3.7, h: 0.35, fontSize: 14, bold: true, color: C.background1 });
  [["Признаки: профиль клиента и граф", 3.15, 1.65], ["Модель: бустинг, 6 классов", 5.05, 1.65], ["Объяснение: Шепли по 6 группам", 3.15, 2.5], ["Политика и ограничители", 5.05, 2.5]].forEach(([t, x, y], i) =>
    box(x, y, 1.8, 0.75, t, C.background1, C.text1, `sub-${i}`, 12),
  );
  s.addShape(pres.shapes.RIGHT_ARROW, { x: 7.1, y: 2.08, w: 0.4, h: 0.32, fill: { color: C.text2 }, line: { color: C.text2, width: 0 }, objectName: "a2" });
  box(7.6, 1.6, 1.9, 1.3, "Решение, тип схемы и объяснение", C.background2, C.text1, "out");
  box(3.0, 3.6, 4.0, 0.6, "Разметка аналитика → пересчёт сетевого риска", C.background2, C.text1, "loop");
  text(s, [
    { text: "13 мс (p95) и 85 решений/с ", options: { bold: true, color: C.text2 } },
    { text: "на процесс через HTTP, вместе с объяснением (замер на ноутбуке)" },
  ], { x: 0.5, y: 4.35, w: 9.0, h: 0.35, fontSize: 13 });
  text(s, "Python 3.12 · FastAPI · scikit-learn · NetworkX · React · TypeScript · Vite · Tailwind CSS · pytest", { x: 0.5, y: 4.7, w: 9.0, h: 0.3, fontSize: 12, color: C.accent6 });
  s.addNotes("Сервис не хранит состояние между запросами и масштабируется горизонтально. Граф пересчитывается отдельно.");
}

{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Решение" });
  s.addText("Откуда берутся сигналы сессии", { placeholder: "title" });
  const head = { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 }, fontSize: 13 };
  const cell = (t, o = {}) => ({ text: t, options: { fontSize: 12, ...o } });
  const yes = (t) => cell(t, { color: HEX.accent1 });
  const part = (t) => cell(t, { color: HEX.accent2 });
  const rows = [
    [cell("Сигнал", head), cell("Android", head), cell("iOS", head)],
    [cell("Идёт звонок, его длительность", { bold: true }), yes("да: состояние звонка, разрешение READ_PHONE_STATE"), yes("да: CallKit (CXCallObserver), без номера")],
    [cell("Номер не из контактов", { bold: true }), part("только с журналом звонков, чувствительное разрешение"), cell("нет, модель работает без него")],
    [cell("Удалённый доступ, трансляция экрана", { bold: true }), part("частично: службы спец. возможностей, известные приложения"), part("частично: признак записи и трансляции экрана")],
    [cell("Вставка реквизитов, пауза, длительность сессии", { bold: true }), yes("да, внутри приложения банка"), yes("да, внутри приложения банка")],
    [cell("Новое устройство, смена пароля", { bold: true }), yes("да, на стороне банка"), yes("да, на стороне банка")],
  ];
  s.addTable(rows, { x: 0.5, y: 1.15, w: 9.0, colW: [3.0, 3.0, 3.0], border: { type: "solid", pt: 0.75, color: "D8D3CA" }, fill: { color: HEX.lt1 }, color: HEX.dk1, rowH: 0.5, valign: "middle", margin: 0.06 });
  text(s, "Банк получает факты, а не содержимое: что звонок идёт, но не номер и не запись. Только с согласия клиента. По документации платформ, требует проверки мобильной командой банка.", {
    x: 0.5, y: 4.35, w: 9.0, h: 0.55, fontSize: 12, color: C.accent6,
  });
  s.addNotes("Это ответ на вопрос «как вы узнаете о звонке». На iOS номер недоступен, поэтому модель не должна зависеть от одного сигнала.");
}

pres.addSection({ title: "MVP" });
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "MVP" });
  s.addText("MVP: работающий демо-стенд", { placeholder: "title" });
  s.addImage({ path: path.join(SHOTS, "04_block.png"), x: 0.5, y: 1.1, w: 5.47, h: 3.8, altText: "Экран демо: звонок службы безопасности, перевод остановлен, панель аналитика с объяснением" });
  text(
    s,
    [
      "Телефон клиента и панель аналитика",
      "6 сценариев, все ступени лестницы",
      "Объяснение: вклад 6 групп факторов",
      "Проверка «что, если бы не звонили»",
      "Граф получателя и разметка аналитика",
      "Страница метрик модели",
      "33 автотеста бэкенда",
    ].map((t, i, a) => ({ text: t, options: { bullet: true, breakLine: i < a.length - 1 } })),
    { x: 6.5, y: 1.2, w: 3.0, h: 3.5, fontSize: 14, paraSpaceAfter: 8 },
  );
  s.addNotes("Дальше живое демо. Все данные синтетические, реальных счетов и переводов нет.");
}

{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "MVP" });
  s.addText("Что показывает демо", { placeholder: "title" });
  const pair = (x, big, head, body, name) => {
    card(s, x, 1.2, 4.35, 3.4, C.background2, name);
    text(s, head, { x: x + 0.25, y: 1.38, w: 3.85, h: 0.4, fontSize: 16, bold: true });
    text(s, big, { x: x + 0.25, y: 1.85, w: 3.85, h: 0.85, fontSize: 40, bold: true, color: C.text2 });
    text(s, body, { x: x + 0.25, y: 2.8, w: 3.85, h: 1.7, fontSize: 14 });
  };
  pair(0.5, "98,1% → 10,0%", "Чистый получатель: решает контекст", "Тот же перевод 3,1 млн ₸ на счёт без признаков дропа: со звонком и удалённым доступом он останавливается, без них проходит. Проверка «что, если» встроена в панель аналитика.", "ctx");
  pair(5.15, "10,6% → 93,3%", "Сетевой эффект", "Перевод 60 000 ₸ продавцу с объявления: до подтверждения кейса Болата проходит, после останавливается. Счёт продавца заходил в банк с того же телефона, что и подтверждённый дроп.", "net");
  sources(s, "Значения из прогона демо-сценариев на синтетических данных (backend/scripts/check_scenarios.py).");
  s.addNotes("Два главных момента демо: контрфактическая проверка и сетевой эффект после разметки аналитика.");
}

{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "MVP" });
  s.addText("Модель: что мы проверили", { placeholder: "title" });
  s.addChart(
    pres.charts.BAR,
    [
      { name: "Toqta: все признаки", labels: ["ROC-AUC", "PR-AUC", "Recall при FPR 1%"], values: [0.993, 0.92, 0.857] },
      { name: "Только транзакция", labels: ["ROC-AUC", "PR-AUC", "Recall при FPR 1%"], values: [0.949, 0.527, 0.363] },
    ],
    {
      x: 0.5, y: 1.1, w: 5.3, h: 3.55, barDir: "col", barGapWidthPct: 60,
      chartColors: [HEX.dk2, "A0ACB0"],
      showValue: true, dataLabelPosition: "outEnd", dataLabelFormatCode: "0.00", dataLabelFontSize: 11, dataLabelColor: HEX.dk1, dataLabelFontFace: "+mn-lt",
      valAxisMinVal: 0, valAxisMaxVal: 1, valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" },
      catAxisLabelColor: HEX.accent6, catAxisLabelFontSize: 12, catAxisLabelFontFace: "+mn-lt",
      showLegend: true, legendPos: "b", legendFontSize: 11, legendFontFace: "+mn-lt", legendColor: HEX.accent6,
      objectName: "metrics-chart",
    },
  );
  text(s, [
    { text: "Правила vs модель. ", options: { bold: true } },
    { text: "Правила ловят 59% при 9,3% затронутых честных переводов, модель при той же доле ловит 98%.", options: { breakLine: true } },
    { text: " ", options: { fontSize: 6, breakLine: true } },
    { text: "Получатель и сеть решают, ловить ли: ", options: { bold: true } },
    { text: "без них полнота падает с 86% до 54%.", options: { breakLine: true } },
    { text: " ", options: { fontSize: 6, breakLine: true } },
    { text: "Контекст сессии решает, что происходит: ", options: { bold: true } },
    { text: "без него схема угадана в 62% случаев вместо 75%, захват аккаунта в 19% вместо 83%." },
  ], { x: 6.1, y: 1.15, w: 3.4, h: 2.65, fontSize: 13 });
  card(s, 6.1, 3.85, 3.4, 0.8, "FBF1DC", "warning");
  text(s, "Данные синтетические, генератор наш: метрики подтверждают работу конвейера, а не точность в банке.", { x: 6.25, y: 3.9, w: 3.1, h: 0.7, fontSize: 12, valign: "middle" });
  sources(s, "Отложенная выборка: 14 926 попыток переводов 1 250 клиентов, которых модель не видела. Seed 20261126.");
  s.addNotes("Говорим честно: синтетика. Ценность графика в сравнении: те же данные, но без контекста и сети модель заметно слабее.");
}

pres.addSection({ title: "Внедрение" });
{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Внедрение" });
  s.addText("Путь внедрения в банк", { placeholder: "title" });
  const steps = [
    ["1", "Теневой режим", "1-2 месяца: решения пишутся в журнал, на клиентов не влияют. Подбор порогов"],
    ["2", "Обучение на данных банка", "Подтверждённые случаи и жалобы, реальный граф переводов, калибровка"],
    ["3", "Пилот мягких ступеней", "«Предупредить» и «Пауза» для части клиентов, A/B текстов"],
    ["4", "Полный контур", "«Остановить», очередь аналитиков, обмен данными о дропах"],
  ];
  steps.forEach(([n, h, b], i) => {
    const x = 0.5 + i * 2.27;
    s.addShape(pres.shapes.OVAL, { x, y: 1.25, w: 0.55, h: 0.55, fill: { color: LADDER[i] }, line: { color: LADDER[i], width: 0 }, objectName: `num-${i}` });
    text(s, n, { x, y: 1.25, w: 0.55, h: 0.55, fontSize: 18, bold: true, color: C.background1, align: "center", valign: "middle" });
    text(s, h, { x, y: 1.95, w: 2.1, h: 0.6, fontSize: 15, bold: true });
    text(s, b, { x, y: 2.55, w: 2.1, h: 1.2, fontSize: 13 });
  });
  card(s, 0.5, 3.85, 9.0, 0.85, C.background2, "needs");
  text(s, [
    { text: "Что нужно от банка: ", options: { bold: true } },
    { text: "поток событий о переводах, подтверждённые случаи мошенничества, сигналы мобильного SDK (звонок, удалённый доступ, устройство), контур для развёртывания." },
  ], { x: 0.7, y: 3.9, w: 8.6, h: 0.75, fontSize: 13, valign: "middle" });
  s.addNotes("Проект не интегрирован с BCC и не использует реальные данные. Это план, а не факт.");
}

{
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: "Внедрение" });
  s.addText("Чем Toqta отличается", { placeholder: "title" });
  const head = { bold: true, color: HEX.lt1, fill: { color: HEX.dk2 }, fontSize: 13 };
  const cell = (t, o = {}) => ({ text: t, options: { fontSize: 12, ...o } });
  const rows = [
    [cell("", head), cell("Статические правила", head), cell("Бинарный скоринг", head), cell("Toqta", head)],
    [cell("Видит, что клиентом управляют", { bold: true }), cell("нет"), cell("частично"), cell("звонок, удалённый доступ, колебания")],
    [cell("Называет схему", { bold: true }), cell("нет"), cell("нет"), cell("5 схем, текст под каждую")],
    [cell("Реакция", { bold: true }), cell("блок или пропуск"), cell("блок или пропуск"), cell("4 ступени, ответы только повышают")],
    [cell("Объяснение решения", { bold: true }), cell("сработавшее правило"), cell("часто нет"), cell("вклад 6 групп и проверка «что, если»")],
    [cell("Учится на подтверждениях", { bold: true }), cell("вручную"), cell("при переобучении"), cell("сразу через граф связей")],
  ];
  s.addTable(rows, { x: 0.5, y: 1.15, w: 9.0, colW: [2.4, 1.9, 1.9, 2.8], border: { type: "solid", pt: 0.75, color: "D8D3CA" }, fill: { color: HEX.lt1 }, color: HEX.dk1, rowH: 0.48, valign: "middle", margin: 0.06 });
  text(s, "Коммерческие антифрод-платформы с похожими сигналами существуют. Наше отличие: прозрачная модель, которую банк проверяет и настраивает сам, и реакции под казахстанские схемы.", {
    x: 0.5, y: 4.2, w: 9.0, h: 0.6, fontSize: 13, color: C.accent6,
  });
  s.addNotes("Не утверждаем, что аналогов нет. Утверждаем конкретные отличия, которые видны в демо.");
}

pres.addSection({ title: "Финал" });
{
  const s = pres.addSlide({ masterName: "TITLE_DARK", sectionTitle: "Финал" });
  s.addText("Toqta", { placeholder: "title" });
  s.addText(
    [
      { text: "Останавливает мошенника, а не клиента", options: { bold: true, breakLine: true } },
      { text: "Следующий шаг: теневой режим на исторических данных банка, чтобы проверить модель на реальном потоке", options: { fontSize: 15, breakLine: true } },
      { text: " ", options: { fontSize: 10, breakLine: true } },
      { text: "Спасибо. Готовы к вопросам", options: { fontSize: 15, color: C.accent5 } },
    ],
    { placeholder: "body" },
  );
  ladderGlyph(s, 6.9, 1.25, 0.66, false);
  s.addNotes("Завершаем одной фразой: один подтверждённый случай защищает следующих клиентов.");
}

(async () => {
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  console.log("OK", OUT);
})();
