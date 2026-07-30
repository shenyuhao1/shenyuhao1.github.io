(() => {
  const portrait = document.querySelector(".portrait-wrap");
  const stack = document.querySelector(".portrait-stack");
  const catHome = document.querySelector(".haishen-home");
  const haishen = document.getElementById("haishen-cat");
  const catBubble = document.getElementById("cat-bubble");
  const starBox = document.getElementById("star-box");
  const starSpark = document.getElementById("star-spark");

  if (!portrait || !stack || !catHome || !haishen || !catBubble || !starBox || !starSpark) return;

  catHome.append(starBox, starSpark);

  const homeDoor = document.createElement("a");
  homeDoor.className = "haishen-door";
  homeDoor.href = "/haishen-home.html";
  homeDoor.setAttribute("aria-label", "进入海参之家");
  homeDoor.innerHTML = '<span class="roof"></span><span class="house"></span>';
  stack.append(homeDoor);

  const yawnFrames = ["-19px -36px", "-176px -36px", "-338px -36px", "-522px -36px", "-674px -36px"];
  const walkFrames = ["-15px -206px", "-148px -206px", "-290px -206px", "-430px -206px", "-575px -206px", "-710px -206px"];
  const homeReturnKey = "haishen-home-return-dark";
  let bubbleTimer = 0;
  let catTimer = 0;
  let shakeTimer = 0;
  let lastPet = Date.now();
  let sleeping = false;

  function catFrame(frame) {
    haishen.style.backgroundPosition = frame;
  }

  function catSay(text) {
    catBubble.textContent = text;
    catBubble.classList.add("show");
    clearTimeout(catTimer);
    catTimer = setTimeout(() => catBubble.classList.remove("show"), 1700);
  }

  function catWake() {
    sleeping = false;
    haishen.classList.remove("is-asleep");
    haishen.style.transform = "scale(.62)";
    catFrame(yawnFrames[0]);
    lastPet = Date.now();
  }

  function catYawn() {
    if (sleeping) return;
    let index = 0;
    const timer = setInterval(() => {
      catFrame(yawnFrames[index++]);
      if (index === yawnFrames.length) {
        clearInterval(timer);
        setTimeout(() => catFrame(yawnFrames[0]), 500);
      }
    }, 150);
  }

  function catWalk() {
    if (sleeping) catWake();
    haishen.classList.add("is-walking");
    let index = 0;
    const timer = setInterval(() => catFrame(walkFrames[index++ % walkFrames.length]), 105);
    haishen.style.transform = "translateX(-9px) scale(.62)";
    setTimeout(() => {
      clearInterval(timer);
      haishen.classList.remove("is-walking");
      haishen.style.transform = "scale(.62)";
      catFrame(yawnFrames[0]);
    }, 1400);
  }

  function shakePortrait() {
    clearTimeout(shakeTimer);
    portrait.classList.remove("is-shaking");
    void portrait.offsetWidth;
    portrait.classList.add("is-shaking");
    shakeTimer = setTimeout(() => portrait.classList.remove("is-shaking"), 420);
  }

  function createRipple(x, y, portraitRipple = false) {
    const ripple = document.createElement("span");
    ripple.className = `click-ripple${portraitRipple ? " is-portrait" : ""}`;
    ripple.setAttribute("aria-hidden", "true");
    ripple.style.setProperty("--ripple-x", `${x}px`);
    ripple.style.setProperty("--ripple-y", `${y}px`);
    document.body.append(ripple);
    ripple.addEventListener("animationend", () => ripple.remove(), { once: true });
  }

  function showHaishen() {
    shakePortrait();
    catHome.classList.remove("is-visible");
    homeDoor.classList.remove("is-visible");
    void catHome.offsetWidth;
    catHome.classList.add("is-visible");
    homeDoor.classList.add("is-visible");
    catBubble.textContent = "喵！";
    catBubble.classList.add("show");
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => catBubble.classList.remove("show"), 1700);
  }

  function hideHaishen() {
    shakePortrait();
    catHome.classList.remove("is-visible");
    homeDoor.classList.remove("is-visible");
    catBubble.classList.remove("show");
  }

  function toggleHaishen(x, y) {
    createRipple(x, y, true);
    if (catHome.classList.contains("is-visible")) hideHaishen();
    else showHaishen();
  }

  function restoreFromHome() {
    if (sessionStorage.getItem(homeReturnKey) !== "1") return;
    sessionStorage.removeItem(homeReturnKey);
    catHome.classList.remove("is-visible");
    homeDoor.classList.remove("is-visible");
    window.WorldTheme?.resetDark?.();
  }

  portrait.setAttribute("tabindex", "0");
  portrait.setAttribute("role", "button");
  portrait.setAttribute("aria-label", "点击呼唤海参并显示海参之家");

  portrait.addEventListener("click", event => toggleHaishen(event.clientX, event.clientY));
  portrait.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const rect = portrait.getBoundingClientRect();
      toggleHaishen(rect.left + rect.width / 2, rect.top + rect.height / 2);
    }
  });

  homeDoor.addEventListener("click", () => sessionStorage.setItem(homeReturnKey, "1"));

  document.addEventListener("click", event => {
    if (event.target.closest(".portrait-wrap")) return;
    const coreClicked = window.ComputeWorld?.hitTest?.(event.clientX, event.clientY);
    if (!coreClicked) createRipple(event.clientX, event.clientY);
    if (!catHome.classList.contains("is-visible")) return;
    if (event.target.closest(".haishen-home,.haishen-door,a,button,input,textarea,select,video,dialog")) return;
    catHome.classList.remove("is-visible");
    homeDoor.classList.remove("is-visible");
  });

  haishen.addEventListener("click", () => {
    catWake();
    catSay(["喵", "喵？", "喵！", "♥"][Math.floor(Math.random() * 4)]);
    catWalk();
  });

  starBox.addEventListener("click", () => {
    catWake();
    starSpark.classList.remove("show");
    void starSpark.offsetWidth;
    starSpark.classList.add("show");
    catSay("喵喵！");
    catYawn();
  });

  setInterval(() => {
    const quiet = Date.now() - lastPet;
    if (quiet > 55000 && !sleeping) {
      sleeping = true;
      haishen.classList.add("is-asleep");
      catFrame(yawnFrames[1]);
      catSay("Zzz");
    } else if (!sleeping && Math.random() < .35) {
      catYawn();
    }
  }, 17000);

  addEventListener("pageshow", restoreFromHome);
})();
