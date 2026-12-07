(() => {
  const enabled = matchMedia(
    "(min-width: 670px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
  );
  const sides = [...document.querySelectorAll(".edge-foliage__side")];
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
      return { canvas, backing, context, width, height, scale, spread: 0, drift: 0 };
    });
  }

  function paint(time) {
    const decay = Math.exp(-Math.max(0, time - lastFrame) / 185);
    lastFrame = time;
    let moving = false;
    for (const leaf of leaves) {
      const { canvas, backing, context, width, height, scale } = leaf;
      leaf.spread *= decay;
      leaf.drift *= decay;
      if (Math.abs(leaf.drift) + leaf.spread < 0.25) {
        canvas.hidden = true;
        continue;
      }
      moving = true;
      canvas.hidden = false;
      context.clearRect(0, 0, width, height);
      // Warp neighbouring rows together so the painted fronds stay continuous.
      const radius = 110;
      let top = 0;
      for (let y = 6; y < height + 6; y += 6) {
        const end = Math.min(y, height);
        const distance = (end - previous.y) / radius;
        const weight = Math.exp(-distance * distance);
        const edgeFade = Math.min(1, end / 90, (height - end) / 90);
        const displaced = end + edgeFade * weight *
          (leaf.drift + leaf.spread * Math.tanh(distance * 3));
        const bottom = Math.round(displaced * scale) / scale;
        const start = y - 6;
        context.drawImage(backing, 0, start * scale, backing.width, (end - start) * scale,
          0, top, width, bottom - top);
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
    for (const [index, leaf] of leaves.entries()) {
      const distance = index === 0 ? previous.x : innerWidth - previous.x;
      const near = Math.max(0, 1 - distance / Math.max(260, innerWidth * 0.35));
      const approach = Math.max(0, index === 0 ? -dx : dx);
      leaf.spread = Math.min(35, leaf.spread + approach * near * 0.85);
      leaf.drift = Math.max(-24, Math.min(24, leaf.drift + dy * (0.16 + near * 0.45)));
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
