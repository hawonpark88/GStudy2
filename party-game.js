/* 다인원 단어 대결 화면. 진행과 점수는 서버(party_state)가 정하고, 여기서는 그 상태를 그리기만 합니다. */
window.PartyGame = (() => {
  const { db, el, rpc, check, notice, button, every, copy } = GS;
  const SHAPES = ["M12 3l10 18H2z", "M12 1l11 11-11 11L1 12z", "M12 2a10 10 0 100 20 10 10 0 000-20z", "M3 3h18v18H3z"];
  const link = code => `${location.origin}${location.pathname}?party=${code}`;
  const open = id => { location.hash = "party=" + id; };
  const shape = i => { const box = el("span", { "aria-hidden": "true" }); box.innerHTML = `<svg viewBox="0 0 24 24"><path d="${SHAPES[i]}"/></svg>`; return box; };
  function face(player) {
    const letter = () => el("span", { class: "party-face", "aria-hidden": "true" }, [...player.nickname][0] || "G");
    if (!player.avatar_url) return letter();
    const image = el("img", { class: "party-face", alt: "", src: player.avatar_url });
    image.onerror = () => image.replaceWith(letter());
    return image;
  }

  /* 코드 하나로 다인원 대결과 1:1 대결에 모두 들어갈 수 있습니다. */
  async function join(code) {
    try { return "party=" + await rpc("join_party", { p_code: code }); }
    catch (error) { if (error.hint !== "NOT_FOUND") throw error; }
    return "game=" + await rpc("join_battle", { p_code: code });
  }

  async function newView() {
    await QuizGame.banksReady();
    const decks = check(await db.from("flashcard_decks").select("id, title, flashcards(id)").order("updated_at", { ascending: false }));
    const words = GSQuiz.english.words;
    const source = el("select", { id: "partyWords" },
      el("optgroup", { label: "기본 단어" }, el("option", { value: "mid" }, `중학 영단어 (${words.mid.length}개)`), el("option", { value: "high" }, `고등 영단어 (${words.high.length}개)`)),
      decks.length > 0 && el("optgroup", { label: "내 단어 카드" }, decks.map(deck => el("option", { value: deck.id }, `${deck.title} (${deck.flashcards.length}장)`))));
    const asked = new URLSearchParams(location.search).get("deck");
    if (decks.some(deck => deck.id === asked)) source.value = asked;
    const count = el("select", { id: "partyCount" }, [5, 10, 15, 20, 30].map(n => el("option", { value: n }, `${n}문제`)));
    count.value = "10";
    const seconds = el("select", { id: "partySeconds" }, [10, 15, 20].map(n => el("option", { value: n }, `${n}초`)));
    seconds.value = "15";
    return [el("a", { class: "back", href: "#" }, "‹ 문제풀이 첫 화면"),
      el("section", { class: "panel" }, el("h2", {}, "단어 대결방 만들기"),
        el("p", { class: "hint" }, "2명부터 30명까지 같은 문제를 동시에 풀어요. 정답을 빨리 고를수록 점수가 높아요."),
        el("label", { htmlFor: "partyWords" }, "단어"), source,
        el("div", { class: "two" }, el("div", {}, el("label", { htmlFor: "partyCount" }, "문제 수"), count), el("div", {}, el("label", { htmlFor: "partySeconds" }, "문제당 시간"), seconds)),
        el("p", { class: "hint" }, "단어가 적으면 있는 만큼만 나와요."),
        el("div", { class: "actions" }, button("방 만들기", async () => {
          const builtin = words[source.value];
          open(await rpc("create_party", { p_deck: builtin ? null : source.value,
            p_title: builtin ? { mid: "중학 영단어", high: "고등 영단어" }[source.value] : null,
            p_words: builtin ? builtin.map(([word, meaning]) => ({ word, meaning })) : null,
            p_count: Number(count.value), p_seconds: Number(seconds.value) }));
        })))];
  }

  async function view(id, alive) {
    let state = await rpc("party_state", { p_game: id });
    let at = performance.now(), drawn = "", picked = null, polling = false, wake, finishedOnce = false;
    const root = el("section", { class: "party", "aria-label": "단어 대결방" });
    const since = () => (performance.now() - at) / 1000;
    const me = () => state.players.find(player => player.is_me);

    async function poll() {
      if (polling || !alive()) return;
      polling = true;
      try {
        const next = await rpc("party_state", { p_game: id });
        if (!alive()) return;
        state = next; at = performance.now();
        draw();
      } finally { polling = false; }
    }
    /* 다음 단계로 넘어가는 순간에 맞춰 바로 물어봐서 모두의 화면이 함께 바뀌게 합니다. */
    function plan() {
      clearTimeout(wake);
      if (state.status !== "playing") return;
      const wait = state.phase === "reveal" ? state.next_in : state.starts_in > 0 ? state.starts_in : state.left + 0.85;
      wake = setTimeout(() => { if (alive()) poll().catch(error => console.error(error)); }, Math.max(60, wait * 1000 + 40));
    }
    const leave = question => button("나가기", async () => {
      if (question && !confirm(question)) return;
      await rpc("leave_party", { p_game: id });
      location.hash = "";
    }, "secondary");
    const top = () => el("div", { class: "party-top" }, el("span", {}, `${state.idx + 1} / ${state.total}`), el("span", {}, state.title),
      leave("지금 나가면 이 대결에 다시 들어올 수 없어요. 나갈까요?"));

    function lobby() {
      const names = el("div", { class: "party-lobby", "aria-live": "polite" });
      const total = el("p", { class: "state" });
      const start = state.is_host && button("시작하기", async () => { await rpc("start_party", { p_game: id }); await poll(); });
      root.replaceChildren(...[el("div", { class: "party-top" }, el("span", {}, state.title), el("span", {}, `${state.total}문제 · 문제당 ${state.seconds}초`)),
        el("div", { class: "party-code" }, el("small", {}, "문제풀이 화면에서 이 코드를 입력하면 들어올 수 있어요"), el("strong", {}, state.code)),
        total, names,
        el("div", { class: "actions" }, start, button("초대 주소 복사", () => copy(link(state.code)), "secondary"), leave(state.is_host && "방을 닫을까요? 들어온 사람도 모두 나가게 돼요."))].filter(Boolean));
      const shown = new Map();
      lobby.update = () => {
        const now = new Set(state.players.map(player => player.no));
        for (const [no, node] of shown) if (!now.has(no)) { node.remove(); shown.delete(no); }
        for (const player of [...state.players].sort((a, b) => a.no - b.no)) if (!shown.has(player.no)) {
          const chip = el("div", { class: "party-chip" + (player.is_me ? " me" : "") }, face(player), el("span", {}, player.nickname + (player.is_host ? " · 방장" : "")));
          shown.set(player.no, chip); names.append(chip);
        }
        const n = state.players.length;
        total.textContent = `${n}명 참가` + (state.is_host ? n < 2 ? " · 한 명만 더 오면 시작할 수 있어요" : "" : " · 방장이 시작하면 바로 문제가 나와요");
        if (start) start.disabled = n < 2;
      };
      lobby.update();
    }

    function countdown() {
      const number = el("span", {}, "");
      root.replaceChildren(top(), el("p", { class: "party-count" }, number, el("small", {}, state.idx ? "다음 문제" : "곧 시작해요!")));
      const show = () => { number.textContent = Math.max(1, Math.ceil(state.starts_in - since())); };
      show();
      frame(show);
    }
    /* 화면이 바뀌면 저절로 멈추는 짧은 반복 */
    let framer;
    function frame(task) { clearInterval(framer); framer = setInterval(() => alive() ? task() : clearInterval(framer), 100); }

    function answers(reveal) {
      const box = el("div", { class: "party-answers" + (reveal ? " shown" : "") }, state.choices.map((text, i) => {
        const node = el("button", { type: "button", disabled: reveal, onclick: () => pick(i, box) }, shape(i), el("span", {}, text), reveal && el("em", {}, state.picks[i] + "명"));
        if (reveal && i === state.correct) node.classList.add("right");
        if (i === (state.my_choice ?? picked)) node.classList.add("mine");
        return node;
      }));
      return box;
    }
    async function pick(i, box) {
      if (picked !== null) return;
      picked = i;
      const idx = state.idx, nodes = [...box.children];
      nodes.forEach(node => { node.disabled = true; });
      nodes[i].classList.add("mine");
      box.classList.add("picked");
      question.note("답을 보냈어요. 다른 친구들을 기다리는 중…");
      for (let tries = 0; ; tries++) {
        try { await rpc("party_answer", { p_game: id, p_idx: idx, p_choice: i }); break; }
        catch (error) {
          if (error.hint === "ANSWERED") break;
          if (error.hint || tries >= 2 || !alive()) { if (state.idx === idx && alive()) question.note(error.message); return; }
          await new Promise(resolve => setTimeout(resolve, 400));
        }
      }
      poll().catch(error => console.error(error));
    }

    function question() {
      picked = state.my_choice;
      const bar = el("i"), left = el("b"), time = el("div", { class: "party-time" }, left, el("div", {}, bar));
      const note = el("p", { class: "party-note", role: "status" });
      const box = answers(false);
      if (picked !== null) { box.classList.add("picked"); [...box.children].forEach(node => { node.disabled = true; }); }
      root.replaceChildren(top(), time, el("p", { class: "party-word" }, state.word), box, note);
      let fixed = "";
      question.note = text => { fixed = text; note.textContent = text; };
      question.update = () => {
        const here = state.players.filter(player => !player.gone).length;
        note.textContent = (fixed && !state.answered ? fixed : `${here}명 중 ${state.answered}명이 답했어요`) + (picked !== null && state.answered < here ? " · 기다리는 중…" : "");
      };
      question.update();
      const show = () => {
        const rest = Math.max(0, state.left - since());
        left.textContent = Math.ceil(rest);
        bar.style.width = rest / state.seconds * 100 + "%";
        time.classList.toggle("hurry", rest <= 5);
        if (rest <= 0 && picked === null) [...box.children].forEach(node => { node.disabled = true; });
      };
      show();
      frame(show);
    }

    function board(limit) {
      const best = Math.max(1, ...state.players.map(player => player.score));
      const row = player => el("div", { class: "party-row" + (player.is_me ? " me" : "") + (player.gone ? " gone" : "") },
        Object.assign(el("i"), { style: `width:${player.score / best * 100}%` }), el("span", { class: "place" }, player.rank + "위"), face(player),
        el("span", { class: "name" }, player.nickname + (player.is_me ? " (나)" : ""), el("small", {}, `정답 ${player.correct}개` + (player.streak > 1 && !finishedOnce ? ` · ${player.streak}연속` : "") + (player.gone && !finishedOnce ? " · 나감" : ""))),
        el("span", { class: "points" }, player.score.toLocaleString("ko-KR") + "점"));
      const list = state.players.slice(0, limit);
      if (!list.some(player => player.is_me)) list.push(me());
      return el("div", { class: "party-board" }, list.map(row));
    }

    function reveal() {
      clearInterval(framer);
      const mine = me(), missed = state.my_choice === null;
      root.replaceChildren(top(), el("p", { class: "party-word", style: "flex:none;font-size:clamp(26px,6vw,40px);padding:16px 6px" }, state.word), answers(true),
        el("div", { class: "party-result " + (state.my_correct ? "ok" : "no"), role: "status" },
          state.my_correct ? `정답! +${state.my_score.toLocaleString("ko-KR")}점` : missed ? "시간이 지났어요" : "아쉬워요!",
          el("small", {}, state.my_correct ? (mine.streak > 1 ? `${mine.streak}문제 연속 정답` : `지금 ${mine.rank}위예요`) : `정답은 '${state.choices[state.correct]}'`)),
        board(5));
    }

    function finish() {
      clearInterval(framer);
      finishedOnce = true;
      GStudyCache.forget("quests", "achievements");
      const mine = me(), medals = state.players.slice(0, 3);
      const step = (player, i) => player && el("div", { class: "p" + (i + 1) }, face(player), el("strong", {}, player.nickname), el("div", { class: "step" }, player.rank + "위", el("small", {}, player.score.toLocaleString("ko-KR") + "점")));
      const wrong = state.review.filter(item => !item.correct);
      root.replaceChildren(el("div", { class: "party-top" }, el("span", {}, "최종 순위"), el("span", {}, `${state.title} · ${state.total}문제`)),
        el("div", { class: "podium" }, step(medals[1], 1), step(medals[0], 0), step(medals[2], 2)),
        el("p", { class: "party-result" }, mine.rank === 1 && mine.score ? "우승했어요!" : `${state.players.length}명 중 ${mine.rank}위예요`,
          el("small", {}, `${state.total}문제 중 ${mine.correct}개 정답 · ${mine.score.toLocaleString("ko-KR")}점`)),
        board(30),
        el("div", { class: "actions" }, el("a", { class: "btn", href: "#party-new" }, "새 대결방 만들기"), el("a", { class: "btn secondary", href: "#" }, "처음으로")));
      if (wrong.length) root.after(el("section", { class: "panel" }, el("h2", {}, `틀린 단어 ${wrong.length}개`), wrong.map(item => el("div", { class: "item" },
        el("div", {}, el("strong", {}, item.word), el("p", { class: "meta" }, item.meaning + (item.choice ? ` (내 답: ${item.choice})` : "")))))));
    }

    function draw() {
      plan();
      const key = state.status !== "playing" ? state.status : state.phase === "reveal" ? "reveal" + state.idx : (state.word ? "question" : "count") + state.idx;
      if (key === drawn) {
        if (key === "waiting") lobby.update();
        else if (key.startsWith("question")) question.update();
        return;
      }
      drawn = key;
      if (state.status === "waiting") lobby();
      else if (state.status === "finished") finish();
      else if (state.status === "cancelled") {
        clearInterval(framer);
        root.replaceChildren(el("p", { class: "party-word" }, "방이 닫혔어요"), el("div", { class: "actions" }, el("a", { class: "btn", href: "#" }, "처음으로")));
      } else if (state.phase === "reveal") reveal();
      else if (state.word) question();
      else countdown();
    }
    const holder = el("div", {}, root);
    draw();
    every(1000, async () => { if (["waiting", "playing"].includes(state.status)) await poll(); });
    /* 다른 창에 갔다 오면 바로 따라잡습니다. */
    const back = () => { if (!alive()) document.removeEventListener("visibilitychange", back); else if (!document.hidden && !["finished", "cancelled"].includes(state.status)) poll().catch(console.error); };
    document.addEventListener("visibilitychange", back);
    return holder;
  }

  return { newView, view, join };
})();
