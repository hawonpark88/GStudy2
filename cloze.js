const { db, el, check, notice, button, empty, guide, routes, start, scanBox, $ } = GS;
const panel = (...children) => el("section", { class: "panel" }, ...children);

/* 띄어쓰기로 나누고, 단어 앞뒤 문장부호는 빈칸 밖에 남깁니다. "English." → "____." */
function tokenize(content) {
  let index = 0;
  return content.split(/(\s+)/).filter(Boolean).map(text => {
    if (/^\s+$/.test(text)) return { space: text };
    const [, before, core, after] = text.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/su);
    return { index: index++, text, before, core, after };
  });
}
const words = content => content.split(/\s+/).filter(Boolean);
const normal = text => text.normalize("NFKC").toLowerCase().replace(/[‘’`´]/g, "'").replace(/\s+/g, " ").trim()
  .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");

/* 지문을 고치면 바뀌지 않은 앞부분과 뒷부분의 빈칸은 유지합니다. */
function remap(blanks, before, after) {
  const a = words(before), b = words(after);
  let head = 0, tail = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  return new Set([...blanks].flatMap(i => i < head ? [i] : i >= a.length - tail ? [i + b.length - a.length] : []));
}

async function listView() {
  const rows = check(await db.from("cloze_passages").select("id, title, blanks").order("updated_at", { ascending: false }));
  return [guide(!rows.length, ["지문 넣기", "교과서 본문을 붙여넣어요."], ["단어 누르기", "누른 단어가 빈칸이 돼요."], ["문제 풀기", "빈칸을 채우고 채점해요."]),
    panel(el("div", { class: "head" }, el("h2", {}, "내 지문"), el("a", { class: "btn", href: "#new" }, rows.length ? "새 지문 만들기" : "첫 지문 만들기")),
    rows.length ? rows.map(row => el("div", { class: "item" },
      el("div", {}, el("strong", {}, row.title), el("p", { class: "meta" }, `빈칸 ${row.blanks.length}개`)),
      el("div", { class: "actions" },
        row.blanks.length > 0 && el("a", { class: "btn small", href: "#solve=" + row.id }, "문제 풀기"),
        el("a", { class: "btn small secondary", href: "#edit=" + row.id }, "수정")))) : empty("아직 지문이 없어요."))];
}

async function load(id) {
  const row = check(await db.from("cloze_passages").select("id, title, content, blanks").eq("id", id).maybeSingle());
  if (!row) throw new Error("지문을 찾을 수 없습니다.");
  return row;
}

async function editView(id) {
  const row = id ? await load(id) : { title: "", content: "", blanks: [] };
  let content = row.content, blanks = new Set(row.blanks);
  const root = panel();
  const title = el("input", { id: "title", maxLength: 60, value: row.title, placeholder: "예: 영어 5과 본문" });
  const text = el("textarea", { id: "text", maxLength: 5000, value: content, placeholder: "예: I want to study English" });

  function textStep() {
    root.replaceChildren(el("h2", {}, "1. 지문 입력"), el("label", { htmlFor: "title" }, "제목"), title,
      scanBox("passage", data => {
        /* 이미 쓴 글이 있으면 지우지 않고 아래에 이어 붙입니다. */
        const whole = [text.value.trim(), data.text].filter(Boolean).join("\n\n");
        text.value = whole.slice(0, 5000);
        return "지문을 가져왔어요." + (whole.length > 5000 ? " 5,000자가 넘는 뒷부분은 뺐어요." : "");
      }),
      el("label", { htmlFor: "text" }, "지문 (5,000자까지)"), text,
      el("div", { class: "actions" }, button("다음: 빈칸 고르기", async () => {
        if (!title.value.trim()) { title.focus(); throw new Error("제목을 입력해 주세요."); }
        if (!text.value.trim()) { text.focus(); throw new Error("지문을 입력해 주세요."); }
        blanks = remap(blanks, content, text.value);
        content = text.value;
        blankStep();
      }), el("a", { class: "btn secondary", href: "#" }, "취소"),
        id && button("지문 삭제", async () => {
          if (!confirm(`'${row.title}' 지문을 삭제할까요? 되돌릴 수 없습니다.`)) return;
          check(await db.from("cloze_passages").delete().eq("id", id));
          notice("삭제했습니다.");
          location.hash = "";
        }, "danger")));
  }
  function blankStep() {
    const counter = el("span", { class: "meta" });
    const count = () => { counter.textContent = `빈칸 ${blanks.size}개`; };
    const passage = el("div", { class: "passage" }, tokenize(content).map(token => {
      if (token.space) return token.space;
      if (!token.core) return token.text;
      const node = el("button", { type: "button", class: "token" });
      const draw = () => {
        const on = blanks.has(token.index);
        node.textContent = on ? `${token.before}____${token.after}` : token.text;
        node.setAttribute("aria-pressed", String(on));
        node.setAttribute("aria-label", token.core + (on ? " (빈칸)" : ""));
      };
      node.addEventListener("click", () => {
        if (blanks.has(token.index)) blanks.delete(token.index);
        else if (blanks.size >= 200) return notice("빈칸은 200개까지 만들 수 있어요.", true);
        else blanks.add(token.index);
        draw(); count();
      });
      draw();
      return node;
    }));
    count();
    const save = solve => async () => {
      if (solve && !blanks.size) throw new Error("빈칸으로 만들 단어를 하나 이상 골라 주세요.");
      const values = { title: title.value.trim(), content, blanks: [...blanks].sort((a, b) => a - b) };
      const saved = check(await (id ? db.from("cloze_passages").update(values).eq("id", id) : db.from("cloze_passages").insert(values)).select("id").single());
      GStudyCache.forget("quests");
      id = saved.id;
      notice("저장했습니다.");
      location.hash = solve ? "solve=" + saved.id : "";
    };
    root.replaceChildren(el("div", { class: "head" }, el("h2", {}, "2. 빈칸 고르기"), counter),
      el("p", { class: "hint" }, "빈칸으로 만들 단어를 누르세요. 다시 누르면 원래대로 돌아와요."), passage,
      el("div", { class: "actions" }, button("저장하고 문제 풀기", save(true)), button("저장만 하기", save(false), "secondary"),
        button("지문 고치기", async () => textStep(), "secondary")));
  }
  textStep();
  return root;
}

async function solveView(id) {
  const row = await load(id);
  const blanks = new Set(row.blanks), inputs = [];
  const passage = el("div", { class: "passage" }, tokenize(row.content).map(token => {
    if (token.space) return token.space;
    if (!blanks.has(token.index) || !token.core) return token.text;
    const input = el("input", { type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: false, maxLength: 100, "aria-label": `빈칸 ${inputs.length + 1}` });
    input.setAttribute("autocorrect", "off");
    input.style.width = Math.max(7, token.core.length + 5) + "ch";
    input.answer = token.core;
    input.note = el("span", { class: "answer" });
    input.addEventListener("input", () => input.classList.remove("wrong"));
    input.addEventListener("keydown", event => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      const next = inputs.slice(inputs.indexOf(input) + 1).find(node => !node.disabled);
      if (next) next.focus(); else grade.click();
    });
    inputs.push(input);
    return [token.before, input, input.note, token.after];
  }));
  if (!inputs.length) throw new Error("이 지문에는 빈칸이 없습니다. 수정에서 빈칸을 골라 주세요.");
  const result = el("div", { role: "status" }), after = el("div", { class: "actions" });
  const grade = button("채점하기", async () => {
    const left = inputs.filter(input => !input.disabled && !input.value.trim()).length;
    if (left && !confirm(`비어 있는 칸이 ${left}개 있어요. 채점할까요?`)) return;
    for (const input of inputs) {
      const right = normal(input.value) === normal(input.answer);
      input.className = right ? "right" : "wrong";
      input.disabled = true;
    }
    show();
  });
  function reset(which) {
    which.forEach(input => { input.disabled = false; input.value = ""; input.className = ""; input.note.textContent = ""; });
    result.replaceChildren(); after.replaceChildren(); grade.hidden = false;
    which[0].focus();
  }
  function show() {
    const wrong = inputs.filter(input => input.className === "wrong"), right = inputs.length - wrong.length;
    result.replaceChildren(el("p", { class: "big" }, `${Math.round(right / inputs.length * 100)}점`),
      el("p", { class: "state" }, `빈칸 ${inputs.length}개 중 ${right}개 정답` + (wrong.length ? "" : " · 모두 맞혔어요!")));
    grade.hidden = true;
    after.replaceChildren(...[
      wrong.length && button("틀린 빈칸 다시 풀기", async () => reset(wrong)),
      wrong.length && button("정답 보기", async () => wrong.forEach(input => { input.note.textContent = ` (${input.answer})`; }), "secondary"),
      button("처음부터 다시", async () => reset(inputs), "secondary")].filter(Boolean));
  }
  return panel(el("div", { class: "head" }, el("h2", {}, row.title), el("a", { class: "btn small secondary", href: "#edit=" + id }, "지문 수정")),
    el("p", { class: "hint" }, "빈칸에 알맞은 단어를 입력하세요. 대소문자는 구분하지 않아요."), passage, result,
    el("div", { class: "actions" }, grade), after, el("div", { class: "actions" }, el("a", { class: "btn secondary", href: "#" }, "목록으로")));
}

let refresh;
start(() => { refresh = routes($("app"), { "": listView, new: () => editView(""), edit: editView, solve: solveView }); });
