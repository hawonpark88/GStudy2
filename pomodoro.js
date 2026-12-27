/* 뽀모도로: 집중과 휴식을 번갈아 합니다. 공부 시간은 timer-core.js가 재고, 여기서는 언제 멈추고 쉴지만 정합니다.
   - 집중 시간이 끝나면 타이머를 일시정지하므로 쉬는 시간은 공부 시간에 들어가지 않습니다.
   - 화면을 닫아 두거나 컴퓨터가 잠들어 늦게 알아차려도, 공부 시간은 정한 집중 시간까지만 셉니다.
   - 쉬는 시간이 끝나도 저절로 시작하지 않습니다. 자리를 비운 시간이 기록되지 않게 하려는 것입니다.
   - 메인페이지 가운데에 뜬 화면은 바깥 메인페이지의 것을 그대로 씁니다. */
(() => {
  const outside = (() => {
    try { return window !== top && parent === top && parent.GStudyShell && parent.GStudyPomodoro || null; } catch { return null; }
  })();
  if (outside) { window.GStudyPomodoro = outside; return; }

  const T = window.GStudyTimer, KEY = "gstudy-pomodoro:", LONG_EVERY = 4;
  const listeners = new Set();
  // phase: idle(시작 전) · focus(집중, 일시정지 포함) · break(휴식) · ready(휴식이 끝나 다음 집중을 기다림)
  const blank = () => ({ on: false, focus: 25, rest: 5, phase: "idle", base: 0, until: 0, done: 0, day: "", subject: "" });
  let user = null, state = blank(), working = false, retryAt = 0, sound = null;
  const today = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);

  function load() {
    try {
      for (const key of Object.keys(localStorage)) if (key.startsWith(KEY) && key !== KEY + user) localStorage.removeItem(key);
      return { ...blank(), ...JSON.parse(localStorage.getItem(KEY + user)) };
    } catch { return blank(); }
  }
  function tell() { for (const listener of [...listeners]) try { listener(); } catch (error) { console.error(error); } }
  function set(next) {
    state = { ...state, ...next };
    if (user) try { localStorage.setItem(KEY + user, JSON.stringify(state)); } catch {}
    tell();
  }
  const elapsed = () => state.phase === "focus" ? Math.max(0, T.seconds - state.base) : 0;
  const done = () => state.day === today() ? state.done : 0;
  const isLong = () => done() > 0 && done() % LONG_EVERY === 0;
  const longRest = () => Math.min(state.rest * 3, 60);

  // 소리는 버튼을 누른 적이 있는 화면에서만 낼 수 있어, 시작을 누를 때 준비해 둡니다.
  function prepareSound() {
    try { sound ||= new AudioContext(); if (sound.state === "suspended") sound.resume(); } catch {}
  }
  function alarm(title, body) {
    prepareSound();
    if (sound?.state === "running") [660, 880, 660, 880].forEach((pitch, i) => {
      const tone = sound.createOscillator(), volume = sound.createGain(), at = sound.currentTime + i * .28;
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(.0001, at);
      volume.gain.exponentialRampToValueAtTime(.18, at + .03);
      volume.gain.exponentialRampToValueAtTime(.0001, at + .25);
      tone.connect(volume).connect(sound.destination);
      tone.start(at); tone.stop(at + .26);
    });
    try { if (document.hidden && Notification.permission === "granted") new Notification(title, { body, icon: "/favicon.png" }); } catch {}
  }

  // 탭을 여러 개 열어 두어도 한 탭만 단계를 넘기고 소리를 냅니다.
  async function step(task) {
    if (working || Date.now() < retryAt) return;
    working = true;
    const guarded = async lock => { if (lock === null) return; state = load(); await task(); };
    try { await (navigator.locks ? navigator.locks.request("gstudy-pomodoro", { ifAvailable: true }, guarded) : guarded()); }
    catch (error) { console.error("뽀모도로 전환 오류:", error); retryAt = Date.now() + 5000; }
    finally { working = false; }
  }
  async function finishFocus() {
    if (state.phase !== "focus" || !T.active || T.busy) return;
    const over = elapsed() - state.focus * 60;
    if (over < 0) return;
    if (!await T.pause(Math.max(0, T.activeSeconds - over))) return;
    const count = done() + 1, long = count % LONG_EVERY === 0, rest = long ? longRest() : state.rest;
    const until = Date.now() - over * 1000 + rest * 60000, late = until <= Date.now();
    set({ phase: late ? "ready" : "break", until, done: count, day: today(), subject: T.subject || state.subject });
    alarm("집중 시간이 끝났어요", late ? "다음 집중을 시작해 보세요." : `${rest}분 동안 쉬어요.`);
  }
  function finishBreak() {
    if (state.phase !== "break" || Date.now() < state.until) return;
    set({ phase: "ready" });
    alarm("쉬는 시간이 끝났어요", "다음 집중을 시작해 보세요.");
  }
  function tick() {
    if (!user || !state.on) return;
    if (state.phase === "focus" && T.active && !T.busy && elapsed() >= state.focus * 60) step(finishFocus);
    else if (state.phase === "break" && Date.now() >= state.until) step(finishBreak);
  }
  setInterval(tick, 250);

  T.listen(() => {
    if (user !== T.user) { user = T.user; state = user ? load() : blank(); tell(); }
    if (!user || T.busy || working) return;
    // 집중하던 중에 저장하거나 초기화했으면 처음으로 돌아갑니다.
    if (state.phase === "focus" && !T.hasUnsaved) set({ phase: "idle", base: 0 });
    // 다른 기기에서 시작한 공부는 지금부터 한 번의 집중으로 셉니다.
    else if (state.on && T.active && state.phase !== "focus") set({ phase: "focus", base: T.seconds, subject: T.subject });
  });
  window.addEventListener("storage", event => {
    if (!user || event.key !== KEY + user) return;
    state = load();
    tell();
  });

  const minutes = (value, max, fallback) => Math.min(max, Math.max(1, Math.round(Number(value)) || fallback));
  window.GStudyPomodoro = {
    get on() { return state.on; },
    get phase() { return state.on ? state.phase : "idle"; },
    get focus() { return state.focus; },
    get rest() { return state.rest; },
    get subject() { return state.subject; },
    get done() { return done(); },
    get long() { return isLong(); },
    get resting() { return state.on && (state.phase === "break" || state.phase === "ready"); },
    // 이번 단계에서 남은 시간(초)
    get left() {
      if (state.phase === "break") return Math.max(0, (state.until - Date.now()) / 1000);
      if (state.phase === "ready") return 0;
      return Math.max(0, state.focus * 60 - elapsed());
    },
    listen(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    turn(on) { if (user && !T.active && !T.busy) set({ on, phase: "idle", base: 0 }); },
    setup(focus, rest) {
      if (!user || state.phase === "focus" || state.phase === "break") return;
      set({ focus: minutes(focus, 180, 25), rest: minutes(rest, 60, 5) });
    },
    async start(subject) {
      if (T.busy || T.active) return;
      if (!state.on) return T.start(subject);
      prepareSound();
      const before = state;
      if (state.phase !== "focus") set({ phase: "focus", base: T.seconds, subject });
      try { await T.start(subject); } catch (error) { set(before); throw error; }
    },
    stop() { if (state.phase !== "idle") set({ phase: "idle", base: 0 }); }
  };
})();
