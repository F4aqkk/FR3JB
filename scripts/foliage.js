(() => {
  const enabled = matchMedia(
    "(min-width: 670px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
  );
  const sides = [...document.querySelectorAll(".edge-foliage__side")];
  const stripHeight = 6;
  const responseRadius = 110;
  const texture = new Image();
  texture.src = new URL("../assets/palm-fronds.webp?v=sage", document.currentScript.src);
  let previous;
  let frame = 0;
  let lastFrame = 0;
  let leaves = [];

  function prepare() {
    reset();
    if (!enabled.matches || !texture.naturalWidth) return;
    leaves = sides.map((side) => {
      const bounds = side.getBoundingClientRect();
      const width = Math.round(bounds.width);
      const height = Math.ceil(bounds.height);
      const tileHeight = width * texture.height / texture.width;
      const offset = parseFloat(getComputedStyle(side).getPropertyValue("--frond-offset")) || 0;
      const canvas = document.createElement("canvas");
      const backing = document.createElement("canvas");
      const scale = Math.min(devicePixelRatio, 2);
      backing.width = canvas.width = Math.round(width * scale);
      backing.height = canvas.height = Math.round(height * scale);
      const buffer = backing.getContext("2d");
      buffer.scale(scale, scale);
      for (let y = offset - tileHeight; y < height; y += tileHeight) {
        buffer.drawImage(texture, 0, y, width, tileHeight);
      }
      const context = canvas.getContext("2d");
      context.scale(scale, scale);
      canvas.hidden = true;
      side.append(canvas);
      const offsets = new Float64Array(Math.ceil(height / stripHeight) + 1);
      return { canvas, backing, context, width, height, scale, offsets };
    });
  }

  function paint(time) {
    const decay = Math.exp(-Math.max(0, time - lastFrame) / 185);
    lastFrame = time;
    let moving = false;
    for (const leaf of leaves) {
      const { canvas, backing, context, width, height, scale, offsets } = leaf;
      for (let i = 0; i < offsets.length; i++) offsets[i] *= decay;
      if (!offsets.some((offset) => Math.abs(offset) >= 0.25)) {
        offsets.fill(0);
        canvas.hidden = true;
        continue;
      }
      moving = true;
      canvas.hidden = false;
      context.clearRect(0, 0, width, height);
      // Share strip boundaries so individual fronds bend without tearing the texture.
      let top = Math.round(offsets[0] * scale) / scale;
      for (let i = 1; i < offsets.length; i++) {
        const start = (i - 1) * stripHeight;
        const end = Math.min(i * stripHeight, height);
        const sourceTop = Math.round(start * scale);
        const sourceBottom = Math.round(end * scale);
        const bottom = Math.max(top, Math.round((end + offsets[i]) * scale) / scale);
        if (bottom > top) {
          context.drawImage(backing, 0, sourceTop, backing.width, sourceBottom - sourceTop,
            0, top, width, bottom - top);
        }
        top = bottom;
      }
    }
    frame = moving ? requestAnimationFrame(paint) : 0;
  }

  function nudge(event) {
    if (!leaves.length || event.pointerType !== "mouse") return;
    const prior = previous;
    previous = { x: event.clientX, y: event.clientY };
    if (!prior) return;
    const dx = previous.x - prior.x;
    const dy = previous.y - prior.y;
    if (!dx && !dy) return;
    for (const [index, leaf] of leaves.entries()) {
      const distance = index === 0 ? previous.x : innerWidth - previous.x;
      const near = Math.max(0, 1 - distance / Math.max(260, innerWidth * 0.35));
      const approach = Math.max(0, index === 0 ? -dx : dx);
      const spread = Math.min(28, approach * near * 0.7);
      const drift = Math.max(-20, Math.min(20, dy * (0.28 + near * 0.35)));
      const first = Math.min(prior.y, previous.y);
      const last = Math.max(prior.y, previous.y);
      for (let i = 0; i < leaf.offsets.length; i++) {
        const y = Math.min(i * stripHeight, leaf.height);
        const distance = Math.max(first - y, 0, y - last) / responseRadius;
        const weight = Math.exp(-distance * distance * 2);
        const split = Math.tanh((y - previous.y) / 46);
        const impulse = weight * (drift + spread * split);
        // Leave a decaying bend in each strip the pointer has passed.
        leaf.offsets[i] = Math.max(-30, Math.min(30, leaf.offsets[i] + impulse));
      }
    }
    if (!frame) {
      lastFrame = performance.now();
      frame = requestAnimationFrame(paint);
    }
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = undefined;
    for (const leaf of leaves) leaf.canvas.remove();
    leaves = [];
  }

  texture.addEventListener("load", prepare);
  window.addEventListener("pointermove", nudge, { passive: true });
  window.addEventListener("resize", prepare);
  window.addEventListener("blur", prepare);
  enabled.addEventListener("change", prepare);
})();
