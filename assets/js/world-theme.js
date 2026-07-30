(() => {
  const coarsePointer = matchMedia("(pointer: coarse)").matches;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const protectedSelector = [
    "a",
    "button",
    "input",
    "textarea",
    "select",
    "video",
    "dialog",
    "[contenteditable]",
    ".portrait-wrap",
    ".haishen-home",
    ".haishen-door"
  ].join(",");
  let lightWorld = document.body.classList.contains("theme-light");
  let transitioning = false;
  let hoverCore = false;
  let transitionTimer = 0;

  const hint = document.createElement("div");
  hint.className = "core-hint";
  hint.setAttribute("aria-hidden", "true");
  hint.innerHTML = "<span></span><strong>点击释放晨光</strong>";
  document.body.append(hint);

  const keyboardToggle = document.createElement("button");
  keyboardToggle.className = "core-keyboard-toggle";
  keyboardToggle.type = "button";
  keyboardToggle.textContent = "切换计算核心的昼夜状态";
  keyboardToggle.setAttribute("aria-label", "切换到晨光计算核心");
  document.body.append(keyboardToggle);

  function isProtectedTarget(target) {
    return target instanceof Element && Boolean(target.closest(protectedSelector));
  }

  function corePosition() {
    return window.ComputeWorld?.getScreenPosition?.() || {
      x: innerWidth * .77,
      y: innerHeight * .34
    };
  }

  function positionHint() {
    const position = corePosition();
    hint.style.left = `${Math.min(innerWidth - 150, position.x + Math.min(innerWidth, innerHeight) * .12)}px`;
    hint.style.top = `${Math.min(innerHeight - 54, position.y + Math.min(innerWidth, innerHeight) * .16)}px`;
  }

  function lightBackdrop() {
    return "radial-gradient(circle at 76% 22%,rgba(255,255,255,.96),transparent 30%),radial-gradient(circle at 18% 76%,rgba(145,211,218,.34),transparent 38%),linear-gradient(155deg,#f5faf9 0%,#eaf3f4 58%,#dcebec 100%)";
  }

  function buildLightWave(origin) {
    const wave = document.createElement("div");
    wave.className = "world-light-wave";
    wave.setAttribute("aria-hidden", "true");
    wave.style.setProperty("--wave-x", `${origin.x}px`);
    wave.style.setProperty("--wave-y", `${origin.y}px`);
    document.body.append(wave);
    requestAnimationFrame(() => wave.classList.add("is-expanding"));
    return { duration: 1700, layer: wave };
  }

  function buildPixels(origin) {
    const layer = document.createElement("div");
    layer.className = "world-pixels";
    layer.setAttribute("aria-hidden", "true");

    const cellSize = coarsePointer
      ? Math.max(innerWidth / 8, innerHeight / 11)
      : Math.max(innerWidth / 16, innerHeight / 10);
    const columns = Math.ceil(innerWidth / cellSize);
    const rows = Math.ceil(innerHeight / cellSize);
    const maxDistance = Math.max(
      Math.hypot(origin.x, origin.y),
      Math.hypot(innerWidth - origin.x, origin.y),
      Math.hypot(origin.x, innerHeight - origin.y),
      Math.hypot(innerWidth - origin.x, innerHeight - origin.y)
    );
    const background = lightBackdrop();
    let lastDelay = 0;

    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        const left = Math.floor(column * cellSize);
        const top = Math.floor(row * cellSize);
        const width = Math.ceil(Math.min(cellSize + 1, innerWidth - left + 1));
        const height = Math.ceil(Math.min(cellSize + 1, innerHeight - top + 1));
        const centerX = left + width / 2;
        const centerY = top + height / 2;
        const distance = Math.hypot(centerX - origin.x, centerY - origin.y);
        const edgeFirst = 1 - Math.min(distance / maxDistance, 1);
        const jitter = ((row * 19 + column * 31) % 13) * 8;
        const delay = edgeFirst * 760 + jitter;
        const pixel = document.createElement("span");
        pixel.className = "world-pixel";
        pixel.style.left = `${left}px`;
        pixel.style.top = `${top}px`;
        pixel.style.width = `${width}px`;
        pixel.style.height = `${height}px`;
        pixel.style.backgroundImage = background;
        pixel.style.backgroundSize = `${innerWidth}px ${innerHeight}px`;
        pixel.style.backgroundPosition = `${-left}px ${-top}px`;
        pixel.style.setProperty("--delay", `${delay}ms`);
        pixel.style.setProperty("--flip-x", `${(row + column) % 3 === 0 ? 88 : 0}deg`);
        pixel.style.setProperty("--flip-y", `${(row + column) % 3 === 0 ? 0 : (column % 2 ? -92 : 92)}deg`);
        layer.append(pixel);
        lastDelay = Math.max(lastDelay, delay);
      }
    }

    document.body.append(layer);
    requestAnimationFrame(() => layer.classList.add("is-turning"));
    return { duration: lastDelay + 800, layer };
  }

  function updateGiscusTheme() {
    const frame = document.querySelector("iframe.giscus-frame");
    frame?.contentWindow?.postMessage({
      giscus: {
        setConfig: {
          theme: lightWorld ? "light" : "dark_dimmed"
        }
      }
    }, "https://giscus.app");
  }

  function applyTheme(light) {
    lightWorld = light;
    document.body.classList.toggle("theme-light", lightWorld);
    window.ComputeWorld?.setTheme?.(lightWorld);
    window.ComputeWorld?.pulse?.();
    keyboardToggle.setAttribute(
      "aria-label",
      lightWorld ? "切换回暗夜计算核心" : "切换到晨光计算核心"
    );
    hint.querySelector("strong").textContent = lightWorld ? "点击坠入暗夜" : "点击释放晨光";
    updateGiscusTheme();
  }

  function finishTransition(layer) {
    clearTimeout(transitionTimer);
    transitionTimer = 0;
    layer.remove();
    document.body.classList.remove("is-world-changing");
    transitioning = false;
  }

  function toggleWorld() {
    if (transitioning) return;
    transitioning = true;
    document.body.classList.add("is-world-changing");
    const origin = corePosition();
    const transition = lightWorld ? buildPixels(origin) : buildLightWave(origin);
    const nextLight = !lightWorld;
    window.ComputeWorld?.execute?.(nextLight ? "dawn" : "night");

    if (reducedMotion.matches) {
      applyTheme(nextLight);
      transitionTimer = setTimeout(() => finishTransition(transition.layer), 80);
      return;
    }

    if (nextLight) {
      window.ComputeWorld?.pulse?.();
      setTimeout(() => applyTheme(true), 120);
    } else {
      requestAnimationFrame(() => applyTheme(false));
    }
    transitionTimer = setTimeout(() => finishTransition(transition.layer), transition.duration);
  }

  function resetDark() {
    clearTimeout(transitionTimer);
    transitionTimer = 0;
    document.querySelectorAll(".world-light-wave,.world-pixels").forEach(layer => layer.remove());
    document.body.classList.remove("is-world-changing");
    transitioning = false;
    applyTheme(false);
  }

  function setCoreHover(hovered) {
    if (hoverCore === hovered) return;
    hoverCore = hovered;
    document.body.classList.toggle("core-hover", hovered);
    window.ComputeWorld?.setHover?.(hovered);
    positionHint();
  }

  addEventListener("pointermove", event => {
    window.ComputeWorld?.setPointer?.(event.clientX, event.clientY);
    if (transitioning || isProtectedTarget(event.target)) {
      setCoreHover(false);
      return;
    }
    setCoreHover(Boolean(window.ComputeWorld?.hitTest?.(event.clientX, event.clientY)));
  }, { passive: true });

  addEventListener("click", event => {
    if (transitioning || isProtectedTarget(event.target)) return;
    if (window.ComputeWorld?.hitTest?.(event.clientX, event.clientY)) toggleWorld();
  });

  keyboardToggle.addEventListener("click", toggleWorld);
  keyboardToggle.addEventListener("focus", () => {
    document.body.classList.add("core-keyboard-focus");
    positionHint();
  });
  keyboardToggle.addEventListener("blur", () => document.body.classList.remove("core-keyboard-focus"));
  addEventListener("resize", positionHint);
  addEventListener("compute-world-ready", positionHint);
  window.WorldTheme = {
    resetDark,
    get isLight() {
      return lightWorld;
    }
  };
  positionHint();
})();
