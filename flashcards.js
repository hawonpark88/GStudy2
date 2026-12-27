const { db, el, rpc, check, notice, button, empty, guide, routes, start, scanBox } = GS;
const panel = (...children) => el("section", { class: "panel" }, ...children);
const statusName = { new: "아직 안 봄", known: "외웠음", again: "다시 공부하기" };

async function listView() {
  const decks = check(await db.from("flashcard_decks")
    .select("id, title, flashcards(status)").order("updated_at", { ascending: false }));
  const list = decks.map(deck => {
    const known = deck.flashcards.filter(card => card.status === "known").length;
    return el("div", { class: "item" },
      el("div", {}, el("strong", {}, deck.title),
        el("p", { class: "meta" }, `카드 ${deck.flashcards.length}장 · 외운 카드 ${known}장`)),
      el("div", { class: "actions" },
        el("a", { class: "btn small", href: "#study=" + deck.id }, "공부하기"),
        el("a", { class: "btn small secondary", href: "word-game.html?deck=" + deck.id }, "게임"),
        el("a", { class: "btn small secondary", href: "#edit=" + deck.id }, "수정")));
  });
  return [guide(!list.length, ["카드 만들기", "단어와 뜻을 적어 저장해요."], ["뒤집으며 외우기", "카드를 누르면 뜻이 나와요."], ["문제풀이로 확인", "외운 단어를 퀴즈로 풀어요."]),
    panel(el("div", { class: "head" }, el("h2", {}, "내 카드 묶음"), el("a", { class: "btn", href: "#new" }, list.length ? "새 묶음 만들기" : "첫 카드 만들기")),
      list.length ? list : empty("아직 카드가 없어요."))];
}

async function loadDeck(id) {
  const [found, cards] = await Promise.all([
    db.from("flashcard_decks").select("id, title").eq("id", id).maybeSingle(),
    db.from("flashcards").select("id, word, meaning, status").eq("deck_id", id).order("position")]);
  const deck = check(found);
  if (!deck) throw new Error("카드 묶음을 찾을 수 없습니다.");
  deck.cards = check(cards);
  return deck;
}

async function editView(id) {
  const deck = id ? await loadDeck(id) : { title: "", cards: [] };
  const title = el("input", { id: "deckTitle", maxLength: 60, value: deck.title, placeholder: "예: 영어 3과 단어" });
  const rows = el("div", {});
  const renumber = () => [...rows.children].forEach((row, i) => { row.firstChild.textContent = i + 1; });
  function addRow(card = {}, focus = false) {
    const word = el("input", { maxLength: 100, value: card.word || "", placeholder: "단어", "aria-label": "단어" });
    const meaning = el("input", { maxLength: 200, value: card.meaning || "", placeholder: "뜻", "aria-label": "뜻" });
    const remove = el("button", { type: "button", "aria-label": "이 카드 삭제", onclick: () => { row.remove(); renumber(); } }, "×");
    const row = el("div", { class: "card-row" }, el("span"), word, meaning, remove);
    row.read = () => ({ id: card.id, word: word.value.trim(), meaning: meaning.value.trim() });
    meaning.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      if (row.nextSibling) row.nextSibling.querySelector("input").focus();
      else addRow({}, true);
    });
    rows.append(row);
    renumber();
    if (focus) word.focus();
  }
  deck.cards.forEach(card => addRow(card));
  if (!deck.cards.length) for (let i = 0; i < 4; i++) addRow();

  const scan = scanBox("words", data => {
    [...rows.children].forEach(row => { const c = row.read(); if (!c.word && !c.meaning) row.remove(); });
    const room = Math.max(0, 300 - rows.children.length), cards = data.cards.slice(0, room);
    cards.forEach(card => addRow({ word: card.word, meaning: card.meaning }));
    return `단어 ${cards.length}개를 가져왔어요.` + (cards.length < data.cards.length ? ` 한 묶음은 300장까지라 ${data.cards.length - cards.length}개는 뺐어요.` : "");
  });
  const save = button("저장", async () => {
    const cards = [...rows.children].map(row => row.read()).filter(card => card.word || card.meaning);
    if (!title.value.trim()) { title.focus(); throw new Error("묶음 이름을 입력해 주세요."); }
    if (!cards.length) throw new Error("카드를 한 장 이상 입력해 주세요.");
    const half = cards.findIndex(card => !card.word || !card.meaning);
    if (half >= 0) throw new Error(`단어와 뜻을 모두 입력해 주세요. (${cards[half].word || cards[half].meaning})`);
    await rpc("save_deck", { p_id: id || null, p_title: title.value, p_cards: cards });
    GStudyCache.forget("quests");
    notice("저장했습니다.");
    location.hash = "";
  });
  return panel(el("h2", {}, id ? "묶음 수정" : "새 묶음 만들기"),
    el("label", { htmlFor: "deckTitle" }, "묶음 이름"), title, scan,
    el("h3", {}, "카드"), rows,
    button("+ 카드 추가", async () => addRow({}, true), "secondary"),
    el("div", { class: "actions" }, save, el("a", { class: "btn secondary", href: "#" }, "취소"),
      id && button("묶음 삭제", async () => {
        if (!confirm(`'${deck.title}' 묶음과 카드를 모두 삭제할까요? 되돌릴 수 없습니다.`)) return;
        check(await db.from("flashcard_decks").delete().eq("id", id));
        notice("삭제했습니다.");
        location.hash = "";
      }, "danger")));
}

async function studyView(id) {
  const deck = await loadDeck(id);
  let onlyAgain = false, cards = deck.cards, index = 0;
  const box = panel();
  const face = (name, label, text) => el("span", { class: "face " + name }, el("small", {}, label), el("span", {}, text));

  function render() {
    const known = deck.cards.filter(card => card.status === "known").length;
    const again = deck.cards.filter(card => card.status === "again").length;
    const head = [
      el("div", { class: "head" }, el("h2", {}, deck.title), el("span", { class: "meta" }, `외웠음 ${known} · 다시 ${again} · 전체 ${deck.cards.length}`)),
      el("div", { class: "actions" },
        button("전체 카드", async () => { onlyAgain = false; cards = deck.cards; index = 0; render(); }, "small " + (onlyAgain ? "secondary" : "")),
        button("다시 공부할 카드만", async () => {
          const rest = deck.cards.filter(card => card.status === "again");
          if (!rest.length) throw new Error("'다시 공부하기'로 표시한 카드가 없어요.");
          onlyAgain = true; cards = rest; index = 0; render();
        }, "small " + (onlyAgain ? "" : "secondary")))];
    if (index >= cards.length) {
      box.replaceChildren(...head, el("p", { class: "big" }, "카드를 모두 봤어요!"),
        el("div", { class: "actions" }, button("처음부터 다시", async () => { index = 0; render(); }),
          el("a", { class: "btn secondary", href: "word-game.html?deck=" + deck.id }, "문제풀이로 확인"),
          el("a", { class: "btn secondary", href: "#" }, "목록으로")));
      return;
    }
    const card = cards[index];
    const flip = el("button", { type: "button", class: "flip", "aria-label": "카드 뒤집기" });
    const front = face("front", "단어", card.word), rear = face("rear", "뜻", card.meaning);
    rear.setAttribute("aria-hidden", "true");
    flip.append(el("span", { class: "flip-inner" }, front, rear));
    flip.addEventListener("click", () => {
      const back = flip.classList.toggle("back");
      front.setAttribute("aria-hidden", String(back));
      rear.setAttribute("aria-hidden", String(!back));
    });
    const mark = status => async () => {
      check(await db.from("flashcards").update({ status }).eq("id", card.id));
      card.status = status;
      index++;
      render();
    };
    const previous = button("‹ 이전", async () => { index--; render(); }, "secondary");
    const next = button("다음 ›", async () => { index++; render(); }, "secondary");
    previous.disabled = index === 0;
    box.replaceChildren(...head, flip,
      el("div", { class: "head" }, previous,
        el("span", { class: "meta" }, `${index + 1} / ${cards.length} `, el("span", { class: "tag " + card.status }, statusName[card.status])), next),
      el("div", { class: "actions" }, button("다시 공부하기", mark("again"), "danger"), button("외웠음", mark("known"), "good"),
        el("a", { class: "btn secondary", href: "#" }, "목록으로")));
  }
  if (!cards.length) throw new Error("이 묶음에는 카드가 없습니다.");
  render();
  return box;
}

let refresh;
start(() => { refresh = routes(GS.$("app"), { "": listView, new: () => editView(""), edit: editView, study: studyView }); });
