import * as THREE from "../vendor/three/three.module.min.js";

const canvas = document.getElementById("space");
const motionQuery = matchMedia("(prefers-reduced-motion: reduce)");
const coarsePointer = matchMedia("(pointer: coarse)").matches;

if (!canvas) {
  throw new Error("The compute-world canvas is missing.");
}

let renderer;

try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: !coarsePointer,
    powerPreference: "high-performance"
  });
} catch (error) {
  document.documentElement.classList.add("no-webgl");
  console.warn("Three.js background unavailable; using the CSS fallback.", error);
}

if (renderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, .1, 50);
  const world = new THREE.Group();
  const core = new THREE.Group();
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  const projectedCore = new THREE.Vector3();
  const hitTargets = [];
  const ringMeshes = [];
  const nodeMeshes = [];
  const materials = {};
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const state = { light: 0, targetLight: 0, hover: 0, targetHover: 0, pulse: 0 };
  let animationFrame = 0;
  let lastFrame = 0;
  let elapsedTime = 0;
  let resizeTimer = 0;

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarsePointer ? 1.15 : 1.55));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = !coarsePointer;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  camera.position.set(0, 0, 8);
  camera.lookAt(0, 0, 0);
  scene.fog = new THREE.FogExp2(0x06101f, .052);
  scene.add(world);
  world.add(core);

  function makeEnvironmentTexture() {
    const environmentCanvas = document.createElement("canvas");
    environmentCanvas.width = 512;
    environmentCanvas.height = 256;
    const context = environmentCanvas.getContext("2d");
    const gradient = context.createLinearGradient(0, 0, 512, 256);
    gradient.addColorStop(0, "#07111e");
    gradient.addColorStop(.32, "#2e6888");
    gradient.addColorStop(.58, "#d8f6ff");
    gradient.addColorStop(.72, "#514b7c");
    gradient.addColorStop(1, "#050812");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 512, 256);
    const texture = new THREE.CanvasTexture(environmentCanvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function makeGlowTexture() {
    const glowCanvas = document.createElement("canvas");
    glowCanvas.width = 128;
    glowCanvas.height = 128;
    const context = glowCanvas.getContext("2d");
    const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, "rgba(220,250,255,1)");
    gradient.addColorStop(.13, "rgba(88,218,255,.9)");
    gradient.addColorStop(.42, "rgba(82,153,255,.25)");
    gradient.addColorStop(1, "rgba(30,70,140,0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(glowCanvas);
  }

  function makeTerminalTexture() {
    const terminalCanvas = document.createElement("canvas");
    terminalCanvas.width = 1024;
    terminalCanvas.height = 220;
    const context = terminalCanvas.getContext("2d");
    const texture = new THREE.CanvasTexture(terminalCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return { canvas: terminalCanvas, context, texture };
  }

  scene.environment = makeEnvironmentTexture();
  const glowTexture = makeGlowTexture();
  const terminalSurface = makeTerminalTexture();
  let terminalCommand = "BRIGHT_THE_WORLD();";
  let terminalTyped = 0;
  let terminalNextType = 0;
  let terminalHoldUntil = 0;
  let terminalOverrideUntil = 0;
  let terminalOverride = "";
  let terminalDetail = "DAWN_WAVE: STANDBY";
  let terminalLastFrame = "";

  function drawTerminal(command, detail) {
    const context = terminalSurface.context;
    const canvas = terminalSurface.canvas;
    // 曲面大字：画布放大到 1024 宽、指令字号 70px，再加一圈辉光，贴到球面后依然清楚
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.textBaseline = "alphabetic";
    context.fillStyle = "rgba(255,255,255,.75)";
    context.font = "700 26px Consolas, Menlo, monospace";
    context.fillText("WORLD.CORE // C-1687", 40, 40);
    context.fillStyle = "#ffffff";
    context.shadowColor = "#ffffff";
    context.shadowBlur = 28;
    context.font = "800 78px Consolas, Menlo, monospace";
    context.fillText(command, 40, 140);
    context.shadowBlur = 8;
    context.fillText(command, 40, 140);
    context.shadowBlur = 0;
    context.fillStyle = "rgba(255,255,255,.8)";
    context.font = "700 26px Consolas, Menlo, monospace";
    context.fillText(detail, 40, 198);
    terminalSurface.texture.needsUpdate = true;
  }

  function executeTerminal(direction) {
    terminalOverride = "> EXECUTING... █";
    terminalDetail = direction === "dawn" ? "DAWN_WAVE: READY" : "PIXEL_FOLD: READY";
    terminalOverrideUntil = performance.now() + 1050;
    terminalLastFrame = "";
  }

  function updateTerminal(time) {
    if (time < terminalOverrideUntil) {
      const frame = `${terminalOverride}|${terminalDetail}`;
      if (frame !== terminalLastFrame) {
        drawTerminal(terminalOverride, terminalDetail);
        terminalLastFrame = frame;
      }
      return;
    }

    const nextCommand = state.targetLight > .5 ? "DIM_THE_WORLD();" : "BRIGHT_THE_WORLD();";
    const nextDetail = state.targetLight > .5 ? "PIXEL_FOLD: STANDBY" : "DAWN_WAVE: STANDBY";
    if (terminalCommand !== nextCommand || terminalOverride) {
      terminalCommand = nextCommand;
      terminalDetail = nextDetail;
      terminalTyped = 0;
      terminalNextType = time;
      terminalHoldUntil = 0;
      terminalOverride = "";
    }

    if (time >= terminalNextType) {
      if (terminalTyped < terminalCommand.length) {
        terminalTyped += 1;
        terminalNextType = time + (state.hover > .2 ? 42 : 74);
      } else if (!terminalHoldUntil) {
        terminalHoldUntil = time + 2600;
      } else if (time >= terminalHoldUntil) {
        terminalTyped = 0;
        terminalHoldUntil = 0;
        terminalNextType = time + 360;
      }
    }

    const cursor = Math.floor(time / 430) % 2 ? "█" : " ";
    const command = `> ${terminalCommand.slice(0, terminalTyped)}${cursor}`;
    const frame = `${command}|${terminalDetail}`;
    if (frame !== terminalLastFrame) {
      drawTerminal(command, terminalDetail);
      terminalLastFrame = frame;
    }
  }

  const starCount = coarsePointer ? 70 : 160;
  const starPositions = new Float32Array(starCount * 3);
  let starSeed = 1687;
  const seededRandom = () => {
    starSeed = starSeed * 16807 % 2147483647;
    return (starSeed - 1) / 2147483646;
  };
  for (let index = 0; index < starCount; index++) {
    starPositions[index * 3] = (seededRandom() - .5) * 11;
    starPositions[index * 3 + 1] = (seededRandom() - .5) * 6.2;
    starPositions[index * 3 + 2] = seededRandom() * 4 - 3;
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
  materials.stars = new THREE.PointsMaterial({
    map: glowTexture,
    color: 0x8ddfff,
    size: coarsePointer ? .052 : .068,
    sizeAttenuation: true,
    transparent: true,
    opacity: .82,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const starField = new THREE.Points(starGeometry, materials.stars);
  starField.rotation.z = -.04;
  scene.add(starField);

  const networkCount = coarsePointer ? 44 : 82;
  const networkPositions = new Float32Array(networkCount * 3);
  const networkVelocities = new Float32Array(networkCount * 2);
  for (let index = 0; index < networkCount; index++) {
    networkPositions[index * 3] = (seededRandom() - .5) * 9.6;
    networkPositions[index * 3 + 1] = (seededRandom() - .5) * 5.4;
    networkPositions[index * 3 + 2] = seededRandom() * 1.8 - 1.8;
    networkVelocities[index * 2] = (seededRandom() - .5) * .17;
    networkVelocities[index * 2 + 1] = (seededRandom() - .5) * .17;
  }
  const networkGeometry = new THREE.BufferGeometry();
  const networkPositionAttribute = new THREE.BufferAttribute(networkPositions, 3);
  networkPositionAttribute.setUsage(THREE.DynamicDrawUsage);
  networkGeometry.setAttribute("position", networkPositionAttribute);
  materials.networkNode = new THREE.PointsMaterial({
    map: glowTexture,
    color: 0x74deff,
    size: coarsePointer ? .055 : .075,
    sizeAttenuation: true,
    transparent: true,
    opacity: .9,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const networkNodes = new THREE.Points(networkGeometry, materials.networkNode);
  scene.add(networkNodes);

  const maxLineVertices = networkCount * (networkCount - 1);
  const linePositions = new Float32Array(maxLineVertices * 3);
  const lineGeometry = new THREE.BufferGeometry();
  const linePositionAttribute = new THREE.BufferAttribute(linePositions, 3);
  linePositionAttribute.setUsage(THREE.DynamicDrawUsage);
  lineGeometry.setAttribute("position", linePositionAttribute);
  materials.networkLine = new THREE.LineBasicMaterial({
    color: 0x54c2ff,
    transparent: true,
    opacity: .2,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const networkLines = new THREE.LineSegments(lineGeometry, materials.networkLine);
  scene.add(networkLines);
  // 满屏连线是最“模板感”的元素，关掉，只留星点和大球
  networkNodes.visible = false;
  networkLines.visible = false;

  materials.terminal = new THREE.MeshBasicMaterial({
    map: terminalSurface.texture,
    color: 0x78e7ff,
    transparent: true,
    opacity: 1,
    depthTest: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2
  });
  // 字带正对镜头（球面正前方是 phi = π/2），横跨约 92°，上下在赤道略偏上
  const terminalProjection = new THREE.Mesh(
    new THREE.SphereGeometry(1.06, 72, 20, Math.PI / 2 - .72, 1.44, 1.06, .46),
    materials.terminal
  );
  terminalProjection.rotation.z = -.035;
  terminalProjection.renderOrder = 4;
  core.add(terminalProjection);

  materials.shell = new THREE.MeshPhysicalMaterial({
    color: 0x173250,
    metalness: .08,
    roughness: .08,
    transmission: .78,
    thickness: 1.8,
    ior: 1.46,
    clearcoat: 1,
    clearcoatRoughness: .06,
    transparent: true,
    opacity: .94,
    envMapIntensity: 1.45
  });
  const shell = new THREE.Mesh(
    new THREE.SphereGeometry(1.02, coarsePointer ? 40 : 64, coarsePointer ? 24 : 40),
    materials.shell
  );
  shell.castShadow = !coarsePointer;
  shell.receiveShadow = true;
  core.add(shell);
  hitTargets.push(shell);

  materials.inner = new THREE.MeshStandardMaterial({
    color: 0x123a62,
    metalness: .32,
    roughness: .28,
    emissive: 0x075d88,
    emissiveIntensity: .72,
    flatShading: true
  });
  const innerGeometry = new THREE.IcosahedronGeometry(.73, coarsePointer ? 1 : 2);
  const inner = new THREE.Mesh(innerGeometry, materials.inner);
  inner.castShadow = !coarsePointer;
  core.add(inner);

  materials.wire = new THREE.MeshBasicMaterial({
    color: 0x74ddff,
    wireframe: true,
    transparent: true,
    opacity: .18,
    blending: THREE.AdditiveBlending
  });
  const innerWire = new THREE.Mesh(innerGeometry, materials.wire);
  innerWire.scale.setScalar(1.018);
  core.add(innerWire);

  const ringSettings = [
    { radius: 1.38, tube: .055, rotation: [.38, .22, .18], speed: .10 },
    { radius: 1.57, tube: .042, rotation: [1.12, -.34, -.24], speed: -.075 },
    { radius: 1.73, tube: .032, rotation: [-.76, .56, .42], speed: .052 }
  ];

  for (const [index, setting] of ringSettings.entries()) {
    const material = new THREE.MeshPhysicalMaterial({
      color: index === 1 ? 0x7680a9 : 0x708aa1,
      metalness: .94,
      roughness: .18 + index * .035,
      clearcoat: .9,
      clearcoatRoughness: .1,
      envMapIntensity: 1.7
    });
    materials[`ring${index}`] = material;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(setting.radius, setting.tube, 12, coarsePointer ? 80 : 144),
      material
    );
    ring.rotation.set(...setting.rotation);
    ring.userData.speed = setting.speed;
    ring.castShadow = !coarsePointer;
    core.add(ring);
    ringMeshes.push(ring);
    hitTargets.push(ring);
  }

  materials.node = new THREE.MeshBasicMaterial({ color: 0xbceeff });
  materials.nodeWarm = new THREE.MeshBasicMaterial({ color: 0xffdf9f });
  const nodeGeometry = new THREE.SphereGeometry(.025, 10, 8);

  for (let index = 0; index < (coarsePointer ? 8 : 13); index++) {
    const angle = index / 13 * Math.PI * 2;
    const radius = 1.47 + (index % 3) * .12;
    const node = new THREE.Mesh(nodeGeometry, materials.node);
    node.position.set(
      Math.cos(angle) * radius,
      Math.sin(angle * 1.37) * .48,
      Math.sin(angle) * radius * .58
    );
    node.userData.phase = index * .61;
    core.add(node);
    nodeMeshes.push(node);
  }

  materials.halo = new THREE.SpriteMaterial({
    map: glowTexture,
    color: 0x6ddcff,
    transparent: true,
    opacity: .66,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const halo = new THREE.Sprite(materials.halo);
  halo.scale.set(2.95, 2.95, 1);
  halo.position.z = -.7;
  core.add(halo);

  materials.floor = new THREE.MeshPhysicalMaterial({
    color: 0x0b2942,
    metalness: .42,
    roughness: .28,
    transparent: true,
    opacity: .16,
    envMapIntensity: 1.2
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(2.55, 64), materials.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.45;
  floor.receiveShadow = true;
  // 地板圆盘几乎是侧对镜头的，会在球下面切出一条生硬的横线——不再加进场景
  // core.add(floor);

  const hemisphere = new THREE.HemisphereLight(0xa9eaff, 0x08111e, 1.55);
  scene.add(hemisphere);

  const cyanLight = new THREE.PointLight(0x6bdcff, 32, 9, 2);
  cyanLight.position.set(2.2, 2.8, 3.1);
  scene.add(cyanLight);

  const violetLight = new THREE.PointLight(0x8f7cff, 18, 7, 2);
  violetLight.position.set(-2.8, -.4, 2);
  scene.add(violetLight);

  const warmLight = new THREE.PointLight(0xffd99d, 0, 8, 2);
  warmLight.position.set(-1.1, 2.2, 3.4);
  scene.add(warmLight);

  const coreLight = new THREE.PointLight(0xa8edff, 28, 4.4, 2);
  coreLight.position.set(0, 0, 1.2);
  core.add(coreLight);

  const keyLight = new THREE.DirectionalLight(0xe7f8ff, 3.2);
  keyLight.position.set(3, 5, 4);
  keyLight.castShadow = !coarsePointer;
  keyLight.shadow.mapSize.set(512, 512);
  keyLight.shadow.camera.near = .5;
  keyLight.shadow.camera.far = 20;
  scene.add(keyLight);

  function fit() {
    const width = innerWidth;
    const height = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, coarsePointer ? 1.15 : 1.55));
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();

    const visibleHeight = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const visibleWidth = visibleHeight * camera.aspect;
    const xRatio = width < 900 ? .73 : .72;
    const yRatio = width < 900 ? .23 : .33;
    world.position.set(
      (xRatio - .5) * visibleWidth,
      (.5 - yRatio) * visibleHeight,
      0
    );
    world.scale.setScalar(width < 900 ? .52 : THREE.MathUtils.clamp(height / 1000, .72, .9));
    render(performance.now(), true);
  }

  function setPointer(clientX, clientY) {
    pointer.targetX = clientX / Math.max(innerWidth, 1) * 2 - 1;
    pointer.targetY = -(clientY / Math.max(innerHeight, 1) * 2 - 1);
  }

  function hitTest(clientX, clientY) {
    pointerNdc.set(
      clientX / Math.max(innerWidth, 1) * 2 - 1,
      -(clientY / Math.max(innerHeight, 1) * 2 - 1)
    );
    raycaster.setFromCamera(pointerNdc, camera);
    return raycaster.intersectObjects(hitTargets, false).length > 0;
  }

  function getScreenPosition() {
    core.getWorldPosition(projectedCore);
    projectedCore.project(camera);
    return {
      x: (projectedCore.x * .5 + .5) * innerWidth,
      y: (-projectedCore.y * .5 + .5) * innerHeight
    };
  }

  function setTheme(light) {
    state.targetLight = light ? 1 : 0;
    state.pulse = 1;
  }

  function setHover(hovered) {
    state.targetHover = hovered ? 1 : 0;
  }

  function mixColor(material, darkColor, lightColor, progress) {
    material.color.copy(darkColor).lerp(lightColor, progress);
  }

  const palette = {
    shellDark: new THREE.Color(0x173250),
    shellLight: new THREE.Color(0xc8f4ff),
    innerDark: new THREE.Color(0x123a62),
    innerLight: new THREE.Color(0x63bfd0),
    emissiveDark: new THREE.Color(0x075d88),
    emissiveLight: new THREE.Color(0xb77a2f),
    ringDark: new THREE.Color(0x708aa1),
    ringLight: new THREE.Color(0xd9e1e5),
    ringViolet: new THREE.Color(0x7680a9),
    ringGold: new THREE.Color(0xd9b76d),
    haloDark: new THREE.Color(0x6ddcff),
    haloLight: new THREE.Color(0xffdc9a),
    starDark: new THREE.Color(0x8ddfff),
    starLight: new THREE.Color(0x7ba7b2),
    networkDark: new THREE.Color(0x74deff),
    networkLight: new THREE.Color(0x528b9b),
    networkLineDark: new THREE.Color(0x54c2ff),
    networkLineLight: new THREE.Color(0x76a8b2),
    terminalDark: new THREE.Color(0x8aeeff),
    terminalLight: new THREE.Color(0x0f5468),
    coreLightDark: new THREE.Color(0xa8edff),
    coreLightLight: new THREE.Color(0xffe2a4),
    floorDark: new THREE.Color(0x0b2942),
    floorLight: new THREE.Color(0xcde4e7),
    fogDark: new THREE.Color(0x06101f),
    fogLight: new THREE.Color(0xdbe9ea)
  };

  function applyTheme(progress) {
    mixColor(materials.shell, palette.shellDark, palette.shellLight, progress);
    mixColor(materials.inner, palette.innerDark, palette.innerLight, progress);
    materials.inner.emissive.copy(palette.emissiveDark).lerp(palette.emissiveLight, progress);
    mixColor(materials.ring0, palette.ringDark, palette.ringLight, progress);
    mixColor(materials.ring1, palette.ringViolet, palette.ringGold, progress);
    mixColor(materials.ring2, palette.ringDark, palette.ringLight, progress);
    materials.halo.color.copy(palette.haloDark).lerp(palette.haloLight, progress);
    materials.stars.color.copy(palette.starDark).lerp(palette.starLight, progress);
    materials.networkNode.color.copy(palette.networkDark).lerp(palette.networkLight, progress);
    materials.networkLine.color.copy(palette.networkLineDark).lerp(palette.networkLineLight, progress);
    materials.terminal.color.copy(palette.terminalDark).lerp(palette.terminalLight, progress);
    materials.terminal.opacity = 1;
    // 白天时“叠加发光”会让深色字直接消失在亮球上，所以换成普通混合，字变成深青色印在球面
    const printOnGlass = progress > .5;
    if (materials.terminal.userData.printOnGlass !== printOnGlass) {
      materials.terminal.userData.printOnGlass = printOnGlass;
      materials.terminal.blending = printOnGlass ? THREE.NormalBlending : THREE.AdditiveBlending;
      materials.terminal.needsUpdate = true;
    }
    coreLight.color.copy(palette.coreLightDark).lerp(palette.coreLightLight, progress);
    mixColor(materials.floor, palette.floorDark, palette.floorLight, progress);
    scene.fog.color.copy(palette.fogDark).lerp(palette.fogLight, progress);
    cyanLight.intensity = THREE.MathUtils.lerp(32, 17, progress);
    violetLight.intensity = THREE.MathUtils.lerp(18, 4, progress);
    warmLight.intensity = THREE.MathUtils.lerp(0, 25, progress);
    coreLight.intensity = THREE.MathUtils.lerp(28, 16, progress);
    hemisphere.intensity = THREE.MathUtils.lerp(1.55, 2.45, progress);
    keyLight.intensity = THREE.MathUtils.lerp(3.2, 4.3, progress);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(1.12, 1.28, progress);
  }

  function render(time, force = false) {
    const minimumFrameTime = coarsePointer ? 34 : 22;
    if (!force && time - lastFrame < minimumFrameTime) {
      animationFrame = requestAnimationFrame(render);
      return;
    }
    const previousFrame = lastFrame;
    lastFrame = time;
    const delta = force || previousFrame === 0 ? 0 : Math.min((time - previousFrame) / 1000, .05);
    elapsedTime += delta;
    const elapsed = elapsedTime;
    pointer.x = THREE.MathUtils.lerp(pointer.x, pointer.targetX, .055);
    pointer.y = THREE.MathUtils.lerp(pointer.y, pointer.targetY, .055);
    state.light = THREE.MathUtils.damp(state.light, state.targetLight, 2.1, delta);
    state.hover = THREE.MathUtils.damp(state.hover, state.targetHover, 6.2, delta);
    state.pulse = Math.max(0, state.pulse - delta * .72);
    updateTerminal(time);

    const hoverBoost = 1 + state.hover * .16 + state.pulse * .08;
    core.scale.setScalar(hoverBoost);
    core.rotation.y = Math.sin(elapsed * .18) * .055 + pointer.x * .075;
    core.rotation.x = -.04 + Math.sin(elapsed * .14) * .018 + pointer.y * .055;
    inner.rotation.y = -elapsed * .11;
    inner.rotation.x = elapsed * .075;
    innerWire.rotation.copy(inner.rotation);

    ringMeshes.forEach((ring, index) => {
      ring.rotation.z += ring.userData.speed * delta * (1 + state.hover * .55);
      ring.rotation.y += Math.sin(elapsed * .32 + index) * .0008;
    });
    nodeMeshes.forEach(node => {
      const shimmer = .74 + Math.sin(elapsed * 1.9 + node.userData.phase) * .24;
      node.scale.setScalar(shimmer + state.hover * .42);
    });

    materials.inner.emissiveIntensity = THREE.MathUtils.lerp(1.34, .92, state.light) + state.hover * .62 + state.pulse * 1.05;
    materials.wire.opacity = .18 + state.hover * .18 + state.pulse * .14;
    materials.halo.opacity = THREE.MathUtils.lerp(.66, .38, state.light) + state.hover * .18 + state.pulse * .24;
    halo.scale.setScalar(2.95 + state.hover * .3 + state.pulse * .42);
    materials.stars.opacity = THREE.MathUtils.lerp(.82, .26, state.light) * (.86 + Math.sin(elapsed * .72) * .14);
    materials.networkNode.opacity = THREE.MathUtils.lerp(.9, .34, state.light);
    materials.networkLine.opacity = THREE.MathUtils.lerp(.2, .065, state.light);
    starField.rotation.y = elapsed * .006;
    starField.position.x = pointer.x * .08;
    starField.position.y = pointer.y * .045;
    networkNodes.position.x = networkLines.position.x = pointer.x * .045;
    networkNodes.position.y = networkLines.position.y = pointer.y * .025;
    terminalProjection.scale.setScalar(1 + state.hover * .012 + state.pulse * .025);

    if (delta > 0 && networkLines.visible) {
      for (let index = 0; index < networkCount; index++) {
        const xIndex = index * 3;
        const velocityIndex = index * 2;
        networkPositions[xIndex] += networkVelocities[velocityIndex] * delta;
        networkPositions[xIndex + 1] += networkVelocities[velocityIndex + 1] * delta;
        if (networkPositions[xIndex] < -4.9 || networkPositions[xIndex] > 4.9) {
          networkVelocities[velocityIndex] *= -1;
        }
        if (networkPositions[xIndex + 1] < -2.8 || networkPositions[xIndex + 1] > 2.8) {
          networkVelocities[velocityIndex + 1] *= -1;
        }
      }

      let lineOffset = 0;
      const connectionDistance = 1.08;
      for (let first = 0; first < networkCount; first++) {
        const firstIndex = first * 3;
        for (let second = first + 1; second < networkCount; second++) {
          const secondIndex = second * 3;
          const dx = networkPositions[firstIndex] - networkPositions[secondIndex];
          const dy = networkPositions[firstIndex + 1] - networkPositions[secondIndex + 1];
          const dz = networkPositions[firstIndex + 2] - networkPositions[secondIndex + 2];
          if (Math.hypot(dx, dy, dz) >= connectionDistance) continue;
          linePositions[lineOffset++] = networkPositions[firstIndex];
          linePositions[lineOffset++] = networkPositions[firstIndex + 1];
          linePositions[lineOffset++] = networkPositions[firstIndex + 2];
          linePositions[lineOffset++] = networkPositions[secondIndex];
          linePositions[lineOffset++] = networkPositions[secondIndex + 1];
          linePositions[lineOffset++] = networkPositions[secondIndex + 2];
        }
      }
      networkPositionAttribute.needsUpdate = true;
      linePositionAttribute.needsUpdate = true;
      lineGeometry.setDrawRange(0, lineOffset / 3);
    }
    camera.position.x = pointer.x * .11;
    camera.position.y = pointer.y * .075;
    camera.lookAt(0, 0, 0);
    applyTheme(state.light);
    renderer.render(scene, camera);

    if (!motionQuery.matches) animationFrame = requestAnimationFrame(render);
  }

  function stop() {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
  }

  function start() {
    stop();
    lastFrame = 0;
    if (motionQuery.matches) {
      render(performance.now(), true);
    } else {
      animationFrame = requestAnimationFrame(render);
    }
  }

  addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(fit, 140);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });
  motionQuery.addEventListener("change", start);

  window.ComputeWorld = {
    get ready() {
      return true;
    },
    getScreenPosition,
    hitTest,
    pulse() {
      state.pulse = 1;
    },
    execute: executeTerminal,
    setHover,
    setPointer,
    setTheme
  };
  document.documentElement.dataset.computeWorld = "ready";

  fit();
  start();
  dispatchEvent(new CustomEvent("compute-world-ready"));
}
