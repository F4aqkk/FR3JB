/* Captures computed prototype geometry into editable Figma layers and a regression-tested preview. */
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");
const { chromium, firefox } = require("playwright");
const root = path.resolve(__dirname, "..");
const site = process.env.FR3JB_TEST_URL || pathToFileURL(path.join(root, "index.html")).href;
const preview = new URL(site);
preview.searchParams.set("preview", "1");
const entry = preview.href;
const builds = [
  { name: "Десктоп", width: 1440, height: 900 },
  { name: "Планшет", width: 820, height: 1024 },
  { name: "Телефон", width: 390, height: 844 },
];
function readLayers({ selector, overlay }) {
  const element = document.querySelector(selector);
  const rootRect = overlay ? { x: 0, y: 0 } : element.getBoundingClientRect();
  const comp = (node) => getComputedStyle(node);
  const round = (n) => Math.round(n * 10) / 10;
  const asset = (src) => src.split("/").pop();
  const transparent = (paint) => paint === "rgba(0, 0, 0, 0)" || paint === "transparent";
  const relative = (rect, origin) => ({
    x: round(rect.x - origin.x),
    y: round(rect.y - origin.y),
    w: round(rect.width),
    h: round(rect.height),
  });
  const controlAction = (node) => {
    if (node.id === "menu-open") return "overlay:menu";
    if (node.matches("[data-feedback]")) return "overlay:feedback-default";
    if (node.matches("[data-close]")) return "close";
    if (node.matches("[data-photo]")) return "overlay:photo-" + node.dataset.photo;
    if (node.matches("[data-pin]")) return "screen:map-" + node.dataset.pin;
    if (node.id === "image-prev") return "prev-photo";
    if (node.id === "image-next") return "next-photo";
    if (node.matches("#feedback-form button")) return "submit";
    if (node.matches("#feedback-form input, #feedback-form textarea")) return "fill";
    if (node.id === "learn") return "scroll:timeline";
    if (node.matches("a[href]")) {
      const href = node.getAttribute("href");
      if (href === "#timeline" || href === "#gallery") return "scroll:" + href.slice(1);
      if (href === "#guides") return "screen:guide-escape";
      if (href === "#map") return "screen:map-escape";
      if (href.startsWith("#")) return "screen:" + href.slice(1);
      if (href.startsWith("https://")) return "url:" + href;
      if (href.endsWith("SOURCES.md"))
        return "url:https://github.com/F4aqkk/FR3JB/blob/main/design/SOURCES.md";
    }
    return undefined;
  };
  const textLines = (textNode, origin, style) => {
    if (!textNode.textContent.trim()) return [];
    const range = document.createRange();
    const lines = [];
    for (let i = 0; i < textNode.length; i++) {
      range.setStart(textNode, i);
      range.setEnd(textNode, i + 1);
      const rect = range.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const last = lines.at(-1);
      if (last && Math.abs(last.top - rect.top) < 1.5) {
        last.text += textNode.textContent[i];
        last.right = rect.right;
      } else {
        lines.push({
          top: rect.top,
          left: rect.left,
          right: rect.right,
          h: rect.height,
          text: textNode.textContent[i],
        });
      }
    }
    return lines
      .filter((line) => line.text.trim())
      .map((line) => ({
        kind: "text",
        x: round(line.left - origin.x),
        y: round(line.top - origin.y),
        w: round(line.right - line.left),
        h: round(line.h),
        text: line.text.replace(/[ \t\n\r\f]+/g, " "),
        family: style.fontFamily.split(",")[0].trim().replace(/["']/g, ""),
        size: parseFloat(style.fontSize),
        weight: Number(style.fontWeight),
        color: style.color,
        spacing: parseFloat(style.letterSpacing) || 0,
      }));
  };
  const scope =
    "header, main, section, article, aside, footer, dialog, label, form, p, h1, h2, h3, .gallery__caption, [data-icon], .guide__tip, .hero__image, .gallery, .timeline, .atlas__figure";
  function walk(node, origin) {
    const style = comp(node);
    const rect = node.getBoundingClientRect();
    if (style.display === "none" || style.visibility === "hidden" || (!rect.width && !rect.height))
      return [];
    const pos = relative(rect, origin);
    if (node instanceof SVGElement) {
      if (node.nodeName !== "svg") return [];
      const vector = node.cloneNode(true);
      vector.setAttribute("width", pos.w);
      vector.setAttribute("height", pos.h);
      vector.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      return [
        { ...pos, kind: "svg", svg: vector.outerHTML.replaceAll("currentColor", style.color) },
      ];
    }
    if (node instanceof HTMLImageElement) {
      return [{ ...pos, kind: "image", asset: asset(node.src), fit: style.objectFit }];
    }
    const action = controlAction(node);
    const radius = parseFloat(style.borderTopLeftRadius);
    const fill = transparent(style.backgroundColor) ? null : style.backgroundColor;
    const focused = node.matches("input:focus, textarea:focus");
    const border = focused
      ? comp(node).getPropertyValue("--amber").trim()
      : transparent(style.borderTopColor) || style.borderTopStyle === "none"
        ? null
        : style.borderTopColor;
    const field = node.matches("input, textarea");
    const scroll = style.overflowY === "auto" && node.scrollHeight > node.clientHeight;
    const asGroup = action || fill || border || node.matches(scope) || field || scroll;
    const innerOrigin = scroll ? { x: rect.x, y: rect.y - node.scrollTop } : asGroup ? rect : origin;
    const kids = [];
    if (node.matches("ol > li")) {
      const number = [...node.parentElement.children].indexOf(node) + 1;
      kids.push({
        kind: "text",
        x: pos.x - 20,
        y: pos.y + 3,
        w: 17,
        h: 22,
        text: number + ".",
        family: "Inter",
        size: 16,
        weight: 400,
        color: style.color,
        spacing: 0,
      });
    }
    if (field) {
      const x = parseFloat(style.paddingLeft) + 1;
      const y = parseFloat(style.paddingTop) + 1;
      kids.push({
        kind: "text",
        x,
        y,
        w: pos.w - x * 2,
        h: 22,
        text: node.value || node.placeholder,
        family: "Inter",
        size: parseFloat(style.fontSize),
        weight: Number(style.fontWeight),
        color: node.value ? style.color : comp(node).getPropertyValue("--muted").trim(),
        spacing: 0,
      });
    }
    for (const child of node.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) kids.push(...textLines(child, innerOrigin, style));
      if (child.nodeType === Node.ELEMENT_NODE) kids.push(...walk(child, innerOrigin));
    }
    if (!asGroup) return kids;
    const tag = node.tagName.toLowerCase();
    const className = node.classList[0];
    const legacyNames = {
      "site-header": "top",
      "button--small": "small-button",
      "button--icon": "icon-button",
      "item-index__link": "number-link",
      gallery__item: "gallery-card",
    };
    const name = node.id || legacyNames[className] || className || tag;
    const reusable = !node.querySelector("a[href], button") && node.matches(
      ".button, .button--small, .button--icon, .item-index__link, .episode, .gallery__item, .drawer nav a",
    );
    return [
      {
        ...pos,
        kind: "frame",
        name,
        fill,
        border,
        radius,
        borderWidth: focused ? 2 : border ? parseFloat(style.borderTopWidth) : 0,
        clip: scroll || style.overflow === "hidden" || style.overflow === "clip",
        scroll,
        action,
        reusable,
        children: kids,
      },
    ];
  }
  return overlay
    ? walk(element, rootRect)
    : [...document.querySelectorAll(".site-header, main, .site-footer")].flatMap((node) =>
        walk(node, rootRect),
      );
}

async function paint(page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((img) => img.src)
        .map(async (img) => {
          img.loading = "eager";
          await img.decode();
        }),
    );
  });
}

async function screen(page, id, key, extras = {}) {
  await page.goto("about:blank");
  await page.goto(entry + "#" + id);
  await paint(page);
  if (extras.menu) await page.locator("#menu-open").press("Enter");
  if (extras.photo !== undefined) {
    await page.locator('[data-photo="' + extras.photo + '"]').click();
    await paint(page);
  }
  if (extras.feedback) {
    await page.locator(".site-footer [data-feedback]").click();
    const form = page.locator("#feedback-form");
    if (extras.feedback === "error") await form.getByRole("button", { name: "Отправить" }).click();
    if (["focus", "success"].includes(extras.feedback)) {
      await form.getByLabel("Имя").fill("Анна");
      await form.getByLabel("Email").fill("anna@example.com");
      await form.getByLabel("Сообщение").fill("Добавьте подсказку к пещере.");
      await form.getByLabel("Email").focus();
      if (extras.feedback === "success")
        await form.getByRole("button", { name: "Отправить" }).click();
    }
  }
  await paint(page);
  const selector = extras.menu
    ? "#menu"
    : extras.feedback
      ? "#feedback"
      : extras.photo !== undefined
        ? "#lightbox"
        : "body";
  const overlay = selector !== "body";
  const layers = await page.evaluate(readLayers, { selector, overlay });
  assert.ok(layers.length, key);
  const { name, routeAlias } = await page.evaluate((screenKey) => {
    if (screenKey.startsWith("guide-")) {
      return { name: "Гайд · " + document.querySelector("#guide-details h2").textContent };
    }
    if (screenKey.startsWith("map-")) {
      const mission = document.querySelector("#map-links [aria-current] span:nth-child(2)");
      const first = document.querySelector("#place .atlas__missions a");
      const pin = document.querySelector("#map-pins [aria-current]");
      return {
        name: "Карта · " + mission.textContent,
        routeAlias: first.getAttribute("href") === "#guide-" + screenKey.slice(4)
          ? "map-" + pin.dataset.pin
          : undefined,
      };
    }
    if (screenKey.startsWith("photo-")) {
      return { name: "Галерея · " + document.querySelector("#image-title").textContent };
    }
    return {};
  }, key);
  return {
    key,
    name,
    routeAlias,
    layers,
    overlay,
    height: await page.evaluate(() => document.documentElement.scrollHeight),
  };
}

async function check(page, width) {
  await page.goto(entry);
  await paint(page);
  const fit = () => page.evaluate(() => document.documentElement.scrollWidth === innerWidth);
  assert.ok(await fit());
  assert.equal(await page.locator(".atlas__figure > img").count(), 0);
  const menuButton = page.locator("#menu-open");
  const desktopMenu = await page.evaluate(() =>
    matchMedia("(hover: hover) and (pointer: fine) and (min-width: 670px)").matches,
  );
  assert.equal(
    await menuButton.evaluate((button) => getComputedStyle(button).clipPath),
    desktopMenu ? "inset(50%)" : "none",
  );
  await page.getByRole("button", { name: "Меню", exact: true }).press("Enter");
  assert.ok(await page.locator("#menu").isVisible());
  assert.equal(await page.locator("#menu nav [aria-current]").innerText(), "История");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#menu").isVisible(), false);
  assert.equal(await page.locator("#menu-open").evaluate((button) => button === document.activeElement), true);
  await page.getByRole("button", { name: "Меню", exact: true }).press("Enter");
  await page.locator("#menu").getByRole("link", { name: "Задания", exact: true }).click();
  await page.locator("#view-guides").waitFor({ state: "visible" });
  await page.locator('#guide-links [href="#guide-cave"]').click();
  await page.locator('.guide__card [href="#map-cave"]').click();
  await page.getByRole("heading", { name: "Пещера у дома доктора" }).waitFor({ state: "visible" });
  await page.locator(".atlas__figure > img").evaluate((image) => image.decode());
  assert.ok(await fit());
  if (width === 320) {
    const map = await page.locator("#map-figure").boundingBox();
    const caption = await page.locator("#map-caption").boundingBox();
    assert.ok(map && caption && caption.y >= map.y + map.height, "Подпись должна быть под картой");

    const southPin = page.getByRole("button", { name: "Южный остров, заданий: 10", exact: true });
    await southPin.tap({ position: { x: 20, y: 38 } });
    await page.waitForURL(/#map-hoyt$/);
    await page.locator("#place").getByRole("heading", { name: "Южный остров", exact: true }).waitFor();
  }
  await page.getByRole("button", { name: "Деревня Аманаки" }).click();
  await page.locator('#place [href="#guide-amanaki"]').click();
  await page.getByRole("heading", { name: "Деревня Аманаки", exact: true }).waitFor({ state: "visible" });
  await page.goBack();
  await page.getByRole("heading", { name: "Деревня Аманаки" }).waitFor({ state: "visible" });
  await page.goto(entry + "#history");
  await page.locator("#learn").click();
  assert.equal(await page.evaluate(() => location.hash), "#timeline");
  await page.getByRole("link", { name: "Задание «Побег»", exact: true }).click();
  await page.waitForURL(/#guide-escape$/);
  await page.getByRole("heading", { name: "Побег", exact: true }).waitFor({ state: "visible" });
  await page.getByRole("link", { name: "На карте", exact: true }).click();
  await page.waitForURL(/#map-escape$/);
  const escapePin = page.getByRole("button", { name: "Лагерь Вааса" });
  assert.equal(await escapePin.getAttribute("aria-current"), "location");
  await page.getByRole("button", { name: "Деревня Аманаки" }).click();
  await escapePin.click();
  await page.locator("#place").getByRole("heading", { name: "Лагерь Вааса" }).waitFor();
  await page.locator("#place").getByRole("link", { name: "Задание «Побег»" }).click();
  await page.waitForURL(/#guide-escape$/);
  await page.locator('#guide-links [href="#guide-harvest"]').click();
  await page.getByRole("heading", { name: "Сводка" }).waitFor();
  await page.getByRole("heading", { name: "Прохождение" }).waitFor();
  await page.getByRole("link", { name: "На карте", exact: true }).click();
  await page.waitForURL(/#map-harvest$/);
  await page.locator('[data-pin="amanaki"][aria-current="location"]').waitFor({ state: "visible" });
  assert.equal(await page.locator("#place a[aria-current]").getAttribute("href"), "#guide-harvest");
  assert.equal(await page.locator("#place a").count(), 4);
  await page.getByRole("button", { name: /Пещера у дома доктора/ }).click();
  await page.locator("#place").getByRole("link", { name: "Задание «Хлопоты»" }).click();
  await page.waitForURL(/#guide-busy$/);
  await page.locator("#view-guides").waitFor({ state: "visible" });
  assert.equal(await page.locator("#guide-links a").count(), 39);
  await page.locator('#guide-links [href="#guide-finale"]').click();
  await page.getByRole("heading", { name: "Трудный выбор", exact: true }).waitFor();
  assert.equal(await page.locator("#guide-links [aria-current] .item-index__number").innerText(), "39");
  await page.getByRole("link", { name: "На карте", exact: true }).click();
  await page.waitForURL(/#map-finale$/);
  await page.getByRole("heading", { name: "Сюжетные задания · 39", exact: true }).waitFor();
  assert.equal(await page.locator("#map-links a").count(), 39);
  assert.equal(await page.locator("#place a[aria-current]").getAttribute("href"), "#guide-finale");
  assert.ok(await fit());
  if (width === 1440) {
    const mapRoutes = await page.locator("#map-links a").evaluateAll((links) => links.map((link) => link.hash));
    const guideRoutes = await page.locator("#guide-links a").evaluateAll((links) => links.map((link) => link.hash));
    assert.deepEqual(mapRoutes.map((route) => route.replace("#map-", "#guide-")), guideRoutes);
    const fromPins = [];
    for (const pin of await page.locator(".atlas__pin").all()) {
      await pin.click();
      await pin.and(page.locator('[aria-current="location"]')).waitFor();
      const links = await page.locator("#place a").evaluateAll((items) => items.map((item) => item.hash));
      assert.equal(Number(await pin.innerText()), links.length);
      fromPins.push(...links);
    }
    assert.deepEqual(fromPins.sort(), guideRoutes.toSorted());
    for (const route of mapRoutes) {
      await page.goto(entry + route);
      const guide = route.replace("#map-", "#guide-");
      await page.locator(`#map-links [href="${route}"][aria-current]`).waitFor();
      await page.locator(`#place [href="${guide}"][aria-current] + p`).waitFor();
    }
  }
  await page.goto(entry + "#history");
  assert.equal(await page.locator("#gallery-items [data-photo]").count(), 8);
  await page.getByRole("button", { name: "Увеличить: Побережье Рук" }).click();
  await page.getByRole("button", { name: "Следующее фото" }).click();
  assert.equal(await page.locator("#counter").innerText(), "2 из 8");
  await page.keyboard.press("ArrowRight");
  assert.equal(await page.locator("#counter").innerText(), "3 из 8");
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#lightbox").isVisible(), false);
  await page.locator(".site-footer [data-feedback]").click();
  await page.getByRole("button", { name: /Отправить/ }).click();
  assert.equal(await page.locator("#name-error").innerText(), "Заполни это поле.");
  await page.locator('[name="name"]').fill("Анна");
  await page.locator('[name="email"]').fill("wrong");
  await page.locator('[name="message"]').fill("Проверка прототипа");
  await page.getByRole("button", { name: /Отправить/ }).click();
  assert.equal(await page.locator("#email-error").innerText(), "Проверь адрес email.");
  await page.locator('[name="email"]').fill("anna@example.com");
  await page.getByRole("button", { name: /Отправить/ }).click();
  assert.ok(await page.getByRole("status").isVisible());
  await page.getByRole("button", { name: "Готово" }).click();
  assert.equal(await page.locator("#feedback").isVisible(), false);
  assert.ok(await fit());
  console.log("Сценарии пройдены:", width + " px");
}

async function checkFeedbackTransport(page) {
  const mockEndpoint = "https://formsubmit.co/ajax/fr3jbtest";
  let requests = 0;
  let allowFirstReply;
  const firstReply = new Promise((resolve) => {
    allowFirstReply = resolve;
  });
  await page.route(mockEndpoint, async (route) => {
    requests++;
    assert.equal(route.request().method(), "POST");
    assert.equal(route.request().headers().accept, "application/json");
    assert.match(route.request().headers()["content-type"], /^application\/x-www-form-urlencoded\b/);
    const payload = new URLSearchParams(route.request().postData());
    const pageUrl = new URL(site);
    assert.equal(payload.get("name"), "Анна");
    assert.equal(payload.get("email"), "anna@example.com");
    assert.equal(payload.get("message"), "Проверка отправки");
    assert.equal(payload.get("_url"), pageUrl.origin === "null" ? null : pageUrl.origin + pageUrl.pathname);
    if (requests === 1) {
      await firstReply;
      await route.fulfill({ status: 429, json: {}, headers: { "access-control-allow-origin": "*" } });
    } else if (requests === 2) {
      await route.abort("failed");
    } else {
      await route.fulfill({
        status: 200,
        json: { success: requests === 3 ? "false" : "true" },
        headers: { "access-control-allow-origin": "*" },
      });
    }
  });
  await page.goto(site);
  await page.locator("#feedback-form").evaluate((form) => form.removeAttribute("action"));
  await page.locator(".site-footer [data-feedback]").click();
  const name = page.locator('[name="name"]');
  const email = page.locator('[name="email"]');
  const message = page.locator('[name="message"]');
  const submit = page.locator('#feedback-form button[type="submit"]');
  const alert = page.getByRole("alert");
  assert.equal(await submit.isVisible(), false);
  assert.match(await page.locator("#feedback-copy").innerText(), /временно недоступна/i);
  assert.equal(requests, 0);
  await page.keyboard.press("Escape");
  await page
    .locator("#feedback-form")
    .evaluate((form, endpoint) => form.setAttribute("action", endpoint), mockEndpoint);
  await page.locator(".site-footer [data-feedback]").click();
  await name.fill("Анна");
  await email.fill("anna@example.com");
  await message.fill("Проверка отправки");
  await submit.click();
  assert.equal(await submit.isEnabled(), false);
  await page.locator("#feedback-form").evaluate((form) => form.requestSubmit());
  allowFirstReply();
  await alert.filter({ hasText: "Слишком много попыток" }).waitFor();
  assert.equal(requests, 1);
  assert.equal(await message.inputValue(), "Проверка отправки");
  await submit.click();
  await alert.filter({ hasText: "Не удалось связаться" }).waitFor();
  await submit.click();
  await alert.filter({ hasText: "Сервис не принял сообщение" }).waitFor();
  assert.equal(await message.inputValue(), "Проверка отправки");
  await submit.click();
  await page.getByRole("status").filter({ hasText: "Сообщение отправлено." }).waitFor();
  assert.equal(requests, 4);
  assert.equal(await message.inputValue(), "");
  console.log("Отправка: без адреса, ограничение, ошибка сети, отказ и успешный ответ проверены");
}

async function main() {
  const channel = process.env.FR3JB_BROWSER || "msedge";
  const browser =
    channel === "firefox"
      ? await firefox.launch({ headless: true })
      : await chromium.launch({ channel, headless: true });
  try {
    const foliage = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await foliage.goto(entry);
    await foliage.locator(".episode").first().scrollIntoViewIfNeeded();
    await foliage.locator(".episode.card--revealed").first().waitFor({ state: "visible" });
    await foliage.evaluate(() => window.scrollTo(0, 0));
    const edgeNav = foliage.getByRole("navigation", { name: "Быстрая навигация" });
    const leftLeaves = foliage.locator(".edge-foliage__side--left");
    const rightMotion = foliage.locator(".edge-foliage__side--right canvas");
    const leftMotion = leftLeaves.locator("canvas");
    await rightMotion.waitFor({ state: "attached" });
    const samples = await foliage.evaluateHandle(() => {
      const samples = [];
      const drawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (...args) {
        if (this.canvas.parentElement?.matches(".edge-foliage__side--right") && args.length === 9) {
          const scale = Math.min(devicePixelRatio, 2);
          const tip = args[1] + args[3] === this.canvas.width;
          const position = (args[1] + args[3] / 2) / this.canvas.width;
          if (tip || (position > 0.51 && position < 0.55)) {
            samples.push({ tip, row: args[2] / scale, offset: (args[6] - args[2]) / scale });
          }
        }
        return drawImage.apply(this, args);
      };
      return samples;
    });
    await foliage.mouse.move(800, 400);
    const firstBend = await samples.evaluate(async (rows) => {
      window.dispatchEvent(new PointerEvent("pointermove", {
        clientX: 1400, clientY: 400, pointerType: "mouse",
      }));
      await new Promise(requestAnimationFrame);
      return rows.filter(({ offset }) => Math.abs(offset) > 2);
    });
    assert.ok(firstBend.length > 0 && firstBend.every(({ tip }) => tip),
      "The frond tip should move before the inner section");
    await rightMotion.waitFor({ state: "visible" });
    assert.equal(await leftMotion.isVisible(), false);
    assert.ok(await samples.evaluate((rows) =>
      rows.some(({ tip, row, offset }) => tip && row > 300 && row < 400 && offset < -2) &&
      rows.some(({ tip, row, offset }) => tip && row > 400 && row < 500 && offset > 2),
    ));
    await foliage.waitForFunction((rows) => rows.some(({ tip, offset }) => !tip && Math.abs(offset) > 2),
      samples, { timeout: 1000 });
    await rightMotion.waitFor({ state: "hidden" });
    for (const [start, end] of [[80, 810], [810, 80]]) {
      await foliage.mouse.move(720, start);
      await rightMotion.waitFor({ state: "hidden" });
      await samples.evaluate((rows) => { rows.length = 0; });
      await foliage.mouse.move(720, end);
      await leftMotion.waitFor({ state: "visible" });
      await rightMotion.waitFor({ state: "visible" });
      assert.ok(await samples.evaluate((rows, direction) =>
        [160, 420, 710].every((height) =>
          rows.some(({ tip, row, offset }) => tip && Math.abs(row - height) < 15 && direction * offset > 2),
        ), Math.sign(end - start),
      ));
    }
    await rightMotion.waitFor({ state: "hidden" });
    await foliage.mouse.move(640, 400);
    await leftMotion.waitFor({ state: "hidden" });
    await foliage.mouse.move(50, 400, { steps: 8 });
    await leftMotion.waitFor({ state: "visible" });
    assert.equal(await rightMotion.isVisible(), false);
    await samples.dispose();
    await foliage.mouse.move(2, 350);
    await edgeNav.getByRole("link", { name: "Задания", exact: true }).click();
    await foliage.waitForURL(/#guides$/);
    await edgeNav.waitFor({ state: "hidden" });
    await foliage.mouse.move(500, 400);
    await foliage.mouse.move(2, 360);
    await leftLeaves.evaluate(async (element) => {
      await Promise.all(element.getAnimations().map((animation) => animation.finished));
    });
    assert.equal(await leftLeaves.evaluate((element) => getComputedStyle(element).opacity), "0");
    assert.equal(await edgeNav.evaluate((element) => element.getBoundingClientRect().height), 900);
    await foliage.mouse.move(700, 380);
    await edgeNav.waitFor({ state: "hidden" });
    assert.ok(Number(await leftLeaves.evaluate((element) => getComputedStyle(element).opacity)) > 0);
    await foliage.setViewportSize({ width: 390, height: 844 });
    await foliage.mouse.move(2, 360);
    await foliage.mouse.move(320, 450, { steps: 5 });
    assert.equal(await edgeNav.isVisible(), false);
    assert.equal(await leftLeaves.evaluate((element) => getComputedStyle(element).transitionDuration), "0s");
    assert.equal(await leftMotion.count(), 0);
    await foliage.close();
    for (const width of [320, 390, 768, 820, 1200, 1440]) {
      const page = await browser.newPage({
        viewport: { width, height: 900 },
        hasTouch: width === 320,
        reducedMotion: "reduce",
      });
      page.on("pageerror", (error) => {
        throw error;
      });
      await check(page, width);
      await page.close();
    }
    const feedbackPage = await browser.newPage({ reducedMotion: "reduce" });
    await checkFeedbackTransport(feedbackPage);
    await feedbackPage.close();
    if (process.argv.includes("--check-only")) return;
    const designs = [];
    const output = path.join(root, "design", "previews");
    fs.mkdirSync(output, { recursive: true });
    for (const [index, layout] of builds.entries()) {
      const page = await browser.newPage({ viewport: layout, reducedMotion: "reduce" });
      const screens = [await screen(page, "history", "history")];
      const photoCount = await page.locator("#gallery-items [data-photo]").count();
      const missions = await page
        .locator("#guide-links a")
        .evaluateAll((links) => links.map((link) => link.hash.slice("#guide-".length)));
      await page.screenshot({
        path: path.join(output, ["desktop.jpg", "tablet.jpg", "mobile.jpg"][index]),
        type: "jpeg",
        quality: 89,
      });
      for (const mission of missions)
        screens.push(await screen(page, "guide-" + mission, "guide-" + mission));
      for (const mission of missions)
        screens.push(await screen(page, "map-" + mission, "map-" + mission));
      if (index === 0) {
        await page.goto(entry + "#map-escape");
        await paint(page);
        await page.screenshot({ path: path.join(output, "map.jpg"), type: "jpeg", quality: 89 });
      }
      screens.push(await screen(page, "history", "menu", { menu: true }));
      screens.push(await screen(page, "guide-escape", "menu-guides", { menu: true }));
      screens.push(await screen(page, "map-escape", "menu-map", { menu: true }));
      for (let photo = 0; photo < photoCount; photo++) {
        screens.push(await screen(page, "history", "photo-" + photo, { photo }));
      }
      for (const state of ["default", "error", "focus", "success"]) {
        screens.push(await screen(page, "history", "feedback-" + state, { feedback: state }));
      }
      designs.push({ ...layout, screens });
      await page.close();
    }
    fs.writeFileSync(path.join(root, "figma", "screens.json"), JSON.stringify(designs));
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
