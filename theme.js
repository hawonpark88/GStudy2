/* 헤더의 설정(톱니바퀴) 버튼과 테마입니다. 색만 바꾸는 테마와, 배경 그림까지 바꾸는 그림 테마가 있습니다.
   원래 색은 CSS 파일에 그대로 있고, 다른 테마를 고르면 화면의 남색·파란색 계열만 밝기를 유지한 채 고른 색으로 바꿉니다.
   그래서 기본 테마는 원래 화면과 완전히 같습니다. 고른 테마는 이 기기에 저장됩니다.
   그림은 images/themes에 테마 이름별로 있고(배경, 배너 -banner, 헤더 장식 -strip, 바닥 바 -foot, 움직이는 층 -move),
   고른 테마의 것만 내려받습니다. 새 그림 테마는 THEMES에 한 줄, SCENE_CSS에 색, images/themes에 그림을 더하면 됩니다. */
(() => {
  const KEY = "gstudy-theme";
  const root = new URL(".", document.currentScript.src);
  const ART = "3";   // 그림을 고치면 숫자를 올려 새로 받게 합니다.
  // hue는 OKLCH 색상각입니다. null이면 원래 색을 그대로 씁니다.
  const THEMES = [
    { id: "navy", name: "네이비", hue: null }, { id: "green", name: "포레스트", hue: 155 }, { id: "teal", name: "틸", hue: 195 },
    { id: "purple", name: "퍼플", hue: 300 }, { id: "pink", name: "핑크", hue: 0 }, { id: "orange", name: "오렌지", hue: 50 },
    // scene이 있으면 그림 테마입니다.
    { id: "christmas", name: "크리스마스", hue: 18, scene: true }, { id: "seollal", name: "설날", hue: 182, scene: true },
    { id: "pixel", name: "픽셀 게임", hue: 290, scene: true }, { id: "space", name: "우주", hue: 282, scene: true },
    { id: "nature", name: "자연", hue: 145, scene: true }
  ];
  const saved = () => { try { return THEMES.find(theme => theme.id === localStorage.getItem(KEY)) || THEMES[0]; } catch { return THEMES[0]; } };
  let current = saved();

  // ----- 색 바꾸기 -----
  const toLinear = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  const toByte = v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - .055));
  function toLab(r, g, b) {
    [r, g, b] = [r, g, b].map(toLinear);
    const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b),
      s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
    return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
  }
  function fromLch(L, C, hue) {
    const a = C * Math.cos(hue * Math.PI / 180), b = C * Math.sin(hue * Math.PI / 180);
    const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
  }
  const remembered = new Map();
  function shift(r, g, b, target) {
    const key = r + "," + g + "," + b + "," + target;
    if (remembered.has(key)) return remembered.get(key);
    let result = [r, g, b];
    const [L, A, B] = toLab(r, g, b), C = Math.hypot(A, B), hue = (Math.atan2(B, A) * 180 / Math.PI + 360) % 360;
    if (C > .002 && hue > 215 && hue < 285) {
      // 화면에 없는 진한 색이 되면 그 밝기에서 낼 수 있는 가장 진한 색으로 맞춥니다.
      let c = C, rgb = fromLch(L, c, target);
      while (c > 0 && rgb.some(v => v < -.0005 || v > 1.0005)) rgb = fromLch(L, c = Math.max(0, c - .004), target);
      result = rgb.map(v => toByte(Math.min(1, Math.max(0, v))));
    }
    remembered.set(key, result);
    return result;
  }
  const COLOR = /#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)/gi;
  const recolor = (text, hue) => text.replace(COLOR, (whole, hex, r, g, b, alpha) => {
    if (hex) {
      if (hex.length < 6) hex = [...hex].map(c => c + c).join("");
      [r, g, b] = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
      alpha = hex.length === 8 ? parseInt(hex.slice(6), 16) / 255 : undefined;
    }
    const next = shift(+r, +g, +b, hue);
    return alpha === undefined ? `rgb(${next})` : `rgba(${next},${alpha})`;
  });

  const originals = new Map();     // 바꾼 규칙과 원래 내용
  const KEEP = /party-answers button:nth-child/;   // 대결 보기 4개는 색으로 구분하므로 바꾸지 않습니다.
  function paint(rules) {
    for (const rule of rules) {
      if (rule.style && !KEEP.test(rule.selectorText || "")) {
        const text = originals.get(rule) ?? rule.style.cssText;
        const next = current.hue === null ? text : recolor(text, current.hue);
        if (next !== text || originals.has(rule)) {
          originals.set(rule, text);
          rule.style.cssText = next;
        }
      }
      if (rule.cssRules?.length) paint(rule.cssRules);
    }
  }
  function paintAll() {
    if (current.hue === null && !originals.size) return;
    for (const sheet of document.styleSheets) if (sheet.ownerNode !== sceneStyle) try { paint(sheet.cssRules); } catch {}   // 다른 사이트의 CSS는 읽을 수 없습니다.
  }

  // ----- 그림 테마 -----
  const embedded = (() => { try { return window !== top && parent === top && Boolean(parent.GStudyShell); } catch { return false; } })();
  const sceneStyle = document.createElement("style");
  const PAINTED = /^(nature|space(?!-(strip|move|foot)))/;   // 물감 느낌의 그림은 webp, 나머지는 svg입니다.
  const art = name => `url("${new URL(`images/themes/${name}.${PAINTED.test(name) ? "webp" : "svg"}`, root).href}?v=${ART}")`;
  // --scene-head 헤더 색 · --scene-mark 로고의 Study · --scene-ink 배너 왼쪽 색 · --scene-ink2 배너 오른쪽 색 · --scene-sky 그림을 받기 전의 배경색 · --scene-foot 바닥 바 색 · --scene-foot-ink 바닥 바 글자색
  const SCENE_CSS = {
    christmas: `:root{--scene-head:#96202f;--scene-mark:#ffd76a;--scene-ink:#7a1727;--scene-ink2:#a82c3c;--scene-sky:#2a4778;--scene-foot:#f3f8fe;--scene-foot-ink:#4b5c74}
html::after{background-image:${art("christmas-move")};background-size:600px;animation:scene-fall 26s linear infinite}
body>header::after,.tool-nav::after{height:36px;background-image:${art("christmas-strip")}}
@keyframes scene-fall{from{transform:translateY(-600px)}to{transform:none}}`,
    seollal: `:root{--scene-head:#17534b;--scene-mark:#ffcf6b;--scene-ink:#123f3a;--scene-ink2:#1f675c;--scene-sky:#fdeed2;--scene-foot:#f1e2c6;--scene-foot-ink:#6a4a30}
html::after{content:none}
body>header::after,.tool-nav::after{height:8px;background-image:${art("seollal-strip")}}`,
    pixel: `@font-face{font-family:"Neo둥근모";src:url("${new URL("fonts/neodgm.woff2", root).href}") format("woff2");font-display:swap}
:root{--scene-head:#2b2350;--scene-mark:#ffd35c;--scene-ink:#2b2350;--scene-ink2:#463a86;--scene-sky:#8fb6f4;--scene-foot:#7d4b2f;--scene-foot-ink:#fff3dc}
html::after{bottom:auto;height:320px;background-image:${art("pixel-move")};background-size:1200px 320px;animation:scene-drift 90s steps(150) infinite}
body>header::after,.tool-nav::after{height:24px;background-image:${art("pixel-strip")}}
@keyframes scene-drift{from{transform:translateX(-1200px)}to{transform:none}}
body *,body *::before,body *::after{border-radius:0!important}
body :is(h1,h2,h3,button,.btn,.logo,.tool-logo,.tool-title,.header-title,.side-menu a,nav a,.tile strong,.kicker,.eyebrow,#timer,.num-line strong,.preview-value,.mini-timer strong,.friend-info a){font-family:"Neo둥근모",Arial,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;font-weight:400;letter-spacing:0}
.side-menu a{font-size:16px}
body :is(.panel,.tile,.first,.tools,.side,.center,.hero,.intro,.timer-card,.stats-card,.calendar-card){box-shadow:5px 5px 0 #2b235066}
body>.mini-timer{box-shadow:5px 5px 0 #2b235066}`,
    space: `:root{--scene-head:#0b1636;--scene-mark:#ffc9c4;--scene-ink:#0c1838;--scene-ink2:#1f4a86;--scene-sky:#0f2550;--scene-foot:#2f2b69;--scene-foot-ink:#dcd9ff}
html::after{background-image:${art("space-move")};background-size:800px;animation:scene-twinkle 5s ease-in-out infinite alternate}
body>header::before{content:"";position:absolute;inset:0;z-index:-1;background:${art("space-strip")} repeat-x 0 60%;opacity:.8}
body>header::after,.tool-nav::after{content:none}
@keyframes scene-twinkle{from{opacity:.15}to{opacity:.95}}`,
    // 헤더 색이 하늘로 스며들어 그림이 끊기지 않습니다.
    nature: `:root{--scene-head:#3f7787;--scene-mark:#ffe2a3;--scene-ink:#33687a;--scene-ink2:#6fa3ad;--scene-sky:#a9cfcf;--scene-foot:#4a784a;--scene-foot-ink:#fff6e0}
html::after{bottom:auto;height:300px;background-image:${art("nature-move")};background-size:1600px 300px;animation:scene-drift 200s linear infinite;-webkit-mask-image:linear-gradient(transparent 80px,#000 210px);mask-image:linear-gradient(transparent 80px,#000 210px)}
body>header::after,.tool-nav::after{height:90px;z-index:-1;background-image:linear-gradient(#3f7787,#3f7787b8 28%,#3f778752 60%,#3f778700)}
.tool-nav{background:#3f7787;color:#fff6e0}
@keyframes scene-drift{from{transform:translateX(-1600px)}to{transform:none}}`
  };
  // 그림 위에 바로 놓이던 글자는 흰 판 위에 올려 어느 그림에서도 잘 읽히게 합니다.
  const sceneBase = id => `
html{background:var(--scene-sky)}
html::before{content:"";position:fixed;inset:0;z-index:-2;background:var(--scene-sky) ${art(id)} left bottom/cover no-repeat}
html::after{content:"";position:fixed;inset:0 -1600px -600px 0;z-index:-1;pointer-events:none;will-change:transform}
html body{background:transparent}
body>header{position:relative;isolation:isolate;background:var(--scene-head)!important;border-bottom:0!important}
body>header::after,.tool-nav::after{content:"";position:absolute;left:0;right:0;top:100%;z-index:5;background-repeat:repeat-x;pointer-events:none}
body>header:has(+.tool-nav)::after{content:none}
.tool-nav{position:relative}
body>header :is(.logo,.tool-logo) span{color:var(--scene-mark)}
/* 배너는 글자가 있는 왼쪽으로 갈수록 그림이 옅어집니다. */
body :is(main,.container)>:is(.hero,.intro),body .main>.hero{background:linear-gradient(90deg,var(--scene-ink) 38%,transparent 66%),${art(id + "-banner")} right bottom/auto 100% no-repeat,linear-gradient(100deg,var(--scene-ink) 35%,var(--scene-ink2))}
body :is(main,.container)>:is(.hero,.intro) p{max-width:min(62%,560px)}
.main>.hero .preview{background:#0000006b}
.side{padding:8px;border-radius:20px;background:#fff}
.centered .side{align-self:start;max-height:100%}
.tools,body .container>.section{padding:22px;border-radius:24px;background:#fff}
/* 바닥 바는 땅 그림 위에 놓습니다. 그림 윗부분은 비어 있어 뒤 배경과 이어집니다. */
body>footer{padding-top:90px;border-top:0;color:var(--scene-foot-ink);background:${art(id + "-foot")} left top/auto 150px repeat-x,linear-gradient(transparent 149px,var(--scene-foot) 149px)}
body>footer .logo,body>footer .logo span,body>footer strong{color:inherit}
.center{background:transparent;border-color:#ffffffb3}
.back{padding:8px 14px;border-radius:10px;background:#fff}
body>main>:is(h1,.muted){margin:0;padding:18px 24px 0;background:#fff;border-radius:20px 20px 0 0}
body>main>h1+.muted{margin-bottom:20px;padding:6px 24px 18px;border-radius:0 0 20px 20px}
@media(max-width:760px){
  body :is(main,.container)>:is(.hero,.intro),body .main>.hero{padding-bottom:104px;background:linear-gradient(0deg,transparent 56px,var(--scene-ink) 97px),${art(id + "-banner")} right bottom/auto 96px no-repeat,var(--scene-ink)}
  body .main>.hero{padding-bottom:84px}
  body :is(main,.container)>:is(.hero,.intro) p{max-width:none}
  .tools,body .container>.section{padding:18px 16px}
}
@media(prefers-reduced-motion:reduce){html::after{animation:none!important}}`;
  function setScene() {
    // 메인페이지 가운데에 뜬 화면은 배경을 비워 바깥의 그림이 비쳐 보이게 합니다.
    sceneStyle.textContent = !current.scene ? "" : sceneBase(current.id) + SCENE_CSS[current.id]
      + (embedded ? "html,html body{background:transparent}html::before,html::after,.tool-nav::after{content:none!important}" : "");
    if (current.scene && !sceneStyle.isConnected) document.head.append(sceneStyle);
  }
  function choose(theme, store) {
    current = theme;
    if (store) try { localStorage.setItem(KEY, theme.id); } catch {}
    setScene();
    paintAll();
    mark();
  }
  // 나중에 덧붙는 스타일(미니 타이머, 퀘스트 등)도 같은 색으로 맞춥니다.
  new MutationObserver(changes => {
    if (current.hue !== null && changes.some(change => [...change.addedNodes].some(node => node.nodeName === "STYLE" && node !== sceneStyle))) paintAll();
  }).observe(document.head, { childList: true });
  // 다른 탭이나 가운데에 떠 있는 화면도 바로 따라 바뀝니다.
  window.addEventListener("storage", event => { if (event.key === KEY || event.key === null) choose(saved(), false); });
  window.addEventListener("pageshow", event => { if (event.persisted) choose(saved(), false); });

  // ----- 설정 버튼과 창 -----
  const style = document.createElement("style");
  // 색 테마의 바닥 바는 헤더와 같은 색입니다. 다른 색처럼 고른 테마에 맞춰 바뀝니다.
  style.textContent = `
body>footer{border-top:0;background:#15233b;color:#b9c8de}
body>footer .logo,body>footer strong{color:#fff}
body>footer .logo span{color:#4aa9ff}
header .settings-btn{display:grid;place-items:center;flex:none;width:42px;height:42px;margin:0;padding:0;border:1px solid #ffffff35;border-radius:10px;background:#ffffff0d;color:white;cursor:pointer}
header .settings-btn:hover{background:#ffffff1f}
.settings-btn svg{width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
header.tool-header .settings-btn,header.header .settings-btn,body>header>.settings-btn{margin:-10px 0}
.settings-btn:focus-visible,.settings button:focus-visible{outline:3px solid #369cf2;outline-offset:3px}
.settings h3+.theme-list{margin-top:10px}
.settings{width:min(420px,calc(100% - 32px));margin:auto;padding:24px;border:0;border-radius:20px;background:white;color:#182840;box-shadow:0 24px 70px #08162b66;font-family:Arial,"Apple SD Gothic Neo","Noto Sans KR",sans-serif;text-align:left}
.settings::backdrop{background:#101c308c}
.settings-head{display:flex;align-items:center;justify-content:space-between;margin-bottom:18px}
.settings h2{margin:0;font-size:21px;letter-spacing:-.04em;color:inherit}
.settings h3{margin:0 0 4px;font-size:15px;color:inherit}
.settings .theme-list+h3{margin-top:20px}
.settings p{margin:0 0 14px;font-size:13px;line-height:1.6;color:#60718a}
.settings-close{width:auto;min-height:40px;margin:0;padding:8px 14px;border:0;border-radius:10px;background:#e9f0f9;color:#24507d;font:inherit;font-size:14px;font-weight:700;cursor:pointer}
.theme-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.theme-list button{display:block;width:100%;margin:0;padding:6px 6px 9px;border:2px solid #e1e8f2;border-radius:14px;background:white;color:inherit;font:inherit;font-size:14px;font-weight:700;text-align:center;cursor:pointer}
.theme-list button:hover{border-color:#b9d9f6}
.theme-list button[aria-checked=true]{border-color:#1d8fe8;box-shadow:0 0 0 1px #1d8fe8}
.theme-list span{display:grid;align-content:space-between;height:62px;margin-bottom:8px;border-radius:9px;overflow:hidden}
.theme-list i{display:block;height:18px}
.theme-list .scene{background:var(--scene-sky) right bottom/auto 100% no-repeat}
.theme-list b{display:block;width:44%;height:13px;border-radius:5px;margin:0 0 10px 9px}`;
  document.head.append(style);
  setScene();
  paintAll();

  let dialog = null;
  function mark() {
    dialog?.querySelectorAll("[data-theme]").forEach(button => {
      const on = button.dataset.theme === current.id;
      button.setAttribute("aria-checked", String(on));
      button.tabIndex = on ? 0 : -1;
    });
  }
  function build() {
    dialog = document.createElement("dialog");
    dialog.className = "settings";
    dialog.setAttribute("aria-labelledby", "settingsTitle");
    dialog.innerHTML = `<div class="settings-head"><h2 id="settingsTitle">설정</h2><button type="button" class="settings-close">닫기</button></div>
<div role="radiogroup" aria-label="테마"><p>누르면 바로 바뀌고, 이 기기에 저장돼요.</p>
<h3>색 테마</h3><div class="theme-list"></div><h3>그림 테마</h3><div class="theme-list"></div></div>`;
    const group = dialog.querySelector("[role=radiogroup]"), lists = dialog.querySelectorAll(".theme-list");
    for (const theme of THEMES) {
      const paintOf = color => theme.hue === null ? color : recolor(color, theme.hue);
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.theme = theme.id;
      button.setAttribute("role", "radio");
      const sample = document.createElement("span"), bar = document.createElement("i"), accent = document.createElement("b");
      if (theme.scene) {
        sample.className = "scene";
        sample.style.cssText = SCENE_CSS[theme.id].match(/:root\{(.*?)\}/)[1];
        sample.style.backgroundImage = art(theme.id + "-banner") + ",linear-gradient(100deg,var(--scene-ink),var(--scene-ink2))";
      } else {
        sample.style.background = paintOf("#ddf0ff");
        bar.style.background = paintOf("#15233b");
        accent.style.background = paintOf("#1d8fe8");
        sample.append(bar, accent);
      }
      button.append(sample, theme.name);
      button.addEventListener("click", () => choose(theme, true));
      lists[theme.scene ? 1 : 0].append(button);
    }
    group.addEventListener("keydown", event => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      choose(THEMES[(THEMES.indexOf(current) + step + THEMES.length) % THEMES.length], true);
      group.querySelector("[aria-checked=true]").focus();
    });
    dialog.querySelector(".settings-close").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
    document.body.append(dialog);
    mark();
  }
  function addButton() {
    const header = document.querySelector("body>header");
    if (!header) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "settings-btn";
    button.title = "설정";
    button.setAttribute("aria-label", "설정");
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.400 15a1.650 1.650 0 00.330 1.820l.060.060a2 2 0 11-2.830 2.830l-.060-.060a1.650 1.650 0 00-2.800 1.170V21a2 2 0 11-4 0v-.090a1.650 1.650 0 00-2.880-1.110l-.060.060a2 2 0 11-2.830-2.830l.060-.060A1.650 1.650 0 003.090 14H3a2 2 0 110-4h.090A1.650 1.650 0 004.600 7.120l-.060-.060a2 2 0 112.830-2.830l.060.060A1.650 1.650 0 0010 3.090V3a2 2 0 114 0v.090a1.650 1.650 0 002.800 1.170l.060-.060a2 2 0 112.830 2.830l-.060.060A1.650 1.650 0 0020.910 10H21a2 2 0 110 4h-.090a1.650 1.650 0 00-1.510 1z"/></svg>`;
    button.addEventListener("click", () => { if (!dialog) build(); dialog.showModal(); });
    (header.querySelector("nav") || header).append(button);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", addButton); else addButton();
})();
