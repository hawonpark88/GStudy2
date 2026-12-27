/* 타이머의 실행 상태와 시간을 사이트 전체에서 함께 쓰는 곳입니다.
   - 진짜 기록은 서버(study_sessions, study_unsaved)에 있습니다. 화면을 옮기거나 새로고침해도 시간이 끊기지 않습니다.
   - 같은 상태를 이 기기에도 적어 두어, 다른 화면을 열면 서버를 기다리지 않고 바로 이어서 보여 줍니다.
   - 메인페이지 가운데에 뜬 화면은 바깥 메인페이지의 타이머를 그대로 씁니다. 그래서 타이머는 항상 하나입니다. */
(() => {
  const outside = (() => {
    try { return window !== top && parent === top && parent.GStudyShell && parent.GStudyTimer || null; } catch { return null; }
  })();
  if (outside) { window.GStudyTimer = outside; return; }

  const KEY = "gstudy-timer:";
  const listeners = new Set();
  let own = null, db = null, userId = null, state = blank(), busy = false, ready = null, checkedAt = 0;

  function blank() { return { active: null, unsaved: [] }; }
  // 진행 중인 공부는 이 기기에서 시작한 때(clientStart)부터 잽니다. 기기와 서버의 시계가 달라도 맞습니다.
  const secondsOf = record => Math.max(0, ((record.ended_at ? new Date(record.ended_at).getTime() : Date.now())
    - (record.clientStart ?? new Date(record.started_at).getTime())) / 1000);

  function tell(event = {}) {
    for (const listener of [...listeners]) {
      try { listener(event); } catch (error) { console.error(error); }
    }
  }
  function apply(next, event) {
    state = next;
    if (userId) try {
      if (state.active || state.unsaved.length) localStorage.setItem(KEY + userId, JSON.stringify(state));
      else localStorage.removeItem(KEY + userId);
    } catch {}
    tell(event);
  }
  function remembered() {
    try {
      for (const key of Object.keys(localStorage))
        if (key.startsWith(KEY) && key !== KEY + userId) localStorage.removeItem(key);
      return { ...blank(), ...JSON.parse(localStorage.getItem(KEY + userId)) };
    } catch { return blank(); }
  }
  const fromServer = data => ({
    unsaved: data.unsaved,
    active: data.active && { ...data.active, clientStart: Date.now() - (new Date(data.now) - new Date(data.active.started_at)) }
  });

  // 서버에 요청하고 결과(진행 중인 공부, 저장하지 않은 시간)를 한 번에 받습니다.
  // seconds는 버튼을 누른 순간까지의 시간이라서, 요청이 늦게 도착해도 공부 시간이 늘어나지 않습니다.
  async function request(action, seconds = null) {
    const { data, error } = await db.rpc("timer_sync", { p_action: action, p_seconds: seconds });
    if (error) throw error;
    return data;
  }

  // 누르는 즉시 화면을 바꾸고 서버에 요청합니다. 실패하면 누르기 전으로 되돌리고 오류를 던집니다.
  // limit을 주면 진행 중인 공부를 그 시간(초)까지만 셉니다. 뽀모도로의 집중 시간이 끝났을 때 씁니다.
  async function change(action, limit = Infinity) {
    if (busy || !db) return null;
    const before = state, seconds = state.active ? Math.min(limit, secondsOf(state.active)) : null;
    let unsaved = state.unsaved;
    if (state.active) {
      const { subject, started_at } = state.active;
      unsaved = [...unsaved, { subject, started_at, ended_at: new Date(new Date(started_at).getTime() + seconds * 1000).toISOString() }];
    }
    busy = true;
    apply({ active: null, unsaved });
    let event = {};
    try {
      const data = await request(action, seconds);
      state = fromServer(data);
      if (data.saved.length) {
        event = { saved: data.saved };
        GStudyCache.forget("timer", "records", "growth", "achievements", "ranking", "homeStats", "quests");
      }
      return data;
    } catch (error) {
      state = before;
      throw error;
    } finally {
      busy = false;
      checkedAt = Date.now();
      apply(state, event);
    }
  }

  async function refresh() {
    if (busy || !db) return;
    checkedAt = Date.now();
    const user = userId, before = state;
    const data = await request("state");
    // 기다리는 동안 버튼을 눌렀거나 회원이 바뀌었으면 옛 결과이므로 버립니다.
    if (busy || user !== userId || state !== before) return;
    apply(fromServer(data));
  }

  window.GStudyTimer = {
    get user() { return userId; },
    get active() { return state.active; },
    get activeSeconds() { return state.active ? secondsOf(state.active) : 0; },
    get unsaved() { return state.unsaved; },
    get busy() { return busy; },
    get hasUnsaved() { return Boolean(state.active) || state.unsaved.length > 0; },
    get subject() { return (state.active || state.unsaved.at(-1))?.subject || ""; },
    get seconds() { return [...state.unsaved, ...(state.active ? [state.active] : [])].reduce((sum, record) => sum + secondsOf(record), 0); },

    // 메인페이지의 연결을 먼저 등록합니다. 가운데 화면의 연결을 쓰면 그 화면이 닫힐 때 끊기기 때문입니다.
    use(client) { own = client; },
    // 로그인한 회원의 타이머를 엽니다. 여러 번 불러도 한 번만 준비하고, 서버의 최신 상태를 받으면 끝납니다.
    connect(client, id) {
      if (ready && id === userId) return ready;
      db = own || client; userId = id; busy = false;
      state = remembered();
      tell();
      const had = Boolean(state.active);
      const mine = ready = refresh();
      // 시작을 누르자마자 화면을 옮기면 저장 요청이 아직 가는 중일 수 있어 한 번 더 확인합니다.
      if (had) mine.then(() => { if (!state.active) setTimeout(() => refresh().catch(console.error), 2500); }, () => {});
      mine.catch(() => { if (ready === mine) ready = null; });
      return mine;
    },
    disconnect() {
      if (!userId) return;
      try { localStorage.removeItem(KEY + userId); } catch {}
      db = userId = ready = null; busy = false;
      state = blank();
      tell();
    },
    // 화면마다 바뀔 때 부를 함수를 등록합니다. 돌려받은 함수를 부르면 그만 듣습니다.
    listen(listener) { listeners.add(listener); return () => listeners.delete(listener); },

    async start(subject) {
      if (busy || state.active || !db) return;
      const before = state, start = Date.now(), started_at = new Date(start).toISOString();
      // 누르는 즉시 시간이 흐르고, 서버 저장은 뒤에서 진행합니다.
      busy = true;
      this.seen();
      apply({ ...state, active: { subject, started_at, clientStart: start } });
      try {
        const { data, error } = await db.from("study_sessions")
          .insert({ user_id: userId, subject, started_at, duration_seconds: 0 }).select("subject, started_at").single();
        if (error) throw error;
        state = { ...before, active: { ...data, clientStart: start } };
      } catch (error) {
        state = before;
        throw error;
      } finally {
        busy = false;
        checkedAt = Date.now();
        apply(state);
      }
    },
    pause: limit => change("pause", limit),
    discard: () => change("discard"),
    async save() {
      // 앞서 누른 버튼을 처리하는 중이면 끝난 다음에 저장합니다.
      while (busy) await new Promise(resolve => setTimeout(resolve, 50));
      return this.hasUnsaved ? change("save") : null;
    },
    refresh,

    // 이번에 사이트를 연 뒤로 저장하지 않은 기록이 있는 것을 알고 있는지. 처음 한 번만 알려 주려고 씁니다.
    get known() { try { return sessionStorage.getItem("gstudy-timer-known") === "1"; } catch { return true; } },
    seen() { try { sessionStorage.setItem("gstudy-timer-known", "1"); } catch {} },

    // 창을 닫거나 다른 사이트로 나갈 때 저장하지 않은 기록이 있으면 브라우저 안내 창을 띄웁니다.
    // 사이트 안에서 화면을 옮길 때는 타이머가 이어지므로 띄우지 않습니다.
    warnOnLeave() {
      let moving = false, timer;
      const inside = href => {
        try { if (GStudyNavigation.pageOf(href) === null && !new URL(href).pathname.endsWith("/login.html")) return; } catch { return; }
        moving = true;
        clearTimeout(timer);
        timer = setTimeout(() => { moving = false; }, 3000);
      };
      window.addEventListener("click", event => {
        const link = !event.defaultPrevented && event.target.closest?.("a[href]");
        if (link) inside(link.href);
      });
      window.navigation?.addEventListener("navigate", event => {
        if (event.navigationType !== "reload" && !event.destination.sameDocument) inside(event.destination.url);
      });
      window.addEventListener("beforeunload", event => {
        if (moving || !this.hasUnsaved) return;
        event.preventDefault();
        event.returnValue = "";
      });
    }
  };

  // 다른 탭에서 누른 버튼도 바로 따라갑니다.
  window.addEventListener("storage", event => {
    if (!userId || event.key !== KEY + userId || busy) return;
    state = remembered();
    tell();
  });
  // 다른 기기에서 누른 것은 이 화면으로 돌아왔을 때와 1분마다 확인합니다.
  const check = () => {
    if (db && !document.hidden && Date.now() - checkedAt > 15000) refresh().catch(error => console.error("타이머 확인 오류:", error));
  };
  window.addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);
  setInterval(() => { if (state.active || state.unsaved.length) check(); }, 60000);
})();
