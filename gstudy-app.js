/* 새 학습 기능 페이지들이 함께 쓰는 연결, 로그인 확인, 화면 도구입니다. */
(() => {
  const db = window.supabase.createClient(
    "https://qhlrfjngxxqkiaywdyco.supabase.co",
    "sb_publishable_hEE2tteHoPQc6WPxTigT2A_Y1tmeS0h"
  );
  const $ = id => document.getElementById(id);

  /* 사용자 입력은 항상 텍스트로만 넣어 HTML로 해석되지 않게 합니다. */
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === undefined || value === null) continue;
      if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
      else if (key === "class") node.className = value;
      else if (key in node && key !== "list") node[key] = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.flat(9).filter(child => child !== null && child !== undefined && child !== false));
    return node;
  }

  function explain(error) {
    const text = error?.message || "알 수 없는 오류입니다.";
    if (["PGRST202", "PGRST205", "42P01", "42883"].includes(error?.code))
      return "이 기능의 데이터베이스 설정이 아직 적용되지 않았습니다. supabase/migrations의 SQL을 실행해 주세요.";
    if (/failed to fetch|load failed|networkerror/i.test(text)) return "인터넷 연결을 확인하고 다시 시도해 주세요.";
    if (error?.code === "42501") return "이 작업을 할 권한이 없습니다.";
    if (error?.code === "PGRST301" || /jwt expired/i.test(text)) return "로그인이 만료되었습니다. 다시 로그인해 주세요.";
    return text;
  }
  function check({ data, error }) {
    if (error) {
      const wrapped = new Error(explain(error));
      wrapped.hint = error.hint;
      wrapped.code = error.code;
      throw wrapped;
    }
    return data;
  }
  const rpc = async (name, args) => check(await db.rpc(name, args));

  let noticeTimer;
  function notice(text, isError = false) {
    let box = $("notice");
    if (!box) document.body.append(box = el("div", { id: "notice", role: "status", hidden: true }));
    box.textContent = text;
    box.className = isError ? "error" : "";
    box.hidden = false;
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { box.hidden = true; }, isError ? 6000 : 3000);
  }
  /* 실행하는 동안 버튼을 잠그고, 오류를 안내합니다. */
  async function run(button, task) {
    if (button?.disabled) return;
    if (button) button.disabled = true;
    try { return await task(); }
    catch (error) { console.error(error); notice(error.message, true); }
    finally { if (button) button.disabled = false; }
  }
  const button = (text, task, className = "") => {
    const node = el("button", { type: "button", class: "btn " + className }, text);
    node.addEventListener("click", () => run(node, task));
    return node;
  };
  const loading = () => el("p", { class: "state" }, "불러오는 중...");
  const empty = text => el("p", { class: "state" }, text);
  const failed = (error, retry) => el("div", { class: "state" },
    el("p", {}, error.message), retry && button("다시 불러오기", retry, "secondary"));

  /* 처음 쓰는 사람에게는 펼쳐서, 이미 쓰고 있으면 접어서 보여 줍니다. */
  const guide = (first, ...steps) => el("details", { class: "guide", open: first },
    el("summary", {}, "사용 방법"), el("ol", {}, steps.map(([title, text]) => el("li", {}, el("strong", {}, title), el("span", {}, text)))));

  /* #이름=값 주소로 화면을 바꿉니다. 뒤로 가기도 그대로 동작합니다. */
  let version = 0, timers = [];
  function stop() { timers.forEach(clearInterval); timers = []; }
  function routes(root, map) {
    async function show() {
      const mine = ++version;
      stop();
      const [name, value] = location.hash.slice(1).split("=");
      root.replaceChildren(loading());
      window.scrollTo(0, 0);
      try {
        const view = await (map[name] || map[""])(value ? decodeURIComponent(value) : "", () => mine === version);
        if (mine === version && view) root.replaceChildren(...[view].flat());
      } catch (error) {
        console.error(error);
        if (mine === version) root.replaceChildren(el("section", { class: "panel" }, failed(error, show),
          name ? el("a", { href: "#", class: "btn secondary" }, "목록으로") : null));
      }
    }
    window.addEventListener("hashchange", show);
    show();
    return show;
  }
  /* 화면이 보일 때만 주기적으로 실행하고, 화면을 옮기면 자동으로 멈춥니다. */
  function every(ms, task) {
    let busy = false;
    timers.push(setInterval(async () => {
      if (busy || document.hidden) return;
      busy = true;
      try { await task(); } catch (error) { console.error(error); } finally { busy = false; }
    }, ms));
  }

  async function start(callback) {
    try {
      const { data, error } = await db.auth.getSession();
      if (error) throw error;
      if (!data.session) { GStudyNavigation.requireLogin(); return; }
      await callback(data.session.user);
    } catch (error) {
      console.error(error);
      $("app").replaceChildren(el("section", { class: "panel" }, failed(new Error("로그인 상태를 확인하지 못했습니다."), () => location.reload())));
    }
  }

  const duration = seconds => {
    const s = Math.max(0, Math.floor(seconds)), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
    return h ? `${h}시간 ${m}분` : m ? `${m}분 ${s % 60}초` : `${s}초`;
  };
  const when = value => new Date(value).toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); notice("복사했습니다."); }
    catch { window.prompt("아래 내용을 복사해 주세요.", text); }
  }

  /* ---------- AI 사진 인식 ---------- */
  async function invokeScan(options) {
    const { data, error } = await db.functions.invoke("ai-scan", options);
    if (!error) return data;
    let message = "AI 사진 인식에 연결하지 못했습니다. 직접 입력해 주세요.";
    try { message = (await error.context.json()).error || message; } catch {}
    throw new Error(message);
  }
  let readiness;
  const scanReady = () => readiness ||= invokeScan({ method: "GET" }).then(data => data?.ready === true, () => false);
  function toBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.split(",")[1]);
      reader.onerror = () => reject(new Error("사진을 읽지 못했습니다."));
      reader.readAsDataURL(blob);
    });
  }
  function scanBox(mode, onResult) {
    const input = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true });
    const pick = el("button", { type: "button", class: "btn secondary", disabled: true }, "사진으로 AI 인식");
    const status = el("p", { class: "hint", role: "status" }, "AI 사진 인식을 확인하고 있어요...");
    scanReady().then(ready => {
      pick.disabled = !ready;
      status.textContent = ready
        ? "사진 속 글자를 AI가 읽어 와요. 저장하기 전에 결과를 확인하고 고칠 수 있어요."
        : "AI 사진 인식은 아직 설정 전이에요. 아래에 직접 입력하면 모든 기능을 쓸 수 있어요.";
    });
    pick.addEventListener("click", () => input.click());
    input.addEventListener("change", async () => {
      const file = input.files[0];
      input.value = "";
      if (!file) return;
      pick.disabled = true;
      status.textContent = "사진을 읽고 있어요. 잠시만 기다려 주세요...";
      try {
        const image = await toBase64(await GStudyImages.toJpeg(file, 1600, 0.85));
        const data = await invokeScan({ body: { mode, image } });
        const summary = onResult(data);
        status.textContent = `${summary} 틀린 곳이 없는지 확인해 주세요. (오늘 남은 횟수 ${data.remaining}회)`;
      } catch (error) {
        console.error(error);
        status.textContent = error.message;
      } finally { pick.disabled = false; }
    });
    return el("div", { class: "scan" }, pick, input, status);
  }

  window.GS = { db, $, el, rpc, check, notice, run, button, loading, empty, failed, guide, routes, every, start, duration, when, copy, scanBox };
})();
