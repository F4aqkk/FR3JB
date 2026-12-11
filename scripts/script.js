const { gallery, fieldPhotos, missions, sites } = window.WIKI;
const photos = [...gallery, ...fieldPhotos];
const photoLicenses = {
  "CC0 1.0": "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC BY 2.0": "https://creativecommons.org/licenses/by/2.0/",
  "CC BY 4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC BY-SA 4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
};
const mapSites = Object.entries(sites).map(([id, site]) => ({
  id,
  ...site,
  missions: missions.filter((mission) => mission.site === id),
}));
const byId = (id) => document.getElementById(id);
const svg = {
  menu: '<path d="M3 6h18M3 12h18M3 18h12"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
  flag: '<path d="M5 21V4m0 0c5-4 8 4 14 0v10c-6 4-9-4-14 0"/>',
  map: '<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15"/>',
};
for (const icon of document.querySelectorAll("[data-icon]")) {
  icon.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    svg[icon.dataset.icon] +
    "</svg>";
}
const ordinal = (index) => String(index + 1).padStart(2, "0");
const sections = ["history", "guides", "map"];
const menu = byId("menu");
const guideLinks = byId("guide-links");
const mapLinks = byId("map-links");
const feedback = byId("feedback");
const lightbox = byId("lightbox");
const menuButton = byId("menu-open");
const edgeNav = byId("edge-nav");
const edgeLinks = edgeNav.querySelector("nav");
const edgeTrigger = edgeNav.querySelector(".edge-nav__trigger");
const edgePointer = matchMedia("(hover: hover) and (pointer: fine) and (min-width: 670px)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let activeSection;
let photoIndex = 0;
let photoTransition;
let edgeCloseTimer;

for (const link of menu.querySelectorAll("nav a")) edgeLinks.append(link.cloneNode(true));

function closeEdgeNav() {
  clearTimeout(edgeCloseTimer);
  edgeNav.classList.remove("edge-nav--open");
  document.body.classList.remove("edge-menu-open");
  edgeLinks.inert = true;
}

function scheduleEdgeClose() {
  clearTimeout(edgeCloseTimer);
  edgeCloseTimer = setTimeout(() => {
    if (!edgeLinks.contains(document.activeElement)) closeEdgeNav();
  }, 200);
}

edgeTrigger.addEventListener("pointerenter", (event) => {
  if (event.pointerType !== "mouse" || !edgePointer.matches) return;
  clearTimeout(edgeCloseTimer);
  edgeLinks.inert = false;
  edgeNav.classList.add("edge-nav--open");
  document.body.classList.add("edge-menu-open");
});
edgeTrigger.addEventListener("pointerleave", scheduleEdgeClose);
edgeLinks.addEventListener("pointerenter", () => clearTimeout(edgeCloseTimer));
edgeLinks.addEventListener("pointerleave", scheduleEdgeClose);
edgeLinks.addEventListener("focusout", scheduleEdgeClose);
edgeLinks.addEventListener("click", (event) => {
  if (!event.target.closest("a")) return;
  menuButton.focus({ preventScroll: true });
  closeEdgeNav();
});
edgePointer.addEventListener("change", closeEdgeNav);
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (menu.open) {
    menu.close();
    menuButton.focus({ preventScroll: true });
  }
  if (!edgeLinks.inert) {
    if (edgeLinks.contains(document.activeElement)) menuButton.focus({ preventScroll: true });
    closeEdgeNav();
  }
});

byId("episodes").innerHTML = missions
  .filter(({ story }) => story)
  .map(({ id, title, originalTitle = title, event, story }, index) => {
    return `<article class="episode">
      <span class="episode__number" aria-hidden="true">${ordinal(index)}</span>
      <div><h3>${event}</h3><p>${story}</p>
        <a class="text-link" href="#guide-${id}">Задание «${originalTitle}»</a>
      </div>
    </article>`;
  })
  .join("");

function renderGallery(items, startIndex, previewSuffix = "") {
  return items
    .map(
      ([id, label, alt], index) => `
        <button class="gallery__item" type="button" data-photo="${startIndex + index}"
          aria-label="Увеличить: ${label}">
          <img src="assets/${id}${previewSuffix}.webp" width="900" height="600" loading="lazy" alt="${alt}">
          <span class="gallery__caption">${label}<b aria-hidden="true">↗</b></span>
        </button>`,
    )
    .join("");
}

byId("gallery-items").innerHTML = renderGallery(gallery, 0);
byId("field-photos").innerHTML = renderGallery(fieldPhotos, gallery.length, "-preview");

// Animate each story or gallery card once, the first time it enters the viewport.
const revealCards = new IntersectionObserver(
  (entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("card--revealed");
      observer.unobserve(entry.target);
    }
  },
  { threshold: 0.12 },
);
for (const card of document.querySelectorAll(".episode, .gallery__item")) revealCards.observe(card);

function listLink(target, label, index) {
  return `<a class="item-index__link" href="#${target}">
    <span class="item-index__number">${ordinal(index)}</span><span>${label}</span>
    <span aria-hidden="true">›</span></a>`;
}

guideLinks.innerHTML = missions
  .map((mission, index) => listLink("guide-" + mission.id, mission.title, index))
  .join("");
byId("map-index-title").textContent = `Сюжетные задания · ${missions.length}`;
mapLinks.innerHTML = missions
  .map((mission, index) => listLink("map-" + mission.id, mission.title, index))
  .join("");
byId("map-pins").innerHTML = mapSites
  .map(({ id, name, pos: [left, top], missions }) => {
    const label = `${name}, заданий: ${missions.length}`;
    return `<button class="atlas__pin" type="button" data-pin="${id}" aria-label="${label}"
      style="left:${left}%;top:${top}%">${missions.length}</button>`;
  })
  .join("");

function renderGuide(mission) {
  const image = mission.art
    ? `<img src="assets/${mission.art}.webp" alt="" width="900" height="600">`
    : "";
  const tip = mission.tip
    ? `<p class="guide__tip"><strong>Подсказка.</strong> ${mission.tip}</p>`
    : "";
  const mapLink = mission.site
    ? `<a class="button" href="#map-${mission.id}">На карте</a>`
    : "";
  byId("guide-details").innerHTML = `<article class="panel guide__card">
    ${image}<p class="eyebrow">${mission.en}</p><h2>${mission.title}</h2>
    <h3>Сводка</h3><p>${mission.summary}</p>
    <h3>Цель</h3><p>${mission.goal}</p>
    <h3>Прохождение</h3><ol>${mission.steps.map((step) => `<li>${step}</li>`).join("")}</ol>
    ${tip}${mapLink}
  </article>`;
}

function renderPlace(site, selected) {
  const links = site.missions.map(({ id, title, originalTitle = title, place }) => {
    const current = id === selected.id ? ' aria-current="true"' : "";
    const detail = place ? `<p>${place}</p>` : "";
    return `<li><a href="#guide-${id}"${current}>Задание «${originalTitle}»</a>${detail}</li>`;
  });
  byId("place").innerHTML = `<h2>${site.name}</h2><ul class="atlas__missions">${links.join("")}</ul>`;
}

function markCurrent(selector, value) {
  for (const node of document.querySelectorAll(selector)) {
    const target = node.getAttribute("href") || "#map-" + node.dataset.pin;
    if (target === value) {
      if (!node.hasAttribute("aria-current")) node.setAttribute("aria-current", "location");
    } else node.removeAttribute("aria-current");
  }
}

function keepCurrentVisible(list) {
  const current = list.querySelector("[aria-current]");
  const listBounds = list.getBoundingClientRect();
  const linkBounds = current.getBoundingClientRect();
  if (linkBounds.top < listBounds.top) list.scrollTop -= listBounds.top - linkBounds.top;
  if (linkBounds.bottom > listBounds.bottom) list.scrollTop += linkBounds.bottom - listBounds.bottom;
}

function showRoute(initial = false) {
  const hash = location.hash.slice(1);
  if (hash === "main" && activeSection) return;
  const [kind, key] = hash.split("-");
  const section =
    kind === "guide" || kind === "guides" ? "guides" : kind === "map" ? "map" : "history";
  const sectionChanged = section !== activeSection;
  let detailToFocus;
  for (const id of sections) byId("view-" + id).hidden = id !== section;
  markCurrent("#menu nav a, #edge-nav nav a", "#" + section);

  if (section === "guides") {
    const mission = missions.find(({ id }) => id === key) || missions[0];
    renderGuide(mission);
    markCurrent("#guide-links a", "#guide-" + mission.id);
    keepCurrentVisible(guideLinks);
    detailToFocus = byId("guide-details").querySelector("h2");
  }
  if (section === "map") {
    const selected = missions.find(({ id }) => id === key);
    const site = mapSites.find(({ id }) => id === (selected?.site ?? key)) || mapSites[0];
    const mission = selected ?? site.missions[0];
    const mapArt = byId("map-art");
    if (mapArt) mapArt.replaceWith(mapArt.content.cloneNode(true));
    renderPlace(site, mission);
    markCurrent(".atlas__pin", "#map-" + site.id);
    markCurrent("#map-links a", "#map-" + mission.id);
    keepCurrentVisible(mapLinks);
    keepCurrentVisible(byId("place").querySelector(".atlas__missions"));
    if (mapLinks.contains(document.activeElement)) detailToFocus = byId("place").querySelector("h2");
  }

  activeSection = section;
  if (hash === "timeline" || hash === "gallery") {
    const motion = reducedMotion.matches ? "auto" : "smooth";
    byId(hash).scrollIntoView({ behavior: initial ? "auto" : motion });
  } else if (!initial && detailToFocus && key && matchMedia("(max-width: 669px)").matches) {
    detailToFocus.tabIndex = -1;
    detailToFocus.focus({ preventScroll: true });
    detailToFocus.scrollIntoView();
  } else if (sectionChanged || hash === "history" || hash === "guides" || hash === "map") {
    window.scrollTo(0, 0);
    if (!initial) byId("main").focus({ preventScroll: true });
  }
}

async function updatePhoto(index) {
  photoIndex = (index + photos.length) % photos.length;
  const [id, title, alt, credit] = photos[photoIndex];
  byId("image-title").textContent = title;
  const picture = byId("lightbox-image");
  picture.src = "assets/" + id + ".webp";
  picture.alt = alt;
  picture.classList.toggle("lightbox__photo", Boolean(credit));
  byId("image-credit").hidden = !credit;
  if (credit) {
    const sourceLink = byId("image-source");
    sourceLink.textContent = credit.author;
    sourceLink.href = credit.source;
    const licenseLink = byId("image-license");
    licenseLink.textContent = credit.license;
    licenseLink.href = photoLicenses[credit.license] ?? credit.source;
  }
  byId("counter").textContent = photoIndex + 1 + " из " + photos.length;
  photoTransition?.cancel();
  if (!lightbox.open || reducedMotion.matches) return;
  const source = picture.src;
  try {
    await picture.decode();
  } catch {
    return;
  }
  if (picture.src === source && lightbox.open && !reducedMotion.matches) {
    photoTransition = picture.animate([{ opacity: 0.55 }, { opacity: 1 }], {
      duration: 180,
      easing: "ease-out",
    });
  }
}

reducedMotion.addEventListener("change", () => photoTransition?.cancel());
lightbox.addEventListener("close", () => photoTransition?.cancel());

function closeOnBackdrop(dialog) {
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    )
      dialog.close();
  });
}

menuButton.addEventListener("click", () => {
  closeEdgeNav();
  if (menu.open) {
    menu.close();
    return;
  }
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
byId("map-pins").addEventListener("click", (event) => {
  const pin = event.target.closest("[data-pin]");
  if (pin) location.hash = "map-" + pin.dataset.pin;
});
byId("view-history").addEventListener("click", (event) => {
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

window.addEventListener("hashchange", () => showRoute());
showRoute(true);
