const { story, gallery, missions } = window.WIKI;
const byId = (id) => document.getElementById(id);
const svg = {
  menu: '<path d="M3 6h18M3 12h18M3 18h12"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
  flag: '<path d="M5 21V4m0 0c5-4 8 4 14 0v10c-6 4-9-4-14 0"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>'
};
for (const icon of document.querySelectorAll("[data-icon]")) {
  icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + svg[icon.dataset.icon] + '</svg>';
}
const ordinal = (index) => String(index + 1).padStart(2, "0");
const sections = ["history", "guides", "map"];
const menu = byId("menu");
const feedback = byId("feedback");
const lightbox = byId("lightbox");
const form = byId("feedback-form");
const menuButton = byId("menu-open");
let activeSection;
let photoIndex = 0;

byId("episodes").innerHTML = story.map(([number, heading, body]) =>
  '<article class="episode"><span class="episode-number">' + number + '</span><h3>' + heading + '</h3><p>' + body + '</p></article>'
).join("");

byId("gallery-items").innerHTML = gallery.map(([id, label, alt], index) =>
  '<button class="gallery-card" data-photo="' + index + '" aria-label="Увеличить: ' + label + '"><img src="assets/' + id + '.webp" width="900" height="600" loading="lazy" alt="' + alt + '"><span class="gallery-caption">' + label + '<b aria-hidden="true">↗</b></span></button>'
).join("");

function listLink(mission, index, type) {
  const label = type === "guide" ? mission.title : mission.place;
  return '<a class="number-link" href="#' + type + '-' + mission.id + '"><span class="no">' + ordinal(index) + '</span><span>' + label + '</span><span aria-hidden="true">›</span></a>';
}

byId("guide-links").innerHTML = missions.map((mission, index) => listLink(mission, index, "guide")).join("");
byId("map-links").innerHTML = missions.map((mission, index) => listLink(mission, index, "map")).join("");
byId("map-pins").innerHTML = missions.map((mission, index) =>
  '<button class="map-pin" data-pin="' + mission.id + '" aria-label="' + mission.place + '" style="left:' + mission.pos[0] + '%;top:' + mission.pos[1] + '%">' + ordinal(index) + '</button>'
).join("");

function renderGuide(mission) {
  byId("guide-details").innerHTML = '<article class="panel guide-card"><img src="assets/' + mission.art +
    '.webp" alt="" width="900" height="600"><p class="eyebrow">' + mission.en + '</p><h2>' +
    mission.title + '</h2><h3>Цель</h3><p>' + mission.goal + '</p><h3>Основные шаги</h3><ol>' +
    mission.steps.map((step) => '<li>' + step + '</li>').join("") + '</ol><p class="tip"><strong>Подсказка</strong> ' +
    mission.tip + '</p><a class="button" href="#map-' + mission.id + '">На карте <span aria-hidden="true">↗</span></a></article>';
}

function renderPlace(mission) {
  byId("place").innerHTML = '<h2>' + mission.place + '</h2><p>Задание «' + mission.title +
    '»</p><a class="button primary" href="#guide-' + mission.id + '">Открыть гайд <span aria-hidden="true">↗</span></a>';
}

function markCurrent(selector, value) {
  for (const node of document.querySelectorAll(selector)) {
    const target = node.getAttribute("href") || "#map-" + node.dataset.pin;
    if (target === value) node.setAttribute("aria-current", "location");
    else node.removeAttribute("aria-current");
  }
}

function showRoute(initial = false) {
  const hash = location.hash.slice(1);
  if (hash === "main" && activeSection) return;
  const [kind, key] = hash.split("-");
  const section = kind === "guide" || kind === "guides" ? "guides" : kind === "map" ? "map" : "history";
  const mission = missions.find(({ id }) => id === key) || missions[0];
  const sectionChanged = section !== activeSection;
  for (const id of sections) byId("view-" + id).hidden = id !== section;
  markCurrent("#menu nav a", "#" + section);

  if (section === "guides") {
    renderGuide(mission);
    markCurrent("#guide-links a", "#guide-" + mission.id);
  }
  if (section === "map") {
    const mapImage = byId("map-image");
    if (!mapImage.hasAttribute("src")) mapImage.src = "assets/rook-map.webp";
    renderPlace(mission);
    markCurrent("#map-links a, .map-pin", "#map-" + mission.id);
  }

  activeSection = section;
  if (hash === "timeline" || hash === "gallery") {
    const motion = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    byId(hash).scrollIntoView({ behavior: initial ? "auto" : motion });
  } else if (sectionChanged || hash === "history") {
    window.scrollTo(0, 0);
    if (!initial) byId("main").focus({ preventScroll: true });
  }
}

function updatePhoto(index) {
  photoIndex = (index + gallery.length) % gallery.length;
  const [id, title, alt] = gallery[photoIndex];
  byId("image-title").textContent = title;
  const picture = byId("lightbox-image");
  picture.src = "assets/" + id + ".webp";
  picture.alt = alt;
  byId("counter").textContent = (photoIndex + 1) + " из " + gallery.length;
}

function closeOnBackdrop(dialog) {
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}

function clearErrors() {
  for (const field of form.querySelectorAll("input, textarea")) {
    field.removeAttribute("aria-invalid");
    byId(field.name + "-error").textContent = "";
  }
}

menuButton.addEventListener("click", () => {
  menu.showModal();
  menuButton.setAttribute("aria-expanded", "true");
});
menu.addEventListener("close", () => menuButton.setAttribute("aria-expanded", "false"));
menu.querySelector("nav").addEventListener("click", (event) => {
  if (event.target.closest("a")) menu.close();
});
for (const dialog of [menu, lightbox, feedback]) closeOnBackdrop(dialog);
for (const button of document.querySelectorAll("[data-close]")) {
  button.addEventListener("click", () => button.closest("dialog").close());
}
for (const button of document.querySelectorAll("[data-feedback]")) {
  button.addEventListener("click", () => {
    form.reset();
    clearErrors();
    form.hidden = false;
    byId("feedback-success").hidden = true;
    feedback.showModal();
  });
}
byId("map-pins").addEventListener("click", (event) => {
  const pin = event.target.closest("[data-pin]");
  if (pin) location.hash = "map-" + pin.dataset.pin;
});
byId("gallery-items").addEventListener("click", (event) => {
  const card = event.target.closest("[data-photo]");
  if (!card) return;
  updatePhoto(Number(card.dataset.photo));
  lightbox.showModal();
});
byId("image-prev").addEventListener("click", () => updatePhoto(photoIndex - 1));
byId("image-next").addEventListener("click", () => updatePhoto(photoIndex + 1));
lightbox.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") updatePhoto(photoIndex - 1);
  if (event.key === "ArrowRight") updatePhoto(photoIndex + 1);
});

form.addEventListener("input", (event) => {
  const field = event.target;
  if (!field.value.trim() || !field.validity.valid) return;
  field.removeAttribute("aria-invalid");
  byId(field.name + "-error").textContent = "";
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  clearErrors();
  let firstInvalid;
  for (const field of form.querySelectorAll("input, textarea")) {
    if (field.value.trim() && field.validity.valid) continue;
    field.setAttribute("aria-invalid", "true");
    byId(field.name + "-error").textContent = field.validity.typeMismatch ? "Проверь адрес email." : "Заполни это поле.";
    firstInvalid ||= field;
  }
  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }
  form.hidden = true;
  const success = byId("feedback-success");
  success.hidden = false;
  success.querySelector("button").focus();
});

window.addEventListener("hashchange", () => showRoute());
showRoute(true);
