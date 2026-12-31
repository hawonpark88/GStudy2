/* 타이머 화면이 아닌 곳에서 한쪽 구석에 떠 있는 작은 타이머입니다. 시간과 상태는 timer-core.js의 것을 그대로 보여 줍니다. */
(() => {
  if (GStudyNavigation.embedded) return;                     // 메인페이지 가운데에 뜬 화면에서는 바깥의 미니 타이머를 씁니다.
  const root = new URL(".", document.currentScript.src);
  const T = window.GStudyTimer, P = window.GStudyPomodoro;
  const onTimerPage = () => (window.GStudyShell ? GStudyShell.page : GStudyNavigation.pageOf(location.href) || "").startsWith("timer/");

  const style = document.createElement("style");
  style.textContent = `
.mini-timer{position:fixed;right:max(24px,calc((100vw - 1440px)/2));bottom:20px;z-index:40;width:320px;display:grid;grid-template-columns:1fr auto auto;gap:8px;align-items:center;padding:12px;border-radius:18px;background:#15233b;color:white;box-shadow:0 14px 36px #08162b59;font-family:"NanumSquareRound",Arial,"Apple SD Gothic Neo","Noto Sans KR",sans-serif}
.mini-timer[hidden]{display:none}
.mini-timer a{display:block;min-width:0;color:inherit;text-decoration:none;padding:2px 4px;border-radius:10px}
.mini-timer small{display:flex;align-items:center;gap:7px;font-size:12px;color:#a7c4e4;font-weight:700;margin:0 0 3px}
.mini-timer small span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mini-timer small i{width:8px;height:8px;border-radius:50%;background:#ffc544;flex:none}
.mini-timer.on small i{background:#3ddc84;box-shadow:0 0 0 4px #3ddc8433}
.mini-timer.rest small i{background:#60b7ff}
.mini-timer strong{display:block;font-size:25px;line-height:1.1;letter-spacing:0;font-variant-numeric:tabular-nums}
.mini-timer button{font:inherit;font-size:13px;font-weight:800;border:0;border-radius:11px;min-height:44px;padding:0 13px;margin:0;cursor:pointer;background:#2b3f5f;color:white;white-space:nowrap}
.mini-timer button.end{background:#1d8fe8}
.mini-timer button:disabled{opacity:.55;cursor:default}
.mini-timer a:focus-visible,.mini-timer button:focus-visible{outline:3px solid #60b7ff;outline-offset:2px}
.mini-timer p{grid-column:1/-1;margin:0;padding:0 4px 2px;font-size:13px;line-height:1.5;color:#d3e6fb}
.mini-timer p:empty{display:none}
/* 타이머가 글자를 가리지 않게 자리를 비웁니다. 바닥글이 있으면 바닥글 안에서 비워 그 아래로 배경이 드러나지 않습니다. */
.has-mini-timer:not(.centered) body:not(:has(>footer)){padding-bottom:104px}
.has-mini-timer body>footer{padding-bottom:104px}
@media(min-width:761px){.has-mini-timer body>footer:has(.footer-inner){padding-bottom:0}.has-mini-timer .footer-inner{min-height:108px;padding-right:344px}}
.has-mini-timer .rail{padding-bottom:100px}
.has-mini-timer #notice{bottom:112px}
@media(min-width:1100px) and (max-width:1320px){.mini-timer{width:270px;gap:6px;padding:10px}.mini-timer strong{font-size:21px}.mini-timer button{padding:0 10px}}
@media(max-width:760px){.mini-timer{left:12px;right:12px;width:auto;bottom:max(12px,env(safe-area-inset-bottom))}}`;
  document.head.append(style);

  const make = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };
  const subject = make("span"), time = make("strong"), message = make("p");
  message.setAttribute("role", "status");
  const link = make("a", { href: new URL("timer/timer.html", root).href, title: "타이머 화면으로 가기" }, make("small", {}, make("i"), subject), time);
  const pause = make("button", { type: "button" }), end = make("button", { type: "button", className: "end", textContent: "종료", title: "지금까지의 시간을 저장하고 끝내요" });
  const box = make("div", { className: "mini-timer", hidden: true }, link, pause, end, message);
  box.setAttribute("role", "region");
  box.setAttribute("aria-label", "공부 타이머");
  document.body.append(box);

  let note = 0;
  const clock = seconds => [seconds / 3600, seconds % 3600 / 60, seconds % 60].map(n => String(Math.floor(n)).padStart(2, "0")).join(":");
  function say(text) {
    message.textContent = text;
    clearTimeout(note);
    note = setTimeout(() => { message.textContent = ""; note = 0; draw(); }, 4000);
  }
  // 뽀모도로일 때는 이번 집중이나 휴식의 남은 시간을 보여 줍니다.
  function tick() {
    if (box.hidden) return;
    if (P.phase !== "idle") time.textContent = clock(Math.ceil(P.left));
    else if (T.hasUnsaved) time.textContent = clock(T.seconds);
  }
  function draw() {
    box.hidden = onTimerPage() || !(T.hasUnsaved || note || P.resting);
    document.documentElement.classList.toggle("has-mini-timer", !box.hidden);
    if (box.hidden) return;
    const running = Boolean(T.active);
    box.classList.toggle("on", running);
    box.classList.toggle("rest", P.resting);
    if (P.resting) subject.textContent = P.phase === "break" ? (P.long ? "긴 휴식" : "쉬는 시간") : "휴식 끝 · 다시 집중해요";
    else if (running && P.phase === "focus") subject.textContent = `${T.subject} 집중 중 · ${P.done + 1}번째`;
    else if (T.hasUnsaved) subject.textContent = T.subject + (running ? " 공부 중" : " 일시정지");
    pause.textContent = running ? "일시정지" : P.phase === "break" ? "건너뛰기" : P.phase === "ready" ? "시작" : "계속";
    pause.setAttribute("aria-label", running ? "타이머 일시정지" : P.phase === "break" ? "쉬는 시간 건너뛰기" : P.phase === "ready" ? "다음 집중 시작" : "타이머 계속하기");
    pause.disabled = end.disabled = T.busy || !(T.hasUnsaved || P.resting);
    tick();
  }
  const act = task => async () => {
    try { await task(); }
    catch (error) { console.error(error); say("저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요."); draw(); }
  };
  pause.addEventListener("click", act(() => T.active ? T.pause() : P.start(T.subject || P.subject)));
  end.addEventListener("click", act(async () => {
    if (!T.hasUnsaved) return P.stop();
    const name = T.subject, seconds = T.seconds;
    if (!await T.save()) return;
    P.stop();
    subject.textContent = name + " 저장 완료";
    time.textContent = clock(seconds);
    say("공부 기록에 더했어요.");
    draw();
  }));

  T.listen(draw);
  P.listen(draw);
  setInterval(tick, 250);
  window.GStudyMiniTimer = { draw };

  // 이 화면이 이미 만든 연결로 로그인한 회원을 확인합니다.
  const client = window.GS?.db || (typeof supabaseClient !== "undefined" ? supabaseClient : db);
  T.use(client);
  const open = session => {
    if (session) T.connect(client, session.user.id).catch(error => console.error("타이머 확인 오류:", error));
    else T.disconnect();
  };
  client.auth.getSession().then(({ data }) => open(data.session), console.error);
  // onAuthStateChange 안에서 바로 조회하면 멈출 수 있어 한 박자 뒤에 엽니다.
  client.auth.onAuthStateChange((event, session) => { if (event !== "INITIAL_SESSION") setTimeout(() => open(session), 0); });
  draw();
})();
