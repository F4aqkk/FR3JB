(() => {
  const enabled = matchMedia(
    "(min-width: 670px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
  );
  const sides = [...document.querySelectorAll(".edge-foliage__side")];
  const stripHeight = 6;
  const columnWidth = 5;
  const bendSteps = 8;
  // The shorter frond reaches about three quarters of the texture's width.
  const tipStart = 0.75;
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
      canvas.hidden = true;
      side.append(canvas);
      const rows = Math.ceil(height / stripHeight) + 1;
      const bends = Array.from({ length: bendSteps + 1 }, () => new Float64Array(rows));
      const shifts = new Int32Array(rows);
      const visibleWidth = Math.min(bounds.right, innerWidth) - Math.max(bounds.left, 0);
      const columns = [];
      for (let x = Math.max(0, Math.floor(width - visibleWidth)); x < width; x += columnWidth) {
        const end = Math.min(x + columnWidth, width);
        const position = Math.min(1, (x + end) / (2 * width * tipStart));
        const step = position * bendSteps;
        const lower = Math.min(Math.floor(step), bendSteps - 1);
        const left = Math.round(x * scale);
        columns.push({
          left,
          width: Math.round(end * scale) - left,
          position,
          before: bends[lower],
          after: bends[lower + 1],
          blend: step - lower,
        });
      }
      return { canvas, backing, context, height, scale, bends, shifts, columns };
    });
  }

  function paintColumn(leaf, column) {
    const { backing, context, height, scale, shifts } = leaf;
    const { left, width, position, before, after, blend } = column;
    let first = shifts.length;
    let last = -1;
    for (let i = 0; i < shifts.length; i++) {
      const bend = before[i] + (after[i] - before[i]) * blend;
      shifts[i] = Math.round(bend * position * scale);
      if (shifts[i]) {
        first = Math.min(first, i);
        last = i;
      }
    }
    if (last < 0) return;

    const start = Math.max(0, first - 1);
    const end = Math.min(shifts.length - 1, last + 1);
    let sourceTop = Math.round(start * stripHeight * scale);
    const clearBottom = Math.round(Math.min(end * stripHeight, height) * scale);
    context.clearRect(left, sourceTop, width, clearBottom - sourceTop);
    let top = sourceTop + shifts[start];
    // Share successive strip boundaries so the texture stays connected.
    for (let i = start + 1; i <= end; i++) {
      const sourceBottom = Math.round(Math.min(i * stripHeight, height) * scale);
      const bottom = Math.min(clearBottom, Math.max(top, sourceBottom + shifts[i]));
      if (bottom > top) {
        context.drawImage(backing, left, sourceTop, width, sourceBottom - sourceTop,
          left, top, width, bottom - top);
      }
      sourceTop = sourceBottom;
      top = bottom;
    }
  }

  function paint(time) {
    const elapsed = Math.max(0, time - lastFrame);
    const decay = Math.exp(-elapsed / 185);
    const follow = 1 - Math.exp(-Math.min(elapsed, 32) / 26);
    lastFrame = time;
    let moving = false;
    for (const leaf of leaves) {
      const { canvas, backing, context, bends, columns } = leaf;
      // Work from the base out so each step follows the previous frame closer to the tip.
      for (let step = 1; step < bendSteps; step++) {
        const current = bends[step];
        const outer = bends[step + 1];
        for (let i = 0; i < current.length; i++) current[i] += (outer[i] - current[i]) * follow;
      }
      const tip = bends[bendSteps];
      for (let i = 0; i < tip.length; i++) tip[i] *= decay;
      if (!bends.some((rows) => rows.some((offset) => Math.abs(offset) >= 0.25))) {
        for (const rows of bends) rows.fill(0);
        canvas.hidden = true;
        continue;
      }
      moving = true;
      canvas.hidden = false;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(backing, 0, 0);
      for (const column of columns) paintColumn(leaf, column);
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
      const tip = leaf.bends[bendSteps];
      for (let i = 0; i < tip.length; i++) {
        const y = Math.min(i * stripHeight, leaf.height);
        const distance = Math.max(first - y, 0, y - last) / responseRadius;
        const weight = Math.exp(-distance * distance * 2);
        const split = Math.tanh((y - previous.y) / 46);
        const impulse = weight * (drift + spread * split);
        tip[i] = Math.max(-30, Math.min(30, tip[i] + impulse));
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
