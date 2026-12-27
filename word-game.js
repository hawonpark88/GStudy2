const { db, el, rpc, check, notice, button, empty, guide, routes, every, start, copy, $ } = GS;
const panel = (...children) => el("section", { class: "panel" }, ...children);
const params = new URLSearchParams(location.search);
const go = id => { location.hash = "game=" + id; };
const inviteUrl = code => `${location.origin}${location.pathname}?room=${code}`;

/* 진행 중인 대결과 받은 초대. 게임 첫 화면과 카드 게임 화면에서 함께 씁니다. */
function battleBox(alive) {
  const battles = el("div", {});
  async function loadBattles() {
    const [{ invites, active }, party] = await Promise.all([rpc("my_battles"), rpc("my_party")]);
    if (!alive()) return;
    battles.replaceChildren(...[
      party && panel(el("div", { class: "head" }, el("h2", {}, "참가 중인 단어 대결방이 있어요"), button("돌아가기", async () => { location.hash = "party=" + party; }))),
      active && panel(el("div", { class: "head" }, el("h2", {}, "진행 중인 대결이 있어요"), button("돌아가기", async () => go(active)))),
      invites.length && panel(el("h2", {}, "받은 대결 초대"), invites.map(invite => el("div", { class: "item" },
        el("div", {}, el("strong", {}, `${invite.host}님의 초대`), el("p", { class: "meta" }, invite.title)),
        el("div", { class: "actions" },
          button("입장", async () => go(await rpc("join_battle", { p_code: invite.code })), "small"),
          button("거절", async () => { await rpc("decline_battle", { p_game: invite.id }); await loadBattles(); }, "small secondary")))))
    ].filter(Boolean));
  }
  loadBattles().catch(error => console.error(error));
  every(5000, loadBattles);
  return battles;
}

/* 입장 코드 입력칸. 다인원 대결과 1:1 대결 코드를 모두 받습니다. */
function codeBox(id) {
  const input = el("input", { id, maxLength: 6, placeholder: "예: AB3K7P", autocomplete: "off", autocapitalize: "characters" });
  const enter = button("입장하기", async () => {
    if (!input.value.trim()) { input.focus(); throw new Error("입장 코드를 입력해 주세요."); }
    location.hash = await PartyGame.join(input.value);
  });
  input.addEventListener("keydown", event => { if (event.key === "Enter") enter.click(); });
  return [el("label", { htmlFor: id }, "입장 코드"), input, el("div", { class: "actions" }, enter)];
}

async function hubView(_, alive) {
  const count = el("strong", {}, "…");
  QuizGame.review.list().then(rows => { count.textContent = rows.length ? `${rows.length}문제` : "아직 없어요"; }, error => { console.error(error); count.textContent = "불러오지 못했어요"; });
  return [battleBox(alive),
    panel(el("h2", {}, "과목 고르기"), QuizGame.subjectTiles()),
    el("div", { class: "two" },
      panel(el("h2", {}, "복습 목록"), el("p", { class: "hint" }, "틀린 문제가 자동으로 모여요. ", count), el("div", { class: "actions" }, el("a", { class: "btn", href: "#review" }, "복습하기"))),
      panel(el("h2", {}, "내 단어 카드 게임"), el("p", { class: "hint" }, "플래시카드로 만든 단어로 혼자 풀거나 친구와 대결해요."), el("div", { class: "actions" }, el("a", { class: "btn", href: "#cards" }, "카드 게임·친구 대결")))),
    panel(el("h2", {}, "단어 대결방"), el("p", { class: "hint" }, "최대 30명이 같은 문제를 동시에 풀고 순위를 겨뤄요."),
      el("div", { class: "two party-entry" },
        el("div", {}, el("h3", {}, "방 만들기"), el("p", { class: "hint" }, "단어와 문제 수를 고르고 코드로 친구들을 불러요."), el("div", { class: "actions" }, el("a", { class: "btn", href: "#party-new" }, "대결방 만들기"))),
        el("div", {}, el("h3", {}, "참가하기"), codeBox("partyCode"))))];
}

async function cardsView(_, alive) {
  const decks = check(await db.from("flashcard_decks").select("id, title, flashcards(status)").order("updated_at", { ascending: false }));
  const battles = el("div", {}, el("a", { class: "back", href: "#" }, "‹ 문제풀이 첫 화면"), battleBox(alive));

  const joinPanel = panel(el("h2", {}, "코드로 대결 들어가기"), codeBox("roomCode"));
  const help = guide(!decks.length, ["카드 고르기", "플래시카드로 만든 단어가 문제로 나와요."], ["혼자 또는 친구와", "친구에게는 6자리 코드를 보내요."], ["뜻 고르기", "빨리 맞힐수록 점수가 높아요."]);
  if (!decks.length) return [battles, help, panel(el("h2", {}, "먼저 단어 카드를 만들어요"), el("p", { class: "hint" }, "뜻이 다른 카드 4장부터 게임을 할 수 있어요. 친구가 만든 대결은 카드 없이도 들어갈 수 있어요."),
    el("div", { class: "actions" }, el("a", { class: "btn", href: "flashcards.html#new" }, "카드 만들기"))), joinPanel];

  const deck = el("select", { id: "deck" }, decks.map(d => el("option", { value: d.id }, `${d.title} (${d.flashcards.length}장)`)));
  if (decks.some(d => d.id === params.get("deck"))) deck.value = params.get("deck");
  const count = el("select", { id: "count" }, [5, 10, 20, 30].map(n => el("option", { value: n }, `${n}문제`)));
  count.value = "10";
  const nickname = el("input", { id: "invite", maxLength: 30, placeholder: "비워 두면 코드로 초대", autocomplete: "off" });
  const solo = again => async () => go(await rpc("start_solo_game", { p_deck: deck.value, p_count: Number(count.value), p_only_again: again }));
  return [battles, help,
    panel(el("h2", {}, "문제 고르기"), el("label", { htmlFor: "deck" }, "카드 묶음"), deck,
      el("label", { htmlFor: "count" }, "문제 수"), count,
      el("p", { class: "hint" }, "한 문제당 15초예요. 카드가 적으면 있는 만큼만 나와요.")),
    el("div", { class: "two" },
      panel(el("h2", {}, "혼자 하기"), el("p", { class: "hint" }, "내 카드로 게임하듯 외워요."),
        el("div", { class: "actions" }, button("시작하기", solo(false)), button("다시 공부할 단어만", solo(true), "secondary"))),
      panel(el("h2", {}, "친구와 1:1 대결"), el("label", { htmlFor: "invite" }, "상대방 닉네임 (선택)"), nickname,
        el("div", { class: "actions" }, button("대결방 만들기", async () =>
          go(await rpc("create_battle", { p_deck: deck.value, p_count: Number(count.value), p_invite: nickname.value })))),
        el("p", { class: "hint" }, "셋 이상이면 ", el("a", { href: "#party-new" }, "단어 대결방"), "에서 하세요."))),
    joinPanel];
}

async function gameView(id, alive) {
  let state = await rpc("game_state", { p_game: id });
  let fetchedAt = Date.now(), stage = "", asking = false, countdown;
  const scoreBox = el("div", {}), body = el("div", {});
  const root = panel(scoreBox, body);

  function scoreboard() {
    const cell = (who, label) => el("div", {}, el("span", {}, label), el("strong", {}, `${who.score}점`),
      el("span", {}, `${who.answered} / ${state.total} 문제`),
      el("div", { class: "track" }, Object.assign(el("i"), { style: `width:${who.answered / state.total * 100}%` })));
    if (!["playing", "finished"].includes(state.status)) { scoreBox.replaceChildren(); return; }
    scoreBox.replaceChildren(el("div", { class: "score" + (state.opponent ? "" : " one") },
      cell(state.me, state.me.nickname + " (나)"), state.opponent && cell(state.opponent, state.opponent.nickname)));
  }
  async function poll() {
    const next = await rpc("game_state", { p_game: id });
    if (!alive()) return;
    state = next; fetchedAt = Date.now();
    update();
  }
  const leave = (text, question) => button(text, async () => {
    if (question && !confirm(question)) return;
    await rpc("leave_game", { p_game: id });
    location.hash = "cards";
  }, "secondary");

  function update() {
    scoreboard();
    const done = state.status === "playing" && state.me.answered >= state.total;
    const nextStage = done ? "waiting-opponent" : state.status;
    if (nextStage === stage) return;
    if (asking && nextStage !== "finished") return;
    if (asking && !state.forfeited) return;       // 마지막 정답 표시를 잠깐 보여 준 뒤 넘어갑니다.
    stage = nextStage;
    if (stage === "waiting") {
      body.replaceChildren(el("h2", {}, "상대방을 기다리고 있어요"),
        el("p", { class: "hint" }, state.invitee ? `${state.invitee}님에게 초대를 보냈어요. 상대방의 문제풀이 화면에 초대가 나타나요.` : "코드나 초대 주소를 친구에게 보내 주세요. 30분 동안 입장할 수 있어요."),
        el("div", { class: "code" }, state.code),
        el("div", { class: "actions" }, button("초대 주소 복사", () => copy(inviteUrl(state.code))), leave(state.is_host ? "대결 취소" : "나가기")));
    } else if (stage === "ready") {
      body.replaceChildren(el("h2", {}, state.is_host ? `${state.opponent.nickname}님이 들어왔어요!` : `${state.opponent.nickname}님의 대결방이에요`),
        el("p", { class: "hint" }, `${state.title} · ${state.total}문제 · 한 문제당 ${state.seconds}초`),
        el("div", { class: "actions" }, state.is_host
          ? button("대결 시작", async () => { await rpc("start_battle", { p_game: id }); await poll(); })
          : el("p", { class: "state" }, "방장이 시작하면 바로 문제가 나와요."), leave("나가기")));
    } else if (stage === "playing") {
      const tick = () => {
        const left = state.starts_in - (Date.now() - fetchedAt) / 1000;
        if (left <= 0) { clearInterval(countdown); if (alive()) ask(); return; }
        body.replaceChildren(el("p", { class: "big" }, Math.ceil(left)), el("p", { class: "state" }, "곧 시작해요!"));
      };
      asking = true;
      countdown = setInterval(() => alive() ? tick() : clearInterval(countdown), 100);
      tick();
    } else if (stage === "waiting-opponent") {
      body.replaceChildren(el("p", { class: "big" }, "모두 풀었어요!"), el("p", { class: "state" }, "상대방이 끝낼 때까지 기다리고 있어요. 점수는 위에서 바로 바뀌어요."));
    } else if (stage === "finished") finish();
    else body.replaceChildren(empty(stage === "declined" ? "상대방이 초대를 거절했어요." : "취소된 게임이에요."), el("a", { class: "btn secondary", href: "#cards" }, "처음으로"));
  }

  async function ask() {
    asking = true;
    let question;
    try { question = await rpc("next_question", { p_game: id }); }
    catch (error) {
      if (!alive()) return;
      body.replaceChildren(el("p", { class: "state" }, error.message), button("다시 시도", ask));
      return;
    }
    if (!alive()) return;
    if (question.done) { asking = false; await GS.run(null, poll); return; }
    const bar = el("i"), result = el("p", { class: "state", role: "status" });
    const end = Date.now() + question.seconds_left * 1000;
    let answered = false;
    const timer = setInterval(() => {
      if (!alive()) return clearInterval(timer);
      const left = end - Date.now();
      bar.style.width = Math.max(0, left / state.seconds / 10) + "%";
      if (left <= 0) answer(null);
    }, 100);
    const choices = question.choices.map((text, i) => el("button", { type: "button", onclick: () => answer(i) }, text));
    async function answer(choice) {
      if (answered) return;
      answered = true;
      clearInterval(timer);
      choices.forEach(node => { node.disabled = true; });
      try {
        const graded = await rpc("submit_answer", { p_game: id, p_idx: question.idx, p_choice: choice });
        if (!alive()) return;
        choices[graded.answer].classList.add("right");
        if (choice !== null && !graded.correct) choices[choice].classList.add("wrong");
        result.textContent = graded.correct ? `정답! +${graded.score}점 (${(graded.ms / 1000).toFixed(1)}초)`
          : choice === null ? "시간이 지났어요." : "아쉬워요. 초록색이 정답이에요.";
      } catch (error) {
        if (!alive()) return;
        if (!["ANSWERED", "FINISHED"].includes(error.hint)) {
          result.replaceChildren(error.message + " ", button("다시 보내기", async () => { answered = false; await answer(choice); }, "small"));
          return;
        }
      }
      GS.run(null, poll);
      setTimeout(() => { if (alive() && stage === "playing") ask(); }, 1300);
    }
    body.replaceChildren(el("div", { class: "head" }, el("span", { class: "meta" }, `${question.idx + 1} / ${state.total}`), leave("그만하기", state.kind === "battle" ? "지금 나가면 패배로 처리됩니다. 나갈까요?" : "게임을 그만할까요?")),
      el("div", { class: "track" }, bar), el("p", { class: "word" }, question.word), el("div", { class: "choices" }, choices), result);
  }

  function finish() {
    asking = false;
    GStudyCache.forget("quests", "achievements");
    const wrong = state.review.filter(item => !item.correct);
    const headline = state.kind === "solo" ? `${state.total}문제 중 ${state.me.correct}문제 정답!`
      : { win: "승리했어요!", lose: "아쉽게 졌어요", draw: "무승부예요" }[state.result];
    const list = (title, items) => items.length && [el("h3", {}, title), items.map(item => el("div", { class: "item" },
      el("div", {}, el("strong", {}, item.word), el("p", { class: "meta" }, item.meaning + (!item.correct && item.choice ? ` (내 답: ${item.choice})` : ""))),
      el("span", { class: "tag " + (item.correct ? "known" : "again") }, item.correct ? "정답" : "오답")))];
    body.replaceChildren(...[el("p", { class: "big" }, headline),
      state.forfeited && el("p", { class: "state" }, state.result === "win" ? "상대방이 나가서 대결이 끝났어요." : "대결에서 나갔어요."),
      el("div", { class: "actions" }, wrong.length > 0 && button(`틀린 단어 ${wrong.length}개 다시 풀기`, async () => go(await rpc("start_retry_game", { p_game: id }))),
        el("a", { class: "btn secondary", href: "#cards" }, "새 게임")),
      list("틀린 단어", wrong), list("맞힌 단어", state.review.filter(item => item.correct))].flat(9).filter(Boolean));
  }
  update();
  if (!["finished", "cancelled", "declined"].includes(state.status) && state.kind === "battle")
    every(1500, async () => { if (!["finished", "cancelled", "declined"].includes(stage)) await poll(); });
  return root;
}

start(async () => {
  const party = params.get("party");
  if (party && !location.hash) {
    history.replaceState(null, "", location.pathname);
    try { history.replaceState(null, "", "#party=" + await rpc("join_party", { p_code: party })); }
    catch (error) { notice(error.message, true); }
  }
  const room = params.get("room");
  if (room && !location.hash) {
    history.replaceState(null, "", location.pathname);
    try { history.replaceState(null, "", "#game=" + await rpc("join_battle", { p_code: room })); }
    catch (error) { notice(error.message, true); }
  }
  if (params.get("deck") && !location.hash) history.replaceState(null, "", "#cards");
  routes($("app"), { "": hubView, cards: cardsView, game: gameView, party: PartyGame.view, "party-new": PartyGame.newView, subject: QuizGame.subjectView, play: QuizGame.playView, review: QuizGame.reviewView });
});
