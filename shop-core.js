/* 상점과 코인. 메인페이지의 상점 버튼, 상점 화면이 함께 씁니다.
   - 코인과 산 물건은 서버(coin_ledger, shop_inventory)에 있습니다. 가격도 서버의 shop_items에서 정합니다.
   - 산 물건 목록은 이 기기에도 적어 두어, 타이머와 소리가 기다리지 않고 씁니다.
   - 상점 아이콘은 테마마다 다릅니다. 새 그림 테마를 만들면 ICONS에 가게 하나를 더 그려 넣으면 됩니다. */
(() => {
  const OWNED = "gstudy-owned";
  const ICONS = {
    navy: '<path d="M7.5 4.5H11.75L9.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ef4b45"/><path d="M11.75 4.5H16L16 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M16 4.5H20.25L22.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ef4b45"/><path d="M20.25 4.5H24.5L29 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M3 12.5h26" stroke="#0000004d" stroke-width="1"/><path d="M6 16v11.5h20V16" stroke="#ffffff" stroke-width="1.7"/><path d="M9.5 20h5.5v4H9.5z" stroke="#ffffff" stroke-width="1.5"/><path d="M18.5 27.5V20h4.5v7.5" stroke="#ffffff" stroke-width="1.5"/>',
    green: '<path d="M7.5 4.5H11.75L9.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#5fd08f"/><path d="M11.75 4.5H16L16 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M16 4.5H20.25L22.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#5fd08f"/><path d="M20.25 4.5H24.5L29 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M3 12.5h26" stroke="#0000004d" stroke-width="1"/><path d="M6 16v11.5h20V16" stroke="#ffffff" stroke-width="1.7"/><path d="M9.5 20h5.5v4H9.5z" stroke="#ffffff" stroke-width="1.5"/><path d="M18.5 27.5V20h4.5v7.5" stroke="#ffffff" stroke-width="1.5"/>',
    teal: '<path d="M7.5 4.5H11.75L9.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffb454"/><path d="M11.75 4.5H16L16 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M16 4.5H20.25L22.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffb454"/><path d="M20.25 4.5H24.5L29 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M3 12.5h26" stroke="#0000004d" stroke-width="1"/><path d="M6 16v11.5h20V16" stroke="#ffffff" stroke-width="1.7"/><path d="M9.5 20h5.5v4H9.5z" stroke="#ffffff" stroke-width="1.5"/><path d="M18.5 27.5V20h4.5v7.5" stroke="#ffffff" stroke-width="1.5"/>',
    purple: '<path d="M7.5 4.5H11.75L9.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#c79bff"/><path d="M11.75 4.5H16L16 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M16 4.5H20.25L22.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#c79bff"/><path d="M20.25 4.5H24.5L29 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M3 12.5h26" stroke="#0000004d" stroke-width="1"/><path d="M6 16v11.5h20V16" stroke="#ffffff" stroke-width="1.7"/><path d="M9.5 20h5.5v4H9.5z" stroke="#ffffff" stroke-width="1.5"/><path d="M18.5 27.5V20h4.5v7.5" stroke="#ffffff" stroke-width="1.5"/>',
    pink: '<path d="M7.5 4.5H11.75L9.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ff8fb8"/><path d="M11.75 4.5H16L16 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M16 4.5H20.25L22.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ff8fb8"/><path d="M20.25 4.5H24.5L29 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M3 12.5h26" stroke="#0000004d" stroke-width="1"/><path d="M6 16v11.5h20V16" stroke="#ffffff" stroke-width="1.7"/><path d="M9.5 20h5.5v4H9.5z" stroke="#ffffff" stroke-width="1.5"/><path d="M18.5 27.5V20h4.5v7.5" stroke="#ffffff" stroke-width="1.5"/>',
    orange: '<path d="M7.5 4.5H11.75L9.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ff9d3f"/><path d="M11.75 4.5H16L16 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M16 4.5H20.25L22.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ff9d3f"/><path d="M20.25 4.5H24.5L29 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M3 12.5h26" stroke="#0000004d" stroke-width="1"/><path d="M6 16v11.5h20V16" stroke="#ffffff" stroke-width="1.7"/><path d="M9.5 20h5.5v4H9.5z" stroke="#ffffff" stroke-width="1.5"/><path d="M18.5 27.5V20h4.5v7.5" stroke="#ffffff" stroke-width="1.5"/>',
    christmas: '<path d="M7.5 4.5H11.75L9.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#3fae6b"/><path d="M11.75 4.5H16L16 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffe3a1"/><path d="M16 4.5H20.25L22.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#3fae6b"/><path d="M20.25 4.5H24.5L29 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffe3a1"/><path d="M3 12.5h26" stroke="#0000004d" stroke-width="1"/><path d="M6 16v11.5h20V16" stroke="#ffffff" stroke-width="1.7"/><path d="M9.5 20h5.5v4H9.5z" stroke="#ffffff" stroke-width="1.5"/><path d="M18.5 27.5V20h4.5v7.5" stroke="#ffffff" stroke-width="1.5"/><path d="M5.5 8.2L6.9 4.7C7.3 3.5 8.3 2.9 9.3 2.9h13.4c1 0 2 .6 2.4 1.8l1.4 3.5c-.3 1.3-2.1 1.3-2.5 0-.4 2.3-3 2.3-3.4 0-.4 1.2-2.1 1.2-2.5 0-.4 2.8-3.7 2.8-4.1 0-.4 1.2-2 1.2-2.4 0-.4 2-2.9 2-3.3 0-.5 1.3-2.5 1.3-2.8 0z" fill="#ffffff"/><circle cx="12.25" cy="22" r="1.3" fill="#ffd76a"/><circle cx="20.75" cy="23" r="1.3" fill="#7fe0a4"/>',
    seollal: '<path d="M6.5 15v12.5h19V15" stroke="#ffffff" stroke-width="1.7"/><path d="M8.5 5.5h15c1.3 3 3.5 5 6.8 5.8-.3 2.3-1.5 3.6-3.3 3.6-7-1.3-15-1.3-22 0-1.8 0-3-1.3-3.3-3.6C5 10.5 7.2 8.5 8.5 5.5z" fill="#e8604f"/><path d="M7.5 5h17" stroke="#ffffff" stroke-width="2.2"/><path d="M12 7l-1.5 6M16 7v5.8M20 7l1.5 6" stroke="#ffe3b0" stroke-width="1.2"/><path d="M9.5 19h6v5h-6zM12.5 19v5M9.5 21.5h6" stroke="#ffffff" stroke-width="1.2"/><path d="M18.5 27.5V19h4v8.5" stroke="#ffffff" stroke-width="1.5"/><path d="M28.5 15v2" stroke="#ffcf6b" stroke-width="1.2"/><rect x="26.9" y="17" width="3.2" height="4.2" rx="1.4" fill="#ffcf6b"/>',
    pixel: '<path d="M6 4h20v2h-20z" fill="#ffffff"/><path d="M6 6h5v3h-5z" fill="#ff6b8b"/><path d="M4 9h6v3h-6z" fill="#ff6b8b"/><path d="M2 12h7v3h-7z" fill="#ff6b8b"/><path d="M4 15h3v2h-3z" fill="#ff6b8b"/><path d="M11 6h5v3h-5z" fill="#ffffff"/><path d="M10 9h6v3h-6z" fill="#ffffff"/><path d="M9 12h7v3h-7z" fill="#ffffff"/><path d="M11 15h3v2h-3z" fill="#ffffff"/><path d="M16 6h5v3h-5z" fill="#ff6b8b"/><path d="M16 9h6v3h-6z" fill="#ff6b8b"/><path d="M16 12h7v3h-7z" fill="#ff6b8b"/><path d="M18 15h3v2h-3z" fill="#ff6b8b"/><path d="M21 6h5v3h-5z" fill="#ffffff"/><path d="M22 9h6v3h-6z" fill="#ffffff"/><path d="M23 12h7v3h-7z" fill="#ffffff"/><path d="M25 15h3v2h-3z" fill="#ffffff"/><path d="M5 18h2v10h-2z" fill="#ffffff"/><path d="M25 18h2v10h-2z" fill="#ffffff"/><path d="M5 26h22v2h-22z" fill="#ffffff"/><path d="M10 19h6v2h-6z" fill="#ffffff"/><path d="M10 23h6v2h-6z" fill="#ffffff"/><path d="M10 19h2v6h-2z" fill="#ffffff"/><path d="M14 19h2v6h-2z" fill="#ffffff"/><path d="M12 21h2v2h-2z" fill="#7fd8ff"/><path d="M19 19h4v9h-4z" fill="#ffd35c"/><path d="M21 23h1v2h-1z" fill="#7a4a00"/>',
    space: '<path d="M16 5V2.8" stroke="#ffffff" stroke-width="1.5"/><circle cx="16" cy="2.3" r="1.5" fill="#ffd98a"/><path d="M5 13C5.5 8 10 5 16 5s10.5 3 11 8z" fill="#9b8cff"/><path d="M12 5.6C10.3 7.5 9.6 10 9.5 13H16V5c-1.5 0-2.8.2-4 .6zM20 5.6c1.7 1.9 2.4 4.4 2.5 7.4H27c-.4-3.7-3-6.4-7-7.4z" fill="#ffffff"/><path d="M3 13h6.5v1.3a3.25 3.25 0 01-6.5 0z" fill="#9b8cff"/><path d="M9.5 13h6.5v1.3a3.25 3.25 0 01-6.5 0z" fill="#ffffff"/><path d="M16 13h6.5v1.3a3.25 3.25 0 01-6.5 0z" fill="#9b8cff"/><path d="M22.5 13h6.5v1.3a3.25 3.25 0 01-6.5 0z" fill="#ffffff"/><path d="M6.5 17.5V26h19v-8.5M8.5 26l-2 3M23.5 26l2 3" stroke="#ffffff" stroke-width="1.7"/><circle cx="12" cy="21.7" r="2.4" stroke="#ffc9c4" stroke-width="1.5"/><path d="M18 26v-3.5a2.25 2.25 0 014.5 0V26" stroke="#ffffff" stroke-width="1.5"/>',
    nature: '<path d="M7.5 4.5H11.75L9.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#35c9cf"/><path d="M11.75 4.5H16L16 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M16 4.5H20.25L22.5 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#35c9cf"/><path d="M20.25 4.5H24.5L29 12.5V14a3.25 3.25 0 01-6.5 0V12.5z" fill="#ffffff"/><path d="M3 12.5h26" stroke="#0000004d" stroke-width="1"/><path d="M6 16v9.5h20V16" stroke="#ffffff" stroke-width="1.7"/><path d="M9.5 20h5.5v3H9.5z" stroke="#ffffff" stroke-width="1.5"/><path d="M18.5 25.5V20h4.5v5.5" stroke="#ffffff" stroke-width="1.5"/><path d="M2.5 29c1.5-1.6 3-1.6 4.5 0s3 1.6 4.5 0 3-1.6 4.5 0 3 1.6 4.5 0 3-1.6 4.5 0 3 1.6 4.5 0" stroke="#7fe9ee" stroke-width="1.7"/>'
  };
  const icon = (theme, size = 30) => `<svg class="shop-icon" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${ICONS[theme] || ICONS.navy}</svg>`;
  const coin = (size = 18) => `<svg class="coin" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#ffc83d"/><circle cx="12" cy="12" r="8" fill="none" stroke="#a86a00" stroke-width="1.5"/><path d="M15 9.8a3.7 3.7 0 10.5 2.7H12.5" fill="none" stroke="#8a5600" stroke-width="2" stroke-linecap="round"/></svg>`;

  const listeners = new Set();
  let state = null, request = 0;
  const get = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const put = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
  const owned = () => { try { return JSON.parse(get(OWNED)) || []; } catch { return []; } };
  const item = id => state?.items.find(one => one.id === id);

  function accept(next) {
    state = next;
    const mine = JSON.stringify(next.items.filter(one => one.quantity > 0 && one.kind !== "ticket").map(one => one.id));
    if (mine !== get(OWNED)) put(OWNED, mine);
    for (const listener of listeners) try { listener(state); } catch (error) { console.error(error); }
  }
  async function rpc(db, name, args) {
    const { data, error } = await db.rpc(name, args);
    if (error) throw error;
    return data;
  }
  // 가지고 있지 않은 그림 테마를 쓰고 있으면, 상점이 생기기 전부터 쓰던 것은 선물로 받고 아니면 기본 테마로 돌아갑니다.
  async function settleTheme(db) {
    const theme = window.GStudyTheme;
    if (!theme?.isScene || item("theme:" + theme.current)?.quantity > 0) return;
    if (await rpc(db, "claim_theme_gift", { p_item: "theme:" + theme.current })) accept(await rpc(db, "shop_state"));
    else theme.choose("navy");
  }

  window.GStudyShop = {
    icon, coin,
    get state() { return state; },
    listen(listener) { listeners.add(listener); if (state) listener(state); },
    async refresh(db) {
      const mine = ++request, next = await rpc(db, "shop_state");
      if (mine !== request) return state;
      accept(next);
      await settleTheme(db);
      return state;
    },
    async buy(db, one, key) {
      request++;
      accept(await rpc(db, "buy_item", { p_item: one.id, p_price: one.price, p_key: key }));
      window.GStudyCache?.forget("shop", "quests");
    },
    clear() { request++; state = null; put(OWNED, "[]"); }
  };

  // ----- 메인페이지 헤더의 상점 버튼 -----
  const header = document.querySelector("body>header .header-inner");
  if (!header) return;
  const style = document.createElement("style");
  style.textContent = `
.shop-box{position:relative;margin-left:auto}
.shop-box[hidden]{display:none}
.shop-btn{display:inline-flex;align-items:center;gap:11px;min-height:44px;margin:0;padding:0 14px 0 11px;border:1px solid #ffffff35;border-radius:10px;background:#ffffff0d;color:#ffd75e;font:inherit;font-size:15px;font-weight:800;font-variant-numeric:tabular-nums;cursor:pointer}
.shop-btn:hover{background:#ffffff1f}
.shop-btn:focus-visible,.shop-pop a:focus-visible{outline:3px solid #369cf2;outline-offset:3px}
.shop-btn span{display:inline-flex;align-items:center;gap:7px;padding-left:11px;border-left:1px solid #ffffff35}
.shop-icon,.coin{flex:none;display:block}
body>header:has(.shop-pop:not([hidden])){position:relative;z-index:45}
.shop-pop{position:absolute;right:0;top:calc(100% + 10px);width:272px;padding:18px;border:2px solid #e1e8f2;border-radius:18px;background:#fff;color:#182840;font-size:14px;box-shadow:0 14px 34px #08162b40}
.shop-pop[hidden]{display:none}
.shop-pop h2{display:flex;justify-content:space-between;align-items:center;margin:0 0 12px;padding-bottom:12px;border-bottom:1px solid #e1e8f2;font-size:15px;letter-spacing:0}
.shop-pop h2 span{display:inline-flex;align-items:center;gap:6px}
.shop-pop dl{display:grid;gap:9px;margin:0}
.shop-pop dl div{display:flex;justify-content:space-between;gap:12px}
.shop-pop dd{margin:0;font-weight:800;color:#7a4b00;font-variant-numeric:tabular-nums}
.shop-pop p{margin:0;font-size:13px;line-height:1.6;color:#60718a;word-break:keep-all}
.shop-pop a{display:flex;align-items:center;justify-content:center;gap:8px;min-height:46px;margin-top:14px;border:2px solid #0f5f9f;border-bottom-width:4px;border-radius:14px;background:#1573bd;color:#fff;font-weight:800;text-decoration:none}
@media(max-width:760px){.shop-pop{width:min(272px,calc(100vw - 36px))}}`;
  document.head.append(style);
  const box = document.createElement("div");
  box.className = "shop-box";
  box.hidden = true;
  box.innerHTML = `<button type="button" class="shop-btn" aria-expanded="false" aria-controls="shopPop"><i style="display:contents"></i><span>${coin()}<b>0</b></span></button>
<div id="shopPop" class="shop-pop" hidden><h2>오늘 번 코인<span>${coin()}<b>0</b></span></h2><dl></dl><p>출석 30, 공부 25분마다 20(하루 80까지), 퀘스트 하나에 20, 주간 도전 100~200, 업적 100~700코인을 받아요.</p><a href="shop.html"><i style="display:contents"></i>상점 가기</a></div>`;
  header.insertBefore(box, header.querySelector("nav"));
  const button = box.querySelector(".shop-btn"), pop = box.querySelector(".shop-pop"), number = value => Number(value).toLocaleString("ko-KR");
  const toggle = open => { pop.hidden = !open; button.setAttribute("aria-expanded", String(open)); };
  const draw = () => {
    button.firstElementChild.innerHTML = icon(window.GStudyTheme?.current);
    pop.querySelector("a i").innerHTML = icon(window.GStudyTheme?.current, 28);
  };
  draw();
  window.addEventListener("gstudy-theme", draw);
  button.addEventListener("click", () => toggle(pop.hidden));
  pop.querySelector("a").addEventListener("click", () => toggle(false));
  document.addEventListener("click", event => { if (!box.contains(event.target)) toggle(false); });
  window.addEventListener("blur", () => { if (document.activeElement?.tagName === "IFRAME") toggle(false); });
  box.addEventListener("keydown", event => { if (event.key === "Escape" && !pop.hidden) { toggle(false); button.focus(); } });
  GStudyShop.listen(({ coins, today }) => {
    box.hidden = false;
    button.querySelector("b").textContent = number(coins);
    button.setAttribute("aria-label", `상점, 내 코인 ${number(coins)}개`);
    const names = { attendance: () => "출석", study: one => `공부 ${one.count * 25}분`, daily_quest: one => `퀘스트 ${one.count}개`, weekly_challenge: one => `주간 도전 ${one.count}개`, achievement: one => `업적 ${one.count}개` };
    const rows = Object.keys(names).filter(kind => today[kind]);
    pop.querySelector("h2 b").textContent = number(rows.reduce((sum, kind) => sum + Number(today[kind].coins), 0));
    pop.querySelector("dl").replaceChildren(...rows.map(kind => {
      const row = document.createElement("div"), name = document.createElement("dt"), value = document.createElement("dd");
      name.textContent = names[kind](today[kind]);
      value.textContent = "+" + number(today[kind].coins);
      row.append(name, value);
      return row;
    }));
    pop.querySelector("p").hidden = rows.length > 0;
  });
  // 코인을 불러오지 못해도 상점으로 갈 수 있게 버튼은 보여 줍니다.
  GStudyShop.show = () => { if (!state) button.querySelector("b").textContent = "상점"; button.setAttribute("aria-label", "상점"); box.hidden = false; };
  GStudyShop.hide = () => { box.hidden = true; toggle(false); };
})();
