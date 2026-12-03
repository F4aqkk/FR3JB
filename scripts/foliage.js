(() => {
  const enabled = matchMedia(
    "(min-width: 670px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
  );
  const leaves = [...document.querySelectorAll(".edge-foliage__side")].map((element, index) => ({
    element,
    side: index === 0 ? 1 : -1,
    tilt: 0,
    velocity: 0,
  }));
  let frame = 0;
  let lastFrame = 0;
  let previousPointer;

  function paint(time) {
    const step = Math.min((time - lastFrame) / 16.7, 2);
    lastFrame = time;
    let moving = false;
    for (const leaf of leaves) {
      leaf.velocity = (leaf.velocity - leaf.tilt * 0.095 * step) * Math.pow(0.83, step);
      leaf.tilt = Math.max(-12, Math.min(12, leaf.tilt + leaf.velocity * step));
      if (Math.abs(leaf.tilt) < 0.05 && Math.abs(leaf.velocity) < 0.05) {
        leaf.tilt = leaf.velocity = 0;
      } else {
        moving = true;
      }
      leaf.element.style.setProperty("--frond-sway", leaf.tilt.toFixed(2));
    }
    frame = moving ? requestAnimationFrame(paint) : 0;
  }

  function nudge(event) {
    if (!enabled.matches || event.pointerType !== "mouse") return;
    const prior = previousPointer;
    previousPointer = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    if (!prior || event.timeStamp - prior.time > 180) return;

    const dx = event.clientX - prior.x;
    const dy = event.clientY - prior.y;
    if (!dx && !dy) return;
    for (const leaf of leaves) {
      const edgeDistance = leaf.side === 1 ? event.clientX : innerWidth - event.clientX;
      const strength = 0.28 + 0.72 * Math.max(0, 1 - edgeDistance / (innerWidth * 0.55));
      const impulse = (dy * 0.055 + dx * leaf.side * 0.033) * strength;
      leaf.velocity = Math.max(-3.8, Math.min(3.8, leaf.velocity + impulse));
    }
    if (frame) return;
    lastFrame = performance.now();
    frame = requestAnimationFrame(paint);
  }

  function reset() {
    cancelAnimationFrame(frame);
    frame = 0;
    previousPointer = undefined;
    for (const leaf of leaves) {
      leaf.velocity = leaf.tilt = 0;
      leaf.element.style.removeProperty("--frond-sway");
    }
  }

  window.addEventListener("pointermove", nudge, { passive: true });
  window.addEventListener("blur", reset);
  enabled.addEventListener("change", reset);
})();
