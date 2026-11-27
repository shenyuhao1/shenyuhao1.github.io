/* 海参：主页上的猫猫助手（脚本写的）。
 * 纯前端关键词匹配，不接 AI、不联网、不记录访客输入。
 * 配色直接用页面的 CSS 变量，所以会跟着昼夜切换一起变。 */
(() => {
  const css = `
  .xm { position:fixed; right:18px; bottom:18px; z-index:60; font-size:14px; color:var(--text); }
  .xm-fab { display:flex; align-items:center; gap:8px; padding:9px 14px 9px 9px; border:1px solid var(--line); border-radius:999px; color:var(--text); background:var(--panel); backdrop-filter:blur(14px); box-shadow:0 10px 30px rgba(0,0,0,.22); font:inherit; font-weight:650; cursor:pointer; transition:transform .2s ease,border-color .2s ease; }
  .xm-fab:hover { transform:translateY(-2px); border-color:var(--blue); }
  .xm-face { flex:0 0 auto; width:32px; height:33px; border-radius:10px; background:rgba(255,255,255,.88) url('/assets/haishen/haishen-sprite-sheet-alpha.png') no-repeat; background-size:206px 110px; background-position:-4.6px -8.6px; image-rendering:pixelated; }
  .xm-dot { width:7px; height:7px; border-radius:50%; background:#49f5a2; box-shadow:0 0 8px #49f5a2; }
  .xm-panel { position:absolute; right:0; bottom:54px; width:330px; max-width:calc(100vw - 36px); display:flex; flex-direction:column; overflow:hidden; border:1px solid var(--line); border-radius:16px; background:var(--panel); backdrop-filter:blur(18px); box-shadow:0 24px 60px rgba(0,0,0,.32); opacity:0; visibility:hidden; transform:translateY(10px) scale(.98); transform-origin:right bottom; transition:opacity .2s ease,transform .25s ease,visibility 0s linear .25s; }
  .xm.open .xm-panel { opacity:1; visibility:visible; transform:none; transition-delay:0s; }
  .xm-head { display:flex; align-items:center; gap:10px; padding:12px 14px; border-bottom:1px solid var(--line); }
  .xm-head b { display:block; font-size:.92rem; } .xm-head small { color:var(--muted); font-size:.74rem; }
  .xm-close { margin-left:auto; padding:2px 8px; border:0; border-radius:6px; color:var(--muted); background:transparent; font:inherit; font-size:1.1rem; cursor:pointer; } .xm-close:hover { color:var(--text); }
  .xm-body { height:300px; overflow-y:auto; padding:12px; display:flex; flex-direction:column; gap:8px; scroll-behavior:smooth; }
  .xm-msg { max-width:86%; padding:8px 11px; border-radius:4px 13px 13px 13px; line-height:1.55; background:rgba(127,160,190,.14); animation:xm-pop .22s ease both; }
  .xm-msg.me { align-self:flex-end; border-radius:13px 4px 13px 13px; color:#03111e; background:var(--blue); }
  .xm-msg a { color:var(--blue); } .xm-msg.me a { color:inherit; }
  .xm-typing { color:var(--muted); font-size:.78rem; padding:0 4px; }
  .xm-chips { display:flex; flex-wrap:wrap; gap:6px; padding:0 12px 10px; }
  .xm-chips button { padding:5px 10px; border:1px solid var(--line); border-radius:999px; color:var(--text); background:transparent; font:inherit; font-size:.76rem; cursor:pointer; } .xm-chips button:hover { border-color:var(--blue); color:var(--blue); }
  .xm-form { display:flex; gap:6px; padding:10px 12px; border-top:1px solid var(--line); }
  .xm-form input { flex:1; min-width:0; padding:8px 12px; border:1px solid var(--line); border-radius:999px; color:var(--text); background:transparent; font:inherit; font-size:.84rem; outline:none; } .xm-form input:focus { border-color:var(--blue); }
  .xm-form button { padding:0 14px; border:0; border-radius:999px; color:#03111e; background:var(--blue); font:inherit; font-size:.82rem; font-weight:700; cursor:pointer; }
  @keyframes xm-pop { from { opacity:0; transform:translateY(5px); } }
  @media (max-width:520px) { .xm { right:12px; bottom:12px; } .xm-body { height:240px; } }
  @media (prefers-reduced-motion:reduce) { .xm *, .xm { animation:none!important; transition:none!important; } }`;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.append(style);

  const isEn = () => document.documentElement.lang.startsWith("en");
  const t = (zh, en) => (isEn() ? en : zh);
  const EMAIL = "15658328056@163.com";
  const GITHUB = "https://github.com/shenyuhao1";

  const root = document.createElement("div");
  root.className = "xm";
  root.innerHTML = `
    <div class="xm-panel" role="dialog" aria-label="海参 / Haishen">
      <div class="xm-head"><span class="xm-face" aria-hidden="true"></span><div><b class="xm-name"></b><small class="xm-sub"></small></div><button class="xm-close" type="button" aria-label="close">×</button></div>
      <div class="xm-body" aria-live="polite"></div>
      <div class="xm-chips"></div>
      <form class="xm-form"><input type="text" autocomplete="off" maxlength="200"><button type="submit"></button></form>
    </div>
    <button class="xm-fab" type="button"><span class="xm-face" aria-hidden="true"></span><span class="xm-fab-text"></span><span class="xm-dot"></span></button>`;
  document.body.append(root);
  // 让昼夜切换脚本把这里当成“受保护区域”，点海参不会误触大球
  ["click", "pointerdown", "pointermove"].forEach(type => root.addEventListener(type, e => e.stopPropagation()));

  const $ = s => root.querySelector(s);
  const body = $(".xm-body"), chips = $(".xm-chips"), input = $(".xm-form input");

  function paintChrome() {
    $(".xm-name").textContent = t("海参", "Haishen");
    $(".xm-sub").textContent = t("主页向导猫 · 醒着", "Site guide cat · awake");
    $(".xm-fab-text").textContent = t("问问海参", "Ask Haishen");
    input.placeholder = t("问我项目、技能、联系方式…", "Ask about projects, skills, contact…");
    $(".xm-form button").textContent = t("发送", "Send");
    setChips();
  }

  function setChips(list) {
    const items = list || [
      [t("看看项目", "Projects"), "projects"],
      [t("会什么", "Skills"), "skills"],
      [t("怎么联系", "Contact"), "contact"],
      [t("有彩蛋吗", "Secrets?"), "secret"]
    ];
    chips.innerHTML = "";
    items.forEach(([label, key]) => {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = label;
      b.onclick = () => ask(label, key);
      chips.append(b);
    });
  }

  function add(html, me) {
    const m = document.createElement("div");
    m.className = "xm-msg" + (me ? " me" : "");
    if (me) m.textContent = html; else m.innerHTML = html;
    body.append(m);
    body.scrollTop = body.scrollHeight;
  }

  let busy = Promise.resolve();
  function say(html, delay = 650) {
    busy = busy.then(() => new Promise(done => {
      const typing = document.createElement("div");
      typing.className = "xm-typing";
      typing.textContent = t("海参正在踩键盘…", "Haishen is walking on the keyboard…");
      body.append(typing); body.scrollTop = body.scrollHeight;
      setTimeout(() => { typing.remove(); add(html); done(); }, delay);
    }));
  }

  function projectNames() {
    return [...document.querySelectorAll("#projects-grid h3")].map(h => h.textContent.trim()).filter(Boolean);
  }
  function jump(id) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // 每条规则：命中的关键词 → 回复。顺序即优先级。
  const rules = [
    { key: "hello", re: /^(hi|hello|hey|你好|您好|嗨|哈喽|在吗|在不在)/i, run() {
      say(t("喵～我是海参，这个主页的看门猫 🐾 想先看项目，还是想知道怎么联系我家主人？", "Meow~ I'm Haishen, the cat guarding this site 🐾 Want to see projects, or how to reach my human?"));
    } },
    { key: "bot", re: /(你是谁|你是ai|你是人|机器人|真人|who are you|are you (an )?ai|bot|chatgpt|gpt|claude)/i, run() {
      say(t("我是一只用脚本写出来的猫，不是 AI，也不联网。你说的话只留在这个窗口里，我不会记下来，也不会告诉别人 🐾",
            "I'm a cat made of script — not an AI, and I don't go online. What you type stays in this window; I won't remember it or tell anyone 🐾"));
    } },
    { key: "projects", re: /(项目|作品|做过|做了什么|project|work|portfolio|repo)/i, run() {
      const names = projectNames();
      say(names.length
        ? t(`主人 Star 最多的几个项目是：<b>${names.join("</b>、<b>")}</b>。跟我来喵 ↓`, `My human's most-starred projects: <b>${names.join("</b>, <b>")}</b>. Taking you there ↓`)
        : t("项目列表在页面中间，跟我来喵 ↓", "The project list is just below — taking you there ↓"));
      setTimeout(() => jump("projects"), 900);
      setChips([[t("第一个是干嘛的", "What's the first one?"), "first"], [t("GitHub 在哪", "GitHub?"), "github"], [t("怎么联系", "Contact"), "contact"]]);
    } },
    { key: "first", re: /(第一个|baoxiaoxin|模拟.*输入|键盘)/i, run() {
      say(t("baoxiaoxin-writer 是用纯 C + Win32 API 写的模拟键盘输入工具，能打中文和各种 Unicode 字符。卡片上有个「▶ 演示视频」，可以直接看效果。",
            "baoxiaoxin-writer is a keyboard-input simulator written in pure C + Win32 API, with Chinese and full Unicode support. Hit “▶ demo” on its card to watch it run."));
    } },
    { key: "rust", re: /(rust|物理|physics|sandbox)/i, run() {
      say(t("physics_sandbox.rs 是一个实时 2D 刚体物理模拟实验，用 Rust 写的。", "physics_sandbox.rs is a real-time 2D rigid-body physics experiment written in Rust."));
    } },
    { key: "skills", re: /(技能|会什么|擅长|语言|技术栈|skill|stack|language|good at)/i, run() {
      say(t("主人主要写 <b>Python、Rust、C</b>，还做 AI 应用；音视频用 FFmpeg，图形和小游戏用过 SDL2。他最喜欢从零把一个想法做成稳稳能跑的软件——还有给我开罐头。",
            "Mainly <b>Python, Rust and C</b>, plus AI application development; FFmpeg for audio/video and SDL2 for graphics and small games. He loves taking an idea from zero to software that runs reliably — and opening my food cans."));
    } },
    { key: "study", re: /(学校|专业|大学|读书|学生|school|major|study|student|university|degree)/i, run() {
      say(t("主人是信息与计算科学专业的学生。更具体的事情，发邮件问他本人吧，我只是一只猫喵～", "My human studies Information and Computing Science. For anything more specific, email him — I'm just a cat."));
    } },
    { key: "contact", re: /(联系|邮箱|邮件|email|mail|contact|reach|hire|合作|实习|工作机会|微信|wechat)/i, run() {
      say(t(`想找主人的话，最快是发邮件：<a href="mailto:${EMAIL}">${EMAIL}</a>。也可以在页面最下面的留言板留言（需要登录 GitHub）。`,
            `The quickest way is email: <a href="mailto:${EMAIL}">${EMAIL}</a>. You can also leave a note in the guestbook at the bottom (GitHub sign-in).`));
      setChips([[t("去留言板", "Guestbook"), "guestbook"], [t("GitHub 在哪", "GitHub?"), "github"]]);
    } },
    { key: "guestbook", re: /(留言|guestbook|comment)/i, run() {
      say(t("留言板在最下面，跟我来喵 ↓", "The guestbook is at the very bottom — taking you there ↓"));
      setTimeout(() => jump("guestbook"), 800);
    } },
    { key: "github", re: /(github|源码|代码|code|source)/i, run() {
      say(`<a href="${GITHUB}" target="_blank" rel="noreferrer">${GITHUB.replace("https://", "")}</a> ↗`);
    } },
    { key: "friends", re: /(朋友|friend|shaohan)/i, run() {
      say(t("朋友栏里是 Shaohan Wang，在密歇根大学读电气与计算机工程硕士，做控制、机器人和计算机视觉。", "In Friends you'll find Shaohan Wang — an M.Eng. student at the University of Michigan working on control, robotics and computer vision."));
      setTimeout(() => jump("friends"), 900);
    } },
    { key: "sphere", re: /(球|核心|晨光|白天|黑夜|昼夜|亮|暗|主题|sphere|globe|core|light|dark|day|night|theme)/i, run() {
      const toggle = document.querySelector(".core-keyboard-toggle");
      if (toggle) {
        say(t("那颗大球是「计算核心」，点它就能切换白天黑夜。我来拍一爪 🐾✨", "That glowing orb is the “compute core” — click it to switch day and night. Let me paw it for you 🐾✨"));
        setTimeout(() => toggle.click(), 900);
      } else {
        say(t("右上角那颗球点一下就能切换昼夜。", "Click the orb up top to switch day and night."));
      }
    } },
    { key: "cat", re: /(海参|猫|喵|cat|kitty|meow)/i, run() {
      say(t("海参就是我呀 🐱 我的真身躲在头像后面，点一下头像就能看到我。记得带星星来喂我。", "That's me 🐱 My real self hides behind the avatar — click it to find me. Bring a star to feed me."));
    } },
    { key: "secret", re: /(彩蛋|隐藏|秘密|机关|secret|easter|hidden)/i, run() {
      const lines = [
        t("有，而且不止一个喵。线索都在头像上 👀", "Yes — more than one. The clues are all on the avatar 👀"),
        t("再给你一点提示：点一下，和按住不放，是两回事。", "Another hint: a click and a long press are not the same thing."),
        t("最后一条：有些门往左推，有些门往右推。再多说我就要被关小黑屋了 🙊", "Last one: some doors open to the left, some to the right. I'll say no more 🤐")
      ];
      say(lines[Math.min(secretHints++, lines.length - 1)]);
    } },
    { key: "thanks", re: /(谢|thank|thx|ty\b|好的|ok|okay|明白)/i, run() {
      say(t("不客气喵～还有想问的随时戳我。", "Anytime — just ask if anything else comes up."));
    } },
    { key: "bye", re: /(再见|拜拜|bye|see you)/i, run() {
      say(t("拜拜喵 👋 我就趴在右下角。", "Bye 👋 I'll be right here in the corner."));
    } }
  ];
  let secretHints = 0, misses = 0;

  function ask(text, forcedKey) {
    add(text, true);
    const rule = forcedKey ? rules.find(r => r.key === forcedKey) : rules.find(r => r.re.test(text));
    if (rule) { misses = 0; rule.run(); return; }
    misses++;
    say(misses < 2
      ? t("喵？这个我听不懂 😿 我比较熟的是：项目、技能、联系方式，还有页面上的小机关。", "Meow? Not sure about that one 😿 I know about projects, skills, contact info, and the little tricks on this page.")
      : t(`这个还是直接问我家主人最靠谱：<a href="mailto:${EMAIL}">${EMAIL}</a>`, `Best to ask my human directly: <a href="mailto:${EMAIL}">${EMAIL}</a>`));
    setChips();
  }

  let greeted = false;
  function open() {
    root.classList.add("open");
    if (!greeted) {
      greeted = true;
      say(t("喵～我是海参，这个主页的看门猫 🐾", "Meow~ I'm Haishen, the cat guarding this site 🐾"), 350);
      say(t("可以点下面的按钮，或者直接打字问我。", "Tap a button below, or just type a question."), 700);
    }
    setTimeout(() => input.focus({ preventScroll: true }), 260);
  }
  $(".xm-fab").onclick = () => (root.classList.contains("open") ? root.classList.remove("open") : open());
  $(".xm-close").onclick = () => root.classList.remove("open");
  addEventListener("keydown", e => { if (e.key === "Escape") root.classList.remove("open"); });
  $(".xm-form").onsubmit = e => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    input.value = "";
    ask(v);
  };

  // 页面切换中英文时，海参的界面文字跟着换
  new MutationObserver(paintChrome).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  paintChrome();
})();
