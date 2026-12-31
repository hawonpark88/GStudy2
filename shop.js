/* 상점 화면. 상품, 가격, 가진 개수는 서버의 shop_state()가 알려 주고, 사는 것도 서버가 확인합니다. */
const { db, $, el, button, notice, run, routes, start } = GS;
const Shop = GStudyShop, number = value => Number(value).toLocaleString("ko-KR");
const svg = html => { const box = el("template"); box.innerHTML = html; return box.content; };
const coins = (value, size = 18) => el("span", { class: "price" }, svg(Shop.coin(size)), number(value));

const THEME_BACK = { christmas: "#96202f", seollal: "#17534b", pixel: "#2b2350", space: "#0b1636", nature: "#0a5f9c" };
const TICKETS = {
  shield: ["#e2f1fd", '<rect x="9" y="13" width="38" height="34" rx="7" fill="#fff" stroke="#1573bd" stroke-width="3.5"/><path d="M9 23h38" stroke="#1573bd" stroke-width="3.5"/><path d="M19 8v9M37 8v9" stroke="#1573bd" stroke-width="4" stroke-linecap="round"/><path d="M43 29l14 5v9c0 9-6 14-14 17-8-3-14-8-14-17v-9z" fill="#2f9e66" stroke="#fff" stroke-width="3"/><path d="M36.5 44l5 5 8.5-9" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'],
  quest: ["#eee8fc", '<rect x="8" y="10" width="30" height="36" rx="6" fill="#fff" stroke="#7a56d8" stroke-width="3.5"/><path d="M15 21h16M15 29h10" stroke="#7a56d8" stroke-width="3.5" stroke-linecap="round"/><circle cx="43" cy="43" r="16" fill="#7a56d8" stroke="#fff" stroke-width="3"/><path d="M35 41a8.5 8.5 0 0114.5-4M51 45a8.5 8.5 0 01-14.5 4M50 31.500V38h-6.500M36 54.500V48h6.500" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'],
  name: ["#fdeadf", '<path d="M7 20a5 5 0 015-5h40a5 5 0 015 5v5a7 7 0 000 14v5a5 5 0 01-5 5H12a5 5 0 01-5-5v-5a7 7 0 000-14z" fill="#fff" stroke="#d5622a" stroke-width="3.5"/><circle cx="24" cy="27" r="4.5" fill="#d5622a"/><path d="M16 40c1-5 4-7 8-7s7 2 8 7z" fill="#d5622a"/><path d="M39 27h9M39 36h9" stroke="#d5622a" stroke-width="3.5" stroke-linecap="round"/>']
};
const SOUNDS = {
  "sound:rain": ["#dfeefb", '<path d="M18 34a10 10 0 01-1-20 14 14 0 0127-2 11 11 0 013 22z" fill="#fff" stroke="#1573bd" stroke-width="3.5" stroke-linejoin="round"/><path d="M20 42l-3 8M32 42l-3 8M44 42l-3 8" stroke="#1573bd" stroke-width="4" stroke-linecap="round"/>'],
  "sound:waves": ["#d9f3f3", '<path d="M6 40c2-16 13-26 27-26 9 0 15 5 16 11-6-3-13-1-14 5-1 7 7 11 23 10v10H6z" fill="#fff" stroke="#13808a" stroke-width="3.5" stroke-linejoin="round"/><path d="M15 41c1-9 6-15 13-17" stroke="#13808a" stroke-width="3.5" stroke-linecap="round"/>'],
  "sound:fire": ["#fde9dc", '<path d="M32 7c2 9 13 13 13 25a13 13 0 01-26 1c0-6 3-9 5-13 1 4 3 5 5 6 2-6 1-12 3-19z" fill="#fff" stroke="#d2541c" stroke-width="3.5" stroke-linejoin="round"/><path d="M13 54l38-7M13 47l38 7" stroke="#8a4a22" stroke-width="5" stroke-linecap="round"/>'],
  "sound:forest": ["#e2f4e6", '<path d="M10 36c0-12 9-20 20-20 3-5 8-7 13-6 4 1 7 4 7 8l7 3-7 4c0 14-9 23-21 23H12z" fill="#fff" stroke="#2b7d4b" stroke-width="3.5" stroke-linejoin="round"/><path d="M20 38c8 2 15-2 17-10M28 48v8M36 46v10" stroke="#2b7d4b" stroke-width="3.5" stroke-linecap="round"/><circle cx="42" cy="18.500" r="2.500" fill="#2b7d4b"/>'],
  "sound:clock": ["#ece9fb", '<circle cx="32" cy="32" r="23" fill="#fff" stroke="#6a4fc4" stroke-width="3.5"/><path d="M32 18v14l9 6" stroke="#6a4fc4" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M32 12.500v2M32 49.500v2M12.500 32h2M49.500 32h2" stroke="#6a4fc4" stroke-width="3" stroke-linecap="round"/>'],
  "alarm:bell": ["#fff1cc", '<path d="M14 44c5-4 5-9 5-16a13 13 0 0126 0c0 7 0 12 5 16z" fill="#fff" stroke="#a86a00" stroke-width="3.5" stroke-linejoin="round"/><path d="M27 50a5.500 5.500 0 0010 0M32 14V9" stroke="#a86a00" stroke-width="3.5" stroke-linecap="round"/>'],
  "alarm:marimba": ["#fde6e6", '<path d="M10 16h8v36h-8zM22 20h8v28h-8zM34 24h8v20h-8zM46 28h8v12h-8z" fill="#fff" stroke="#c23c3c" stroke-width="3.5" stroke-linejoin="round"/><path d="M36 14l14-8" stroke="#c23c3c" stroke-width="3.5" stroke-linecap="round"/><circle cx="34" cy="15" r="4" fill="#c23c3c"/>'],
  "alarm:musicbox": ["#fbe6f1", '<rect x="8" y="26" width="40" height="26" rx="5" fill="#fff" stroke="#b83c7f" stroke-width="3.5"/><path d="M48 40h8v-7" stroke="#b83c7f" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="56" cy="31" r="3" fill="#b83c7f"/><path d="M24 44V34l10-2v10" stroke="#b83c7f" stroke-width="3" stroke-linejoin="round"/><circle cx="21.500" cy="44" r="3" fill="#b83c7f"/><circle cx="31.500" cy="42" r="3" fill="#b83c7f"/><path d="M18 18l4-8M30 18V9M42 18l-4-8" stroke="#b83c7f" stroke-width="3" stroke-linecap="round"/>']
};
const TABS = { theme: "테마", ticket: "아이템", sound: "타이머 소리" };
const isSound = item => item.kind === "sound" || item.kind === "alarm";
// 산 것을 쓰고 있는지, 쓰거나 그만 쓰려면 무엇을 바꾸는지. 모두 이 기기에 저장됩니다.
const USE = {
  theme: { get: () => GStudyTheme.current, set: id => GStudyTheme.choose(id || "navy") },
  sound: { get: () => GStudySound.chosen("sound"), set: id => GStudySound.choose("sound", id) },
  alarm: { get: () => GStudySound.chosen("alarm"), set: id => GStudySound.choose("alarm", id) }
};
const LEADS = {
  theme: "그림 테마는 배경 그림까지 바뀌어요. 색 테마는 무료예요.",
  ticket: "필요할 때 쓰는 이용권이에요.",
  sound: "공부하는 동안 나오는 배경 소리와 뽀모도로 알림음이에요. 크기는 설정(톱니바퀴)에서 바꿔요."
};
const nameOf = item => item.id.split(":")[1];
let tab = "theme", redrawFocus = "", hearing = "";

function dialogOf(className, ...children) {
  const dialog = el("dialog", { class: "shop-dialog " + className }, ...children);
  dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

function confirmBuy(item) {
  const have = Number(Shop.state.coins), short = item.price - have, key = crypto.randomUUID();
  const row = (name, value) => el("div", {}, el("dt", {}, name), el("dd", {}, value));
  const pay = button("사기", async () => {
    await Shop.buy(db, item, key);
    redrawFocus = item.id;
    dialog.close();
    draw();
    notice(`${item.name} 구매 완료!` + (item.kind === "ticket" ? "" : " '적용하기'를 누르면 바로 바뀌어요."));
  }, "buy");
  const dialog = dialogOf("", el("h2", {}, short > 0 ? "코인이 모자라요" : `${item.name} 사기`),
    short > 0 && el("p", { class: "hint" }, `${number(short)}코인이 더 필요해요. 출석, 공부, 퀘스트, 업적으로 모을 수 있어요.`),
    el("dl", {}, row("내 코인", number(have)), row("가격", number(item.price)), short > 0 ? row("모자란 코인", number(short)) : row("산 뒤 남는 코인", number(have - item.price))),
    el("div", { class: "actions" }, el("button", { type: "button", class: "btn secondary", onclick: () => dialog.close() }, short > 0 ? "닫기" : "취소"), short <= 0 && pay));
}

function card(item) {
  const id = nameOf(item), mine = item.quantity > 0, soldOut = item.month_limit && item.month_bought >= item.month_limit;
  const using = item.kind !== "ticket" && USE[item.kind].get() === id;
  let view;
  if (item.kind === "ticket" || isSound(item)) {
    const [back, drawing] = (item.kind === "ticket" ? TICKETS[id] : SOUNDS[item.id]) || ["#edf3fa", ""];
    view = el("div", { class: "good-view ticket" }, el("span", { style: `background:${back}` }, svg(`<svg width="64" height="64" viewBox="0 0 64 64" fill="none" aria-hidden="true">${drawing}</svg>`)));
  }
  else view = el("div", { class: "good-view" }, el("img", { src: `images/shop/${id}.webp`, alt: `${item.name} 미리보기`, width: 640, height: 400, loading: "lazy" }));
  const icon = item.kind === "theme" && el("i", { style: `background:${THEME_BACK[id] || "#15233b"}` }, svg(Shop.icon(id, 28)));
  const buy = () => el("button", { type: "button", class: "btn small buy", disabled: Boolean(soldOut), onclick: () => confirmBuy(item) }, soldOut ? "이번 달 끝" : "사기");
  const apply = () => using ? button("그만 쓰기", () => { redrawFocus = item.id; USE[item.kind].set(""); draw(); }, "small secondary")
    : button("적용하기", () => { redrawFocus = item.id; USE[item.kind].set(id); draw(); }, "small");
  return el("article", { class: "good", "data-id": item.id }, view,
    el("div", { class: "good-body" }, el("strong", {}, icon, item.name), el("p", {}, item.about),
      item.kind === "ticket" && el("p", { class: "have" }, `보유 ${item.quantity}개` + (item.month_limit ? ` · 이번 달 ${item.month_bought}/${item.month_limit}개 구매` : ""))),
    el("div", { class: "good-foot" }, item.kind !== "ticket" && mine ? el("span", { class: "mine" }, using ? "사용 중" : "보유 중") : coins(item.price),
      el("div", { class: "btns" }, isSound(item) && el("button", { type: "button", class: "btn small secondary hear", "aria-pressed": String(hearing === item.id), "aria-label": `${item.name} ${hearing === item.id ? "멈추기" : "미리 듣기"}`, onclick: () => hear(item) }, hearing === item.id ? "멈추기" : "미리 듣기"),
        item.kind === "ticket" || !mine ? buy() : apply())));
}

// 미리 듣기. 한 번 더 누르면 멈춥니다.
async function hear(item) {
  if (hearing === item.id) return GStudySound.stopPreview();
  if (GStudySound.muted) return notice("소리가 꺼져 있어요. 설정(톱니바퀴)에서 켜 주세요.", true);
  const show = id => {
    const focused = document.activeElement?.closest?.(".good")?.dataset.id;
    hearing = id;
    if (tab !== "sound") return;
    draw();
    if (focused) document.querySelector(`[data-id="${focused}"] .hear`)?.focus();
  };
  try {
    const playing = GStudySound.preview(item.kind, nameOf(item), () => { if (hearing === item.id) show(""); });
    show(item.id);
    await playing;
  } catch (error) { show(""); notice(error.message, true); }
}

// 색 테마는 누구나 무료로 씁니다.
const colorThemes = () => el("section", { class: "colors" }, el("h2", {}, "색 테마", el("span", {}, "무료")),
  el("div", { class: "color-list", role: "group", "aria-label": "색 테마" }, GStudyTheme.colors.map(({ id, name, sample: [back, bar, accent] }) =>
    el("button", { type: "button", "data-theme": id, "aria-pressed": String(GStudyTheme.current === id), onclick: () => {
      GStudyTheme.choose(id);
      draw();
      document.querySelector(`.color-list [data-theme=${id}]`)?.focus();
    } }, el("span", { style: `background:${back}` }, el("i", { style: `background:${bar}` }), el("b", { style: `background:${accent}` })), name))));

function draw() {
  const { items, coins: have } = Shop.state;
  $("app").replaceChildren(el("section", { class: "panel" },
    el("div", { class: "shop-top" },
      el("nav", { class: "shop-tabs", "aria-label": "상품 종류" }, Object.entries(TABS).map(([kind, name]) => el("a", { href: "#" + kind, "aria-current": kind === tab ? "page" : null }, name))),
      el("span", { class: "my-coins" }, svg(Shop.coin(22)), `내 코인 ${number(have)}`)),
    el("p", { class: "hint shop-lead" }, LEADS[tab]),
    tab === "sound" ? [["sound", "배경 소리", "타이머가 켜져 있는 동안 나오고, 일시정지하면 멈춰요."], ["alarm", "알림음", "뽀모도로의 집중이나 휴식이 끝나면 울려요."]].map(([kind, title, about]) =>
      el("section", { class: "sound-group" }, el("h2", {}, title), el("p", { class: "hint" }, about), el("div", { class: "goods" }, items.filter(item => item.kind === kind).map(card))))
      : el("div", { class: "goods" }, items.filter(item => item.kind === tab).map(card)),
    tab === "theme" && colorThemes()));
  if (redrawFocus) document.querySelector(`[data-id="${redrawFocus}"] .good-foot .btns button:last-child`)?.focus();
  redrawFocus = "";
}

start(async () => {
  // 불러오지 못하면 이유를 보여 주고 다시 시도할 수 있게 합니다.
  const open = async () => {
    $("app").replaceChildren(GS.loading());
    try { await Shop.refresh(db); show(); }
    catch (error) {
      console.error("상점 조회 오류:", error);
      $("app").replaceChildren(el("section", { class: "panel" }, GS.failed(new Error("상점을 불러오지 못했어요. " + GS.explain(error)), open)));
    }
  };
  const show = () => {
    if (!Shop.state) return;
    const next = location.hash.slice(1);
    tab = TABS[next] ? next : "theme";
    if (hearing && tab !== "sound") GStudySound.stopPreview();
    draw();
  };
  window.addEventListener("pagehide", () => { if (hearing) GStudySound.stopPreview(); });
  window.addEventListener("hashchange", show);
  window.addEventListener("gstudy-theme", () => { if (!redrawFocus && Shop.state) draw(); });
  await open();
});
