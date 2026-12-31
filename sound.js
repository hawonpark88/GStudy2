/* 사이트에서 나는 모든 소리입니다. 타이머가 켜져 있는 동안의 배경 소리, 뽀모도로 알림음, 상점의 미리 듣기가 여기서 나옵니다.
   - 크기와 음소거는 설정(톱니바퀴, theme.js)에서 정해 이 기기에 저장합니다. 여기서는 그 값을 따르기만 합니다.
   - 소리 파일(sounds)은 녹음이 아니라 직접 계산해서 만든 것이라 저작권 문제가 없습니다. 산 소리만 내려받습니다.
   - 메인페이지 가운데에 뜬 화면은 바깥 메인페이지의 것을 그대로 씁니다. 그래서 화면을 옮겨도 소리가 끊기지 않습니다. */
(() => {
  const outside = (() => {
    try { return window !== top && parent === top && parent.GStudyShell && parent.GStudySound || null; } catch { return null; }
  })();
  if (outside) { window.GStudySound = outside; return; }

  const root = new URL(".", document.currentScript.src), VERSION = "2";
  const T = window.GStudyTimer, VOLUME = "gstudy-sound", OWNED = "gstudy-owned", CHOICE = { sound: "gstudy-timer-sound", alarm: "gstudy-timer-alarm" };
  // 배경 소리는 끊김 없이 되풀이합니다. 숫자는 한 바퀴의 길이(초)입니다.
  const LOOPS = { rain: 24, waves: 48, fire: 28, forest: 36, clock: 8 };
  const NAMES = { sound: { rain: "빗소리", waves: "파도", fire: "모닥불", forest: "숲속 새소리", clock: "시계 초침" }, alarm: { bell: "맑은 종", marimba: "마림바", musicbox: "오르골" } };
  const get = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const put = (key, value) => { try { localStorage.setItem(key, value); } catch {} };

  let context = null, output = null, playing = null, wanted = "", release = null, listening = null, retry = 0;
  const files = new Map();

  const level = () => {
    try { const { volume = 70, muted = false } = JSON.parse(get(VOLUME)) || {}; return muted ? 0 : (volume / 100) ** 2; } catch { return .49; }
  };
  // 소리는 화면을 누른 적이 있어야 낼 수 있어, 버튼을 누를 때 준비합니다.
  function prepare() {
    try {
      if (!context) {
        context = new AudioContext();
        output = context.createGain();
        output.gain.value = level();
        output.connect(context.destination);
      }
      if (context.state !== "running") context.resume().catch(() => {});
    } catch (error) { console.error("소리 준비 오류:", error); }
    return context;
  }
  function file(name) {
    if (!files.has(name)) files.set(name, (async () => {
      const response = await fetch(new URL(`sounds/${name}.mp3?v=${VERSION}`, root));
      if (!response.ok) throw new Error("소리 파일을 받지 못했습니다.");
      return context.decodeAudioData(await response.arrayBuffer());
    })().catch(error => { files.delete(name); throw error; }));
    return files.get(name);
  }
  // 소리 하나를 틀고, 부르면 부드럽게 멈추는 함수를 돌려줍니다.
  function play(buffer, loop, onended) {
    const source = context.createBufferSource(), fade = context.createGain(), now = context.currentTime;
    source.buffer = buffer;
    if (loop) { source.loop = true; source.loopStart = .3; source.loopEnd = .3 + loop; }
    fade.gain.setValueAtTime(loop ? .0001 : 1, now);
    if (loop) fade.gain.linearRampToValueAtTime(1, now + 1);
    source.connect(fade).connect(output);
    source.onended = () => { fade.disconnect(); onended?.(); };
    source.start(now, loop ? .3 : 0);
    return () => {
      const at = context.currentTime;
      fade.gain.cancelScheduledValues(at);
      fade.gain.setValueAtTime(fade.gain.value, at);
      fade.gain.linearRampToValueAtTime(0, at + .4);
      source.stop(at + .45);
    };
  }

  const owned = kind => {
    try { return (JSON.parse(get(OWNED)) || []).filter(id => id.startsWith(kind + ":")).map(id => id.slice(kind.length + 1)).filter(id => NAMES[kind][id]); } catch { return []; }
  };
  const chosen = kind => { const id = get(CHOICE[kind]); return id && owned(kind).includes(id) ? id : ""; };

  // ----- 배경 소리: 공부 시간이 흐르는 동안만 나옵니다 -----
  function halt() {
    playing?.();
    playing = null;
    release?.();
    release = null;
  }
  async function follow() {
    const next = T.active && !listening && level() > 0 ? chosen("sound") : "";
    if (next && context?.state !== "running" && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) prepare();
    if (next === wanted) return;
    halt();
    wanted = next;
    if (!next) return;
    const still = () => wanted === next;
    // 탭을 여러 개 열어 두어도 한 탭에서만 나옵니다. 그 탭을 닫으면 다른 탭이 이어받습니다.
    const run = () => new Promise(done => {
      if (!still()) return done();
      release = done;
      (async () => {
        if (!prepare()) return;
        const buffer = await file(next);
        if (still() && release === done && !playing) playing = play(buffer, LOOPS[next]);
      })().catch(error => {
        console.error("배경 소리 오류:", error);
        if (still()) { halt(); wanted = ""; retry = Date.now() + 15000; }
      });
    });
    if (navigator.locks) navigator.locks.request("gstudy-ambient", run).catch(console.error); else run();
  }
  setInterval(() => { if (Date.now() >= retry) follow(); }, 1000);
  T.listen(() => { if (!T.active || Date.now() >= retry) follow(); });

  // ----- 알림음 -----
  function beep() {
    [660, 880, 660, 880].forEach((pitch, i) => {
      const tone = context.createOscillator(), volume = context.createGain(), at = context.currentTime + i * .28;
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(.0001, at);
      volume.gain.exponentialRampToValueAtTime(.37, at + .03);
      volume.gain.exponentialRampToValueAtTime(.0001, at + .25);
      tone.connect(volume).connect(output);
      tone.start(at); tone.stop(at + .26);
    });
  }
  async function ring(id) {
    if (!id) return beep();
    try { play(await file("alarm-" + id)); } catch (error) { console.error("알림음 오류:", error); beep(); }
  }

  function stopPreview() {
    if (!listening) return;
    const { stop, ended } = listening;
    listening = null;
    stop?.();
    ended?.();
    follow();
  }
  function applyVolume() {
    if (output) output.gain.setTargetAtTime(level(), context.currentTime, .03);
    follow();
  }

  window.GStudySound = {
    names: NAMES,
    get muted() { return level() === 0; },
    owned,
    chosen,
    choose(kind, id) { put(CHOICE[kind], id); if (kind === "sound") prepare(); follow(); },
    // 시작 버튼을 누를 때 불러, 나중에 알림음이 바로 나오게 합니다.
    prepare() { if (prepare() && chosen("alarm")) file("alarm-" + chosen("alarm")).catch(() => {}); },
    alarm() { if (prepare()?.state === "running") ring(chosen("alarm")); },
    // 설정 창에서 크기를 들어 볼 때 냅니다.
    test() { stopPreview(); if (prepare()) ring(chosen("alarm")); },
    // 상점의 미리 듣기. 배경 소리는 15초 동안 나옵니다. 끝나거나 멈추면 ended를 부릅니다.
    async preview(kind, id, ended) {
      stopPreview();
      if (!prepare()) throw new Error("이 브라우저에서는 소리를 낼 수 없어요.");
      const mine = listening = { ended, stop: null };
      follow();
      let buffer;
      try { buffer = await file(kind === "alarm" ? "alarm-" + id : id); }
      catch { if (listening === mine) stopPreview(); throw new Error("소리를 불러오지 못했어요. 인터넷 연결을 확인해 주세요."); }
      if (listening !== mine) return;
      const finish = () => { if (listening === mine) stopPreview(); };
      mine.stop = play(buffer, kind === "sound" ? LOOPS[id] : 0, finish);
      if (kind === "sound") setTimeout(finish, 15000);
    },
    stopPreview
  };

  window.addEventListener("gstudy-volume", applyVolume);
  window.addEventListener("storage", event => { if (event.key === VOLUME) applyVolume(); else if (event.key === CHOICE.sound || event.key === OWNED) follow(); });
  for (const name of ["pointerdown", "keydown"]) window.addEventListener(name, () => { if (wanted && context?.state !== "running") prepare(); }, true);
})();
