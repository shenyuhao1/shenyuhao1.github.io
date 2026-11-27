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

  /* ---------- 粉末过渡 ----------
   * 旧的天空被画到一张画布上，再从计算核心开始一粒一粒碎成粉末、被风吹散，
   * 露出底下已经换好的新天空。画布夹在背景(z0)和 3D 球(z1)之间，
   * 所以文字和大球始终清楚，碎掉的只有“天”。 */
  function paintBackdrop(context, width, height, light) {
    const linear = (degrees, stops) => {
      const angle = (degrees - 90) * Math.PI / 180;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const half = (Math.abs(width * dx) + Math.abs(height * dy)) / 2;
      const gradient = context.createLinearGradient(width / 2 - dx * half, height / 2 - dy * half, width / 2 + dx * half, height / 2 + dy * half);
      stops.forEach(([offset, color]) => gradient.addColorStop(offset, color));
      return gradient;
    };
    const radial = (px, py, rgb, alpha, stop) => {
      const cx = width * px, cy = height * py;
      const radius = Math.max(Math.hypot(cx, cy), Math.hypot(width - cx, cy), Math.hypot(cx, height - cy), Math.hypot(width - cx, height - cy));
      const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
      gradient.addColorStop(0, `rgba(${rgb},${alpha})`);
      gradient.addColorStop(stop, `rgba(${rgb},0)`);
      return gradient;
    };
    const layers = light
      ? [linear(155, [[0, "#f5faf9"], [.58, "#eaf3f4"], [1, "#dcebec"]]), radial(.18, .76, "145,211,218", .34, .38), radial(.76, .22, "255,255,255", .96, .30)]
      : [linear(155, [[0, "#070d1b"], [.55, "#050914"], [1, "#071020"]]), radial(.18, .78, "69,45,129", .2, .35), radial(.72, .22, "31,92,145", .32, .31)];
    layers.forEach(fill => {
      context.fillStyle = fill;
      context.fillRect(0, 0, width, height);
    });
  }

  function buildDust(origin, fromLight) {
    const scale = coarsePointer ? 3 : 2;           // 画布按 1/scale 分辨率模拟，再由浏览器柔和放大
    const step = 3;                                 // 每粒粉末占 step×step 个模拟像素
    const width = Math.ceil(innerWidth / scale);
    const height = Math.ceil(innerHeight / scale);
    const canvas = document.createElement("canvas");
    canvas.className = "world-dust";
    canvas.setAttribute("aria-hidden", "true");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    paintBackdrop(context, width, height, fromLight);
    const source = new Uint32Array(context.getImageData(0, 0, width, height).data.buffer);
    const output = context.createImageData(width, height);
    const pixels = new Uint32Array(output.data.buffer);

    const columns = Math.ceil(width / step);
    const rows = Math.ceil(height / step);
    const count = columns * rows;
    const ox = origin.x / scale, oy = origin.y / scale;
    const maxDistance = Math.max(Math.hypot(ox, oy), Math.hypot(width - ox, oy), Math.hypot(ox, height - oy), Math.hypot(width - ox, height - oy));
    const SPREAD = 950, JITTER = 420, LIFE_MIN = 700, LIFE_RANGE = 650;
    // 粉末燃尽前那一下的颜色：入晨是金色余烬，入夜是青色冷光
    const ember = fromLight ? [120, 225, 255] : [255, 214, 150];

    const px = new Float32Array(count), py = new Float32Array(count);
    const vx = new Float32Array(count), vy = new Float32Array(count);
    const start = new Float32Array(count), life = new Float32Array(count), seed = new Float32Array(count);
    const red = new Uint8Array(count), green = new Uint8Array(count), blue = new Uint8Array(count);
    const spark = new Uint8Array(count), active = new Uint8Array(count);
    const hash = (x, y) => {
      const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return s - Math.floor(s);
    };

    for (let row = 0, index = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++, index++) {
        const x = column * step, y = row * step;
        px[index] = x; py[index] = y;
        const color = source[Math.min(height - 1, y + 1) * width + Math.min(width - 1, x + 1)];
        red[index] = color & 255; green[index] = color >>> 8 & 255; blue[index] = color >>> 16 & 255;
        // 低频噪声让碎裂的边缘像烧焦的纸，而不是一个死板的圆
        const n = hash(Math.floor(column / 6), Math.floor(row / 6)) * .6 + hash(column, row) * .4;
        start[index] = Math.hypot(x - ox, y - oy) / maxDistance * SPREAD + n * JITTER;
        life[index] = LIFE_MIN + hash(row, column) * LIFE_RANGE;
        seed[index] = hash(column + 7, row + 3) * 6.28;
        spark[index] = hash(column + 1, row + 9) < .07 ? 1 : 0;
      }
    }

    const begin = performance.now();
    const duration = SPREAD + JITTER + LIFE_MIN + LIFE_RANGE + 60;
    let previous = begin;

    function put(x, y, size, r, g, b, a) {
      const x0 = Math.max(0, x | 0), y0 = Math.max(0, y | 0);
      const x1 = Math.min(width, (x | 0) + size), y1 = Math.min(height, (y | 0) + size);
      const value = (a << 24 | b << 16 | g << 8 | r) >>> 0;
      for (let yy = y0; yy < y1; yy++) {
        const rowStart = yy * width;
        for (let xx = x0; xx < x1; xx++) pixels[rowStart + xx] = value;
      }
    }

    function frame(now) {
      if (!canvas.isConnected) return;
      const time = now - begin;
      const dt = Math.min((now - previous) / 1000, .05);
      previous = now;
      pixels.fill(0);
      const t = time / 1000;
      for (let i = 0; i < count; i++) {
        if (time < start[i]) {
          put(px[i], py[i], step, red[i], green[i], blue[i], 255);
          continue;
        }
        const age = time - start[i];
        if (age > life[i]) continue;
        if (!active[i]) {
          active[i] = 1;
          const dx = px[i] - ox, dy = py[i] - oy;
          const length = Math.hypot(dx, dy) || 1;
          const speed = (55 + seed[i] * 22) / scale;
          vx[i] = dx / length * speed + Math.cos(seed[i] * 3) * 26 / scale;
          vy[i] = dy / length * speed - 34 / scale;
        }
        // 湍流 + 一点上升气流：粉末打着旋往上飘
        vx[i] += Math.sin(py[i] * .045 * scale + t * 2.3 + seed[i]) * 70 / scale * dt;
        vy[i] += (Math.cos(px[i] * .04 * scale + t * 1.9 + seed[i]) * 60 - 55) / scale * dt;
        px[i] += vx[i] * dt;
        py[i] += vy[i] * dt;
        const progress = age / life[i];
        const glow = spark[i] ? Math.max(0, 1 - progress * 1.4) : Math.max(0, 1 - progress * 5) * .55;
        const r = red[i] + (ember[0] - red[i]) * glow;
        const g = green[i] + (ember[1] - green[i]) * glow;
        const b = blue[i] + (ember[2] - blue[i]) * glow;
        const alpha = Math.pow(1 - progress, 1.3) * 255;
        const size = spark[i] ? 2 : Math.max(1, Math.round(step * (1 - progress * .75)));
        put(px[i], py[i], size, r, g, b, alpha | 0);
      }
      context.putImageData(output, 0, 0);
      if (time < duration) requestAnimationFrame(frame);
    }

    const backdrop = document.querySelector(".world-backdrop");
    if (backdrop) backdrop.after(canvas); else document.body.prepend(canvas);
    frame(begin);
    requestAnimationFrame(frame);
    return { duration, layer: canvas };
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
    document.body.classList.remove("is-world-changing", "sky-light", "sky-dark");
    transitioning = false;
  }

  function toggleWorld() {
    if (transitioning) return;
    transitioning = true;
    document.body.classList.add("is-world-changing");
    const origin = corePosition();
    const nextLight = !lightWorld;
    window.ComputeWorld?.execute?.(nextLight ? "dawn" : "night");

    if (reducedMotion.matches) {
      applyTheme(nextLight);
      transitioning = false;
      document.body.classList.remove("is-world-changing");
      return;
    }

    // 先铺好“旧天空”的粉末层，再在它底下把世界换掉
    const transition = buildDust(origin, lightWorld);
    // 粉末底下的天空立刻换好，碎开的地方马上能看到新世界
    document.body.classList.remove("sky-light", "sky-dark");
    document.body.classList.add(nextLight ? "sky-light" : "sky-dark");
    window.ComputeWorld?.setTheme?.(nextLight);
    window.ComputeWorld?.pulse?.();
    // 文字颜色等粉末前沿扫过首屏再换，免得深字落在还没碎掉的深色天空上
    setTimeout(() => applyTheme(nextLight), 420);
    transitionTimer = setTimeout(() => finishTransition(transition.layer), transition.duration);
  }

  function resetDark() {
    clearTimeout(transitionTimer);
    transitionTimer = 0;
    document.querySelectorAll(".world-light-wave,.world-pixels,.world-dust").forEach(layer => layer.remove());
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
