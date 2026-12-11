/* Runtime of the local Figma Design importer. Bundled with the geometry and photo assets. */
const palette = {
  "Фон": "#111917", "Поверхность": "#182420", "Выделенная поверхность": "#1e2e27",
  "Граница": "#33473e", "Текст": "#f3f2e8", "Вторичный текст": "#b6c4ba",
  "Акцент": "#efbd72", "Наведение": "#ffd69e", "Нажатие": "#d8a156", "Ошибка": "#ffa897"
};
const screenNames = {
  history: "История Джейсона", "guide-escape": "Гайд · Побег", "guide-amanaki": "Гайд · В Аманаки",
  "guide-cave": "Гайд · Грибы в глубине", "map-escape": "Карта · Лагерь Вааса",
  "map-amanaki": "Карта · Деревня Аманаки", "map-cave": "Карта · Пещера",
  menu: "Меню · История", "menu-guides": "Меню · Гайды", "menu-map": "Меню · Карта",
  "photo-0": "Галерея · Побережье", "photo-1": "Галерея · Аманаки", "photo-2": "Галерея · Пещера",
  "photo-3": "Галерея · Пожар на аванпосту", "photo-4": "Галерея · Закат над побережьем",
  "photo-5": "Галерея · Погоня по дороге", "photo-6": "Галерея · Дорога к бухте",
  "photo-7": "Галерея · Тропическая бухта",
  "feedback-default": "Отзыв · Пустая форма", "feedback-error": "Отзыв · Ошибка",
  "feedback-focus": "Отзыв · Фокус и пример", "feedback-success": "Отзыв · Подтверждение"
};
const paintStyles = new Map();
const textStyles = new Map();
const fonts = new Map();
const imageHashes = new Map();
const mainComponents = new Map();
const componentColumns = new Map();
let componentsPage;
let importStep = "подготовка";

function channels(value) {
  if (value.startsWith("#")) {
    const full = value.length === 4 ? value.slice(1).split("").map((c) => c + c).join("") : value.slice(1);
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  }
  return (value.match(/[\d.]+/g) || []).map((value, index) => Number(value) / (index < 3 ? 255 : 1));
}

function solid(value) {
  const [r, g, b, opacity = 1] = channels(value);
  return { type: "SOLID", color: { r, g, b }, opacity };
}

function styleKey(paint) {
  return JSON.stringify(solid(paint));
}

async function fill(node, color) {
  const style = color && paintStyles.get(styleKey(color));
  if (style) await node.setFillStyleIdAsync(style.id);
  else node.fills = color ? [solid(color)] : [];
}

function size(node, w, h) {
  node.resize(Math.max(0.1, w), Math.max(0.1, h));
}

function position(node, d) {
  node.x = d.x;
  node.y = d.y;
}

function makeFrame(parent, name, w, h, x = 0, y = 0) {
  const node = figma.createFrame();
  parent.appendChild(node);
  node.name = name;
  node.fills = [];
  size(node, w, h);
  position(node, { x, y });
  return node;
}

function fontFor(d) {
  return fonts.get(d.family + ":" + d.weight) || fonts.get("Inter:400");
}

async function textLayer(parent, d) {
  const node = figma.createText();
  parent.appendChild(node);
  const style = textStyles.get([d.family, d.weight, d.size].join(":"));
  if (style) await node.setTextStyleIdAsync(style.id);
  else {
    node.fontName = fontFor(d);
    node.fontSize = d.size;
  }
  node.letterSpacing = { unit: "PIXELS", value: d.spacing || 0 };
  node.textAutoResize = "WIDTH_AND_HEIGHT";
  node.characters = d.text.trimEnd();
  await fill(node, d.color);
  position(node, { x: d.x, y: d.y + Math.max(-2, (d.h - node.height) / 2) });
  return node;
}

async function label(parent, text, x, y, size = 16, color = palette["Текст"], heading = false) {
  return await textLayer(parent, {
    x, y, h: size * 1.3, text, family: heading ? "Manrope" : "Inter",
    size, weight: heading ? 800 : 400, spacing: 0, color
  });
}

function imageLayer(parent, d) {
  const node = figma.createRectangle();
  parent.appendChild(node);
  node.name = d.asset;
  size(node, d.w, d.h);
  position(node, d);
  node.fills = [{ type: "IMAGE", scaleMode: d.fit === "contain" ? "FIT" : "FILL", imageHash: imageHashes.get(d.asset) }];
  return node;
}

function shadeLayer(parent, d) {
  const node = figma.createRectangle();
  parent.appendChild(node);
  node.name = "Градиент над портретом";
  size(node, d.w, d.h);
  position(node, d);
  const color = solid("#182520").color;
  node.fills = [{
    type: "GRADIENT_LINEAR",
    gradientTransform: d.mobile ? [[0, -1, 1], [1, 0, 0]] : [[1, 0, 0], [0, 1, 0]],
    gradientStops: [
      { position: 0, color: { ...color, a: 1 } },
      { position: d.mobile ? .26 : .64, color: { ...color, a: 0 } },
      { position: 1, color: { ...color, a: 0 } }
    ]
  }];
  return node;
}

async function frameLook(node, d) {
  size(node, d.w, d.h);
  await fill(node, d.fill);
  if (d.border && d.borderWidth) {
    node.strokes = [solid(d.border)];
    node.strokeWeight = d.borderWidth;
    node.strokeAlign = "INSIDE";
  }
  if (d.radius) node.cornerRadius = Math.min(d.radius, d.w / 2, d.h / 2);
  node.clipsContent = Boolean(d.clip);
}

function arrangeComponent(component, d) {
  const children = [...component.children];
  if (!children.length) return;
  const direction = ["episode", "gallery-card"].includes(d.name) ? "VERTICAL" : "HORIZONTAL";
  const horizontal = direction === "HORIZONTAL";
  const start = (node) => horizontal ? node.x : node.y;
  const length = (node) => horizontal ? node.width : node.height;
  const pieces = children.filter((node) => !(node.type === "TEXT" && !node.characters.trim()));
  const positions = pieces.map((node) => ({ node, x: node.x, y: node.y })).sort((a, b) => start(a.node) - start(b.node));
  const overlap = positions.some(({ node }, index) => index > 0 &&
    start(node) < start(positions[index - 1].node) + length(positions[index - 1].node) - 1);
  if (overlap || !positions.length) return;
  const first = positions[0].node;
  const last = positions[positions.length - 1].node;
  const maxW = Math.max(...positions.map(({ node }) => node.x + node.width));
  const maxH = Math.max(...positions.map(({ node }) => node.y + node.height));
  const minX = Math.min(...positions.map((item) => item.x));
  const minY = Math.min(...positions.map((item) => item.y));
  const gaps = positions.slice(1).map(({ node }, i) => start(node) - start(positions[i].node) - length(positions[i].node));
  const farEdge = start(last) + length(last);
  const span = start(last) - start(first);
  component.layoutMode = direction;
  component.primaryAxisSizingMode = "FIXED";
  component.counterAxisSizingMode = "FIXED";
  component.paddingLeft = Math.max(0, minX);
  component.paddingTop = Math.max(0, minY);
  component.paddingRight = Math.max(0, d.w - maxW);
  component.paddingBottom = Math.max(0, d.h - maxH);
  component.counterAxisAlignItems = horizontal ? "CENTER" : "MIN";
  if (positions.length > 1) {
    const available = horizontal ? d.w : d.h;
    if (horizontal && available - farEdge < 22 && span > available * .5) {
      component.primaryAxisAlignItems = "SPACE_BETWEEN";
    } else {
      const gaps = positions.slice(1).map(({ node }, i) => start(node) - start(positions[i].node) - length(positions[i].node));
      component.itemSpacing = Math.max(0, Math.min(...gaps));
    }
  }
  for (const [index, { node }] of positions.entries()) component.insertChild(index, node);
  size(component, d.w, d.h);
}

function nextComponentPosition(d) {
  const group = Math.round(d.w / 180);
  const column = componentColumns.get(group) || { x: 8200 + group * 910, y: 0 };
  const pos = { ...column };
  column.y += d.h + 30;
  componentColumns.set(group, column);
  return pos;
}

async function draw(parent, d, model) {
  if (d.kind === "text") return await textLayer(parent, d);
  if (d.kind === "image") return imageLayer(parent, d);
  if (d.kind === "shade") return shadeLayer(parent, d);
  if (d.kind === "svg") {
    const node = figma.createNodeFromSvg(d.svg);
    parent.appendChild(node);
    node.name = "Иконка";
    position(node, d);
    return node;
  }
  let node;
  if (d.reusable) {
    const key = JSON.stringify({ name: d.name, w: d.w, h: d.h, fill: d.fill, border: d.border, children: d.children });
    let component = mainComponents.get(key);
    if (!component) {
      component = figma.createComponent();
      componentsPage.appendChild(component);
      component.name = "Интерфейс / " + ({ episode: "Эпизод", "gallery-card": "Карточка галереи", "number-link": "Строка списка", a: "Пункт меню", "icon-button": "Иконка-кнопка", "small-button": "Компактная кнопка" }[d.name] || "Кнопка");
      await frameLook(component, d);
      for (const child of d.children) await draw(component, child, null);
      arrangeComponent(component, d);
      position(component, nextComponentPosition(d));
      mainComponents.set(key, component);
    }
    node = component.createInstance();
    parent.appendChild(node);
  } else {
    node = makeFrame(parent, d.name, d.w, d.h);
    await frameLook(node, d);
    for (const child of d.children) await draw(node, child, model);
  }
  position(node, d);
  if (model) {
    if (d.name === "timeline") model.timeline = node;
    if (d.action) model.controls.push([node, d.action]);
  }
  return node;
}

function reaction(action, trigger = "ON_CLICK") {
  return { trigger: { type: trigger }, actions: [action] };
}

const fade = { type: "DISSOLVE", duration: .18, easing: { type: "EASE_OUT" } };
function target(node, navigation, transition = null) {
  if (!node) throw new Error("Не найден целевой кадр " + navigation);
  return { type: "NODE", destinationId: node.id, navigation, transition };
}

async function wire(screen, model, all, photoCount) {
  for (const [node, link] of model.controls) {
    importStep = screen + " / " + link;
    const [type, value] = link.split(/:(.*)/s, 2);
    let action;
    if (type === "overlay") {
      let id = value;
      if (id === "menu" && screen.startsWith("guide-")) id = "menu-guides";
      if (id === "menu" && screen.startsWith("map-")) id = "menu-map";
      action = target((all.get(id) || all.get(value)).frame, "OVERLAY", fade);
    } else if (type === "screen") {
      if (value !== screen) action = target(all.get(value).frame, "NAVIGATE");
    } else if (type === "close") {
      action = { type: "CLOSE" };
    } else if (type === "scroll") {
      action = target(model.timeline, "SCROLL_TO", { type: "SCROLL_ANIMATE", duration: .32, easing: { type: "EASE_OUT" } });
    } else if (type === "url") {
      action = { type: "URL", url: value };
    } else if (type === "prev-photo" || type === "next-photo") {
      const current = Number(screen.slice("photo-".length));
      const step = type === "next-photo" ? 1 : -1;
      const next = (current + step + photoCount) % photoCount;
      action = target(all.get("photo-" + next).frame, "SWAP");
    } else if (type === "fill") {
      if (screen !== "feedback-focus") action = target(all.get("feedback-focus").frame, "SWAP");
    } else if (type === "submit") {
      if (screen !== "feedback-error") {
        action = target(all.get(screen === "feedback-focus" ? "feedback-success" : "feedback-error").frame, "SWAP");
      }
    }
    if (action) await node.setReactionsAsync([reaction(action)]);
  }
}

async function prepareStyles() {
  const listed = await figma.listAvailableFontsAsync();
  const styles = { 400: "Regular", 600: "Semi Bold", 700: "Bold", 800: "Extra Bold" };
  for (const family of ["Inter", "Manrope"]) {
    for (const [weight, style] of Object.entries(styles)) {
      const normalized = style.toLowerCase().replaceAll(" ", "");
      const exact = listed.find(({ fontName }) => fontName.family === family &&
        fontName.style.toLowerCase().replaceAll(" ", "") === normalized);
      const fallback = listed.find(({ fontName }) => fontName.family === "Inter" &&
        fontName.style.toLowerCase().replaceAll(" ", "") === normalized);
      const regular = listed.find(({ fontName }) => fontName.family === "Inter" && fontName.style === "Regular");
      const fontName = (exact || fallback || regular).fontName;
      await figma.loadFontAsync(fontName);
      fonts.set(family + ":" + weight, fontName);
    }
  }
  for (const [name, color] of Object.entries(palette)) {
    const style = figma.createPaintStyle();
    style.name = "FR3JB / " + name;
    style.paints = [solid(color)];
    paintStyles.set(styleKey(color), style);
  }
  for (const [name, family, weight, px] of [
    ["Hero", "Manrope", 800, 82], ["H2", "Manrope", 800, 42],
    ["Текст", "Inter", 400, 16], ["Подпись", "Inter", 400, 14], ["Кнопка", "Inter", 700, 14]
  ]) {
    const style = figma.createTextStyle();
    style.name = "FR3JB / " + name;
    style.fontName = fonts.get(family + ":" + weight);
    style.fontSize = px;
    textStyles.set([family, weight, px].join(":"), style);
  }
}

async function examples(board) {
  const buttons = [];
  for (const [index, [state, color]] of Object.entries([
    ["Покой", palette["Акцент"]], ["Наведение", palette["Наведение"]], ["Нажатие", palette["Нажатие"]]
  ])) {
    const component = figma.createComponent();
    board.appendChild(component);
    component.name = "Состояние=" + state;
    size(component, 160, 46);
    component.cornerRadius = 8;
    await fill(component, color);
    await label(component, "Отправить  ↗", 15, 10, 14, palette["Фон"]);
    component.layoutMode = "HORIZONTAL";
    component.primaryAxisSizingMode = "FIXED";
    component.counterAxisSizingMode = "FIXED";
    component.paddingLeft = 15;
    component.counterAxisAlignItems = "CENTER";
    component.x = Number(index) * 176;
    buttons.push(component);
  }
  const variant = figma.combineAsVariants(buttons, board);
  variant.name = "Основная кнопка";
  position(variant, { x: 35, y: 488 });
  const [normal, hover, pressed] = buttons;
  await normal.setReactionsAsync([
    reaction(target(hover, "CHANGE_TO"), "ON_HOVER"), reaction(target(pressed, "CHANGE_TO"), "ON_PRESS")
  ]);
  await hover.setReactionsAsync([reaction(target(pressed, "CHANGE_TO"), "ON_PRESS")]);

  const fields = [];
  for (const [index, [state, border]] of Object.entries([["Покой", "#677a6d"], ["Фокус", palette["Акцент"]], ["Ошибка", palette["Ошибка"]]])) {
    const component = figma.createComponent();
    board.appendChild(component);
    component.name = "Состояние=" + state;
    size(component, 189, 46);
    component.cornerRadius = 7;
    await fill(component, palette["Фон"]);
    component.strokes = [solid(border)];
    component.strokeWeight = state === "Фокус" ? 2 : 1;
    await label(component, state === "Ошибка" ? "Проверь адрес email" : "name@example.com",
      12, 11, 14, state === "Ошибка" ? palette["Ошибка"] : palette["Вторичный текст"]);
    component.layoutMode = "HORIZONTAL";
    component.primaryAxisSizingMode = "FIXED";
    component.counterAxisSizingMode = "FIXED";
    component.paddingLeft = 12;
    component.counterAxisAlignItems = "CENTER";
    component.x = Number(index) * 205;
    fields.push(component);
  }
  const fieldSet = figma.combineAsVariants(fields, board);
  fieldSet.name = "Поле Email";
  position(fieldSet, { x: 35, y: 607 });
}

async function moodboard() {
  const board = makeFrame(componentsPage, "Мудборд, палитра и UI-kit", 1280, 770, 0, -840);
  await fill(board, palette["Фон"]);
  await label(board, "Острова Рук", 37, 29, 50, palette["Текст"], true);
  await label(board, "Тропический свет, глубокая зелень джунглей и тёплые ориентиры", 38, 101, 16, palette["Вторичный текст"]);
  const images = [
    ["jason.webp", "Портрет • островной свет"], ["coast.webp", "Побережье • рельеф"],
    ["village.webp", "Аманаки • среда"], ["cave.webp", "Пещера • контраст"]
  ];
  for (const [index, [asset, caption]] of images.entries()) {
    imageLayer(board, { asset, x: 38 + index * 310, y: 142, w: 282, h: 159, fit: "cover" });
    await label(board, caption, 38 + index * 310, 310, 14, palette["Вторичный текст"]);
  }
  const keys = ["Фон", "Поверхность", "Акцент", "Текст", "Вторичный текст", "Ошибка"];
  for (const [index, key] of keys.entries()) {
    const chip = makeFrame(board, key, 136, 51, 38 + index * 151, 355);
    await fill(chip, palette[key]);
    chip.cornerRadius = 7;
    chip.strokes = [solid(palette["Граница"])];
    await label(board, key + " " + palette[key], 38 + index * 151, 414, 11, palette["Вторичный текст"]);
  }
  await label(board, "Manrope · заголовки", 971, 359, 20, palette["Текст"], true);
  await label(board, "Inter · текст и управление", 971, 392, 14, palette["Вторичный текст"]);
  await label(board, "Кнопка · покой, наведение, нажатие", 38, 454, 16, palette["Текст"], true);
  await label(board, "Поле · покой, фокус, ошибка", 38, 573, 16, palette["Текст"], true);
  await examples(board);
  const sources = [
    ["Far Cry 3 · Ubisoft", "https://www.ubisoft.com/en-us/game/far-cry/far-cry-3"],
    ["Firewatch · Campo Santo", "https://www.firewatchgame.com/"],
    ["Источники и лицензии", "https://github.com/F4aqkk/FR3JB/blob/main/design/SOURCES.md"]
  ];
  for (const [index, [title, url]] of sources.entries()) {
    const link = await label(board, title + " ↗", 38 + index * 255, 700, 14, palette["Акцент"]);
    link.hyperlink = { type: "URL", value: url };
  }
}

async function renderLayout(layout, page) {
  page.name = layout.name + " · " + layout.width + " px";
  await figma.setCurrentPageAsync(page);
  const spacing = 100;
  const byName = new Map();
  for (const [index, screen] of layout.screens.entries()) {
    importStep = layout.name + " / " + screen.key;
    const frame = makeFrame(page, screenNames[screen.key], layout.width, layout.height,
      (index % 5) * (layout.width + spacing), Math.floor(index / 5) * (layout.height + spacing));
    frame.clipsContent = true;
    const model = { frame, controls: [] };
    byName.set(screen.key, model);
    if (screen.overlay) {
      const backdrop = makeFrame(frame, "Фон окна", layout.width, layout.height);
      backdrop.fills = [solid("rgba(8, 14, 12, 0.85)")];
      model.controls.push([backdrop, "close"]);
      for (const layer of screen.layers) await draw(frame, layer, model);
    } else {
      await fill(frame, palette["Фон"]);
      frame.overflowDirection = "VERTICAL";
      const content = makeFrame(frame, "Содержимое", layout.width, screen.height);
      for (const layer of screen.layers) {
        if (layer.name === "top") {
          await draw(frame, layer, model);
        } else {
          await draw(content, layer, model);
        }
      }
      frame.insertChild(0, content);
      importStep += " / закрепление панели";
      frame.numberOfFixedChildren = 1;
    }
  }
  const photoCount = layout.screens.filter(({ key }) => key.startsWith("photo-")).length;
  for (const [key, model] of byName.entries()) await wire(key, model, byName, photoCount);
  const start = byName.get("history").frame;
  importStep = layout.name + " / начальный кадр";
  page.flowStartingPoints = [{ nodeId: start.id, name: layout.name + " · мини-вики" }];
  return start;
}

async function run() {
  componentsPage = figma.currentPage;
  if (componentsPage.children.length || figma.root.children.length !== 1) {
    figma.closePlugin("Для импорта откройте новый пустой файл Figma Design.");
    return;
  }
  importStep = "стили";
  await prepareStyles();
  importStep = "фотографии";
  for (const [asset, base64] of Object.entries(FR3JB_ASSETS)) {
    imageHashes.set(asset, figma.createImage(figma.base64Decode(base64)).hash);
  }
  importStep = "мудборд";
  await moodboard();
  const starts = [];
  for (const [index, layout] of FR3JB_DATA.entries()) {
    starts.push(await renderLayout(layout, index === 0 ? componentsPage : figma.createPage()));
  }
  await figma.setCurrentPageAsync(starts[0].parent);
  figma.currentPage.selection = [starts[0]];
  figma.viewport.scrollAndZoomIntoView([starts[0]]);
  figma.closePlugin("Макеты, компоненты и прототип мини-вики созданы.");
}

run().catch((error) => {
  const message = error && error.message ? error.message : String(error);
  console.error("FR3JB", importStep, error);
  figma.closePlugin("Импорт остановлен (" + importStep + "): " + message);
});
