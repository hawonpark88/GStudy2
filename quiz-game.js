/* 영어 · 수학 · 국어 · 과학 게임과 복습 목록. 문제는 quiz/ 폴더에 과목별로 있습니다. */
const QuizGame = (() => {
  const { db, el, notice, button, empty } = GS;
  const panel = (...children) => el("section", { class: "panel" }, ...children);
  const ROUND = 5, REVIEW = 10;  // 한 판 문제 수, 복습 한 번 문제 수
  const shuffle = list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  const subjects = {
    eng: { name: "영어", mark: "Aa", text: "짝 맞추기, 빈칸 채우기, 내신·모의고사 유형", levels: { mid: "중학교", high: "고등학교" },
      games: { match: ["짝 맞추기", "영어 단어와 뜻을 연결해요."], blank: ["빈칸 채우기", "문장에 알맞은 말을 4개 중에서 골라요."], exam: [{ mid: "내신 유형 문제", high: "모의고사 유형 문제" }, { mid: "어법, 대화, 짧은 글을 풀어요.", high: "요지, 제목, 빈칸, 순서, 문장 넣기, 어법을 풀어요." }], odd: ["뜻이 다른 단어 찾기", "네 단어 중 뜻이 다른 하나를 골라요."] } },
    math: { name: "수학", mark: "√x", text: "학년과 단원을 골라 풀기, 틀린 풀이 찾기", levels: { m1: "중1", m2: "중2", m3: "중3", h1: "고1", h2: "고2", h3: "고3" }, },
    kor: { name: "국어", mark: "가", text: "어휘, 문학, 비문학, 문법",
      games: { vocab: ["어휘", "단어의 뜻을 4개 중에서 골라요."], literature: ["문학", "시와 소설을 읽고 풀어요."], nonfiction: ["비문학", "짧은 글을 읽고 풀어요."], grammar: ["문법", "발음, 품사, 맞춤법, 높임을 풀어요."] } },
    sci: { name: "과학", mark: "H₂O", text: "학년과 단원을 골라 풀기", levels: { m1: "중1", m2: "중2", m3: "중3", h1: "고1 통합과학", phy: "물리학", chem: "화학", bio: "생명과학", earth: "지구과학" } }
  };

  /* ---------- 문제 만들기: 모두 { q, choices, answer, explain } 꼴로 맞춥니다 ---------- */
  const choice = (q, right, wrongs, explain, extra) => {
    const choices = shuffle([right, ...wrongs]);
    return { q, choices, answer: choices.indexOf(right), explain, ...(choices.some(x => String(x).length > 18) && { wide: true }), ...extra };
  };
  const row = (r, extra) => choice(r[0], r[1], r.slice(2, 5), r[5], extra);
  const others = (list, item, side) => shuffle(list.filter(x => x !== item && x[side] !== item[side])).slice(0, 3).map(x => x[side]);
  const meaning = (list, item) => choice(`'${item[0]}'의 뜻은?`, item[1], others(list, item, 1), `${item[0]}: ${item[1]}`);

  const pick = list => list[Math.floor(Math.random() * list.length)];
  const some = (list, n) => shuffle(list).slice(0, n);
  /* 옳은 설명과 틀린 설명을 섞어 '옳은 것'과 '옳지 않은 것' 문제를 만듭니다. no는 문장 또는 [문장, 바른 설명]입니다. */
  const text = x => Array.isArray(x) ? x[0] : x;
  function trueFalse(yes, no, [askYes, askNo], extra, flip = Math.random() < .5) {
    if (flip) { const x = pick(no); return choice(askNo, text(x), some(yes, 3), Array.isArray(x) ? x[1] : "나머지 셋은 맞는 설명이에요.", extra); }
    const x = pick(yes), bad = some(no, 3);
    return choice(askYes, x, bad.map(text), Array.isArray(bad[0]) ? "틀린 보기 고치기: " + bad.map(b => b[1]).join(" / ") : "나머지 셋은 틀린 설명이에요.", extra);
  }
  /* 유형이 골고루 나오고 같은 문제가 겹치지 않게 ROUND개를 뽑습니다. */
  function rounds(types) {
    const out = [], used = new Set();
    for (let guard = 0; out.length < ROUND && guard < 200; guard++)
      for (const type of shuffle(types)) {
        if (out.length >= ROUND) break;
        const item = type(), key = item.about || (item.passage || "") + item.q + (item.lines ? "" : item.choices[item.answer]);
        if (used.has(key) || (!item.lines && new Set(item.choices).size !== 4)) continue;
        used.add(key);
        out.push(item);
      }
    return out;
  }

  /* 영어 */
  const clash = [["smart", "fast"], ["abundant", "generous"], ["diminish", "collapse"], ["sick", "sad"]];  // 뜻이 겹칠 수 있어 섞지 않는 묶음
  function oddOne(list) {
    const row = pick(list), same = row[0].split(",").map(x => x.trim()), first = r => r[0].split(",")[0];
    const far = list.filter(r => r !== row && r[2] === row[2] && !clash.some(c => c.includes(first(r)) && c.includes(first(row))));
    const other = far.length && Math.random() < .6 ? pick(far) : null;
    const word = other ? pick(other[0].split(",")).trim() : row[1];
    return choice("뜻이 다른 단어 하나를 고르세요.", word, same, `${same.join(", ")}: ${row[3]} / ${word}: ${other ? other[3] : row[4]}`, { key: [...same, word].sort().join(), about: row[0] });
  }
  const grammarPair = list => {
    if (Math.random() < .5) { const [right, wrong, why] = pick(list); return choice("어법상 틀린 문장을 고르세요.", wrong, some(list.filter(x => x[0] !== right), 3).map(x => x[0]), `${right} ${why}`, { topic: "어법", wide: true }); }
    const [item, ...rest] = some(list, 4);
    return choice("어법상 알맞은 문장을 고르세요.", item[0], rest.map(x => x[1]), "틀린 보기 고치기: " + rest.map(x => x[0]).join(" / "), { topic: "어법", wide: true });
  };
  const midExam = ({ pairs, talk, read }) => {
    const page = pick(read), extra = { passage: page.p, topic: "짧은 글 읽기", wide: true };
    const reading = shuffle([...page.q.map(q => choice(q[0], q[1], q.slice(2, 5), "", extra)),
      trueFalse(page.yes, page.no, ["글의 내용과 일치하는 것은?", "글의 내용과 일치하지 않는 것은?"], extra, false), trueFalse(page.yes, page.no, ["글의 내용과 일치하는 것은?", "글의 내용과 일치하지 않는 것은?"], extra, true)]).slice(0, 2);
    const speak = pick(talk);
    return [...rounds([() => grammarPair(pairs)]).slice(0, 2), choice("빈칸에 들어갈 말로 알맞은 것은?", speak[1], speak.slice(2, 5), speak[5], { passage: speak[0].replace(" / ", "\n"), topic: "대화", wide: true }), ...reading];
  };
  const marks = ["①", "②", "③", "④"];
  const highTypes = {
    gist: r => choice("다음 글의 요지로 가장 알맞은 것은?", r.gist[0], r.gist.slice(1), "", { passage: r.s.join(" "), topic: "요지" }),
    title: r => choice("다음 글의 제목으로 가장 알맞은 것은?", r.title[0], r.title.slice(1), "요지: " + r.gist[0], { passage: r.s.join(" "), topic: "제목" }),
    blank: r => choice("빈칸에 들어갈 말로 가장 알맞은 것은?", r.blank[1], r.blank.slice(2), "요지: " + r.gist[0],
      { passage: r.s.map((x, i) => i === r.blank[0] ? x.replace(new RegExp(`\\b${r.blank[1]}\\b(?!.*\\b${r.blank[1]}\\b)`), "________") : x).join(" "), topic: "빈칸" }),
    order(r) {
      const parts = shuffle([0, 1, 2]), [x, y] = pick([[3, 5], [2, 4], [3, 4]]), blocks = [r.s.slice(1, x), r.s.slice(x, y), r.s.slice(y)], name = i => `(${"ABC"[i]})`;
      const all = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(x => x.map(name).join(" → "));
      const right = [0, 1, 2].map(i => name(parts.indexOf(i))).join(" → ");
      return choice("주어진 문장 다음에 이어질 순서로 가장 알맞은 것은?", right, some(all.filter(x => x !== right), 3), "요지: " + r.gist[0],
        { passage: [r.s[0], ...parts.map((b, i) => `${name(i)} ${blocks[b].join(" ")}`)].join("\n\n"), topic: "글의 순서" });
    },
    insert(r) {
      const rest = r.s.filter((_, i) => i !== r.put);
      return { q: "주어진 문장이 들어가기에 가장 알맞은 곳은?", choices: marks, answer: r.put - 1, explain: `앞 문장 '${r.s[r.put - 1]}'에 이어져요.`, topic: "문장 넣기",
        passage: `[주어진 문장] ${r.s[r.put]}\n\n${rest.map((x, i) => i ? `${marks[i - 1]} ${x}` : x).join(" ")}` };
    },
    off(r) {
      const at = 1 + Math.floor(Math.random() * 3), body = r.s.slice(1, 4);
      body.splice(at, 0, r.off);
      return { q: "글의 흐름과 관계없는 문장은?", choices: marks, answer: at, explain: `'${r.off}'는 글의 요지(${r.gist[0]})와 관계가 없어요.`, topic: "무관한 문장",
        passage: [r.s[0], ...body.map((x, i) => `${marks[i]} ${x}`), ...r.s.slice(4)].join(" ") };
    }
  };
  const highExam = ({ pairs, read }) => {
    const kinds = some(Object.keys(highTypes), ROUND - 1), pages = some(read, ROUND - 1);
    return shuffle([grammarPair(pairs), ...kinds.map((kind, i) => ({ ...highTypes[kind](pages[i]), wide: ["gist", "title"].includes(kind) }))]);
  };

  /* 국어: 뜻이 비슷한 단어끼리는 보기에 함께 넣지 않습니다. */
  const near = ["단초 단서", "초래하다 야기하다", "간과하다 경시하다 도외시하다 묵인하다", "고찰하다 숙고하다 성찰하다", "모색하다 강구하다 타개하다", "면밀하다 주도면밀하다", "소멸하다 고갈되다", "만연하다 난무하다 파급",
    "이행하다 구현하다", "설상가상 사면초가", "남용하다 과도하다 무분별하다", "통념 보편적 선입견", "전화위복 새옹지마 고진감래", "동병상련 역지사지 이심전심 공감", "기인하다 결부하다", "감안하다 가늠하다",
    "수렴하다 집약하다 절충하다 응집하다", "변모하다 번복하다", "아전인수 적반하장", "청출어람 귀감", "함양하다 연마하다 심화하다", "촉진하다 독려하다 조장하다 고무적이다", "섭렵하다 연마하다", "옹호하다 견지하다"].map(x => x.split(" "));
  function vocabulary() {
    const all = GSQuiz.korean.vocab, item = pick(all), verb = item[0].endsWith("다"), group = near.filter(x => x.includes(item[0])).flat();
    const pool = all.filter(x => !group.includes(x[0]) && x[0].endsWith("다") === verb);
    const extra = { about: item[0] }, explain = `${item[0]}: ${item[1]}`;
    return Math.random() < .5 ? choice(`뜻이 '${item[1]}'인 말은?`, item[0], others(pool, item, 0), explain, extra) : choice(`'${item[0]}'의 뜻은?`, item[1], others(pool, item, 1), explain, extra);
  }
  const termPair = (list, item, extra) => Math.random() < .5 ? choice(`다음 설명에 알맞은 말은? '${item[1]}'`, item[0], others(list, item, 0), `${item[0]}: ${item[1]}`, { ...extra, about: item[0] })
    : choice(`'${item[0]}'의 설명으로 알맞은 것은?`, item[1], others(list, item, 1), `${item[0]}: ${item[1]}`, { ...extra, about: item[0] });
  /* 글 하나에서 정해진 문제와 맞는 설명 고르기를 n개 냅니다. */
  function fromPage(page, n, asks) {
    const extra = { passage: page.p };
    return shuffle([...page.q.map(q => row(q, extra)), trueFalse(page.yes, page.no, asks, extra, false), trueFalse(page.yes, page.no, asks, extra, true)]).slice(0, n);
  }
  const grammarTypes = {
    fixed: k => row(pick(k.grammar)),
    right(k) { const [a, ...b] = some(k.spelling, 4); return choice("맞춤법에 맞는 것은?", a[0], b.map(x => x[1]), "틀린 보기 고치기: " + b.map(x => `${x[1]} → ${x[0]}`).join(", "), { topic: "맞춤법" }); },
    wrong(k) { const [a, ...b] = some(k.spelling, 4); return choice("맞춤법에 틀린 것은?", a[1], b.map(x => x[0]), `바른 표기: ${a[0]}`, { topic: "맞춤법" }); },
    sound(k) { const x = pick(k.sounds); return choice(`'${x[0]}'의 올바른 발음은?`, x[1], x.slice(2), `'${x[0]}'의 표준 발음은 ${x[1]}이에요.`, { topic: "발음" }); },
    part(k) { const [a, b] = some(Object.keys(k.parts), 2), x = pick(k.parts[b]); return choice("품사가 다른 하나는?", x, some(k.parts[a], 3), `'${x}'의 품사는 ${b}, 나머지는 ${a}예요.`, { topic: "품사" }); },
    partOf(k) { const a = pick(Object.keys(k.parts)), x = pick(k.parts[a]); return choice(`'${x}'의 품사는?`, a, some(Object.keys(k.parts).filter(y => y !== a), 3), `'${x}'의 품사는 ${a}예요.`, { topic: "품사" }); },
    sentence(k) { const [name, line, part, why] = pick(k.sentences); return choice(`'${line}'에서 '${part}'의 문장 성분은?`, name, some(["주어", "목적어", "서술어", "보어", "관형어", "부사어"].filter(y => y !== name), 3), why, { topic: "문장 성분" }); }
  };

  const makers = {
    eng: {
      blank: level => some(GSQuiz.english.blanks[level], ROUND).map(r => choice(r[0], r[1], r.slice(2, 5), r[5])),
      odd: level => rounds([() => oddOne(GSQuiz.english.odd[level])]),
      exam: level => (level === "mid" ? midExam : highExam)(GSQuiz.english.exam[level])
    },
    kor: {
      vocab: () => rounds([vocabulary]),
      literature() {
        const { literature, terms } = GSQuiz.korean, [a, b] = some(literature.filter(x => x.p), 2), general = literature.filter(x => !x.p).flatMap(x => x.q);
        const asks = ["이 작품에 대한 설명으로 알맞은 것은?", "이 작품에 대한 설명으로 알맞지 않은 것은?"];
        return [...fromPage(a, 2, asks), ...fromPage(b, 2, asks), Math.random() < .2 && general.length ? row(pick(general)) : termPair(terms, pick(terms))];
      },
      nonfiction() {
        const [a, b] = some(GSQuiz.korean.nonfiction, 2), asks = ["이 글의 내용과 일치하는 것은?", "이 글의 내용과 일치하지 않는 것은?"];
        return [...fromPage(a, 3, asks), ...fromPage(b, 2, asks)];
      },
      grammar: () => rounds(Object.values(grammarTypes).map(type => () => type(GSQuiz.korean)))
    }
  };
  /* 수학과 과학은 단원별로 냅니다. unit은 단원 번호 또는 "all"입니다. */
  const unitsOf = (subject, level, unit) => {
    const units = GSQuiz[subject === "sci" ? "science" : "math"][level], chosen = unit === "all" ? units : [units[Number(unit)]];
    if (!chosen[0]) throw new Error("단원을 찾을 수 없습니다.");
    return chosen;
  };
  function math(level, unit) {
    if (unit === "wrong") return rounds(unitsOf("math", level, "all").flatMap(u => u.wrong).map(make => () => {
      const item = make();
      return { q: "처음으로 틀린 줄을 고르세요.", passage: item.q, choices: item.steps, answer: item.bad - 1, explain: item.explain, topic: item.topic, lines: true };
    }));
    const build = make => { const item = make(); return choice(item.q, item.answer, item.wrongs, item.explain, { topic: item.topic }); };
    const units = unitsOf("math", level, unit);
    return rounds(units.length > 1 ? units.map(u => () => build(pick(u.choice))) : units[0].choice.map(make => () => build(make)));
  }
  const scienceTypes = {
    fixed: (u, extra) => row(pick(u.items), extra),
    term: (u, extra) => termPair(u.terms, pick(u.terms), extra),
    term2: (u, extra) => termPair(u.terms, pick(u.terms), extra),
    yes: (u, extra) => trueFalse(u.yes, u.no, ["다음 중 옳은 것은?", ""], extra, false),
    no: (u, extra) => trueFalse(u.yes, u.no, ["", "다음 중 옳지 않은 것은?"], extra, true)
  };
  function science(level, unit) {
    const units = unitsOf("sci", level, unit), types = Object.values(scienceTypes);
    return rounds(units.length > 1 ? units.map(u => () => pick(types)(u, { topic: u.name })) : types.map(type => () => type(units[0], { topic: units[0].name })));
  }
  const byUnit = subject => subject === "math" || subject === "sci";
  const gameText = (value, level) => typeof value === "string" ? value : value[level];
  const labelOf = (subject, level, game) => [subjects[subject].name, subjects[subject].levels?.[level],
    game === "wrong" ? "틀린 풀이 찾기" : byUnit(subject) ? (game === "all" ? "전체 단원" : unitsOf(subject, level, game)[0].name) : gameText(subjects[subject].games[game][0], level)].filter(Boolean).join(" · ");

  /* ---------- 복습 목록 ----------
     회원 DB에 저장합니다. 저장에 실패하면(DB 설정 전, 인터넷 끊김) 이 기기에 두었다가 다음에 옮깁니다. */
  const local = {
    name: user => "gstudy-review-" + user,
    read(user) { try { return JSON.parse(localStorage.getItem(this.name(user))) || []; } catch { return []; } },
    write(user, list) { try { localStorage.setItem(this.name(user), JSON.stringify(list.slice(0, 300))); } catch {} }
  };
  const missing = error => ["PGRST205", "42P01"].includes(error?.code);
  const hash = text => { let a = 0xdeadbeef, b = 0x41c6ce57; for (const ch of text) { const c = ch.codePointAt(0); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); };
  let userId;
  const me = async () => userId ||= (await db.auth.getSession()).data.session.user.id;
  const send = rows => db.from("quiz_reviews").upsert(rows, { onConflict: "user_id,qkey", ignoreDuplicates: true });
  const review = {
    async add(subject, label, question) {
      const { key, about, ...rest } = question;
      const item = { subject, label, question: rest, qkey: hash([subject, rest.q, rest.passage || "", key || rest.input || [...rest.choices].sort().join("|")].join("¦")) };
      const { error } = await send([item]);
      if (!error) return;
      console.error(error);
      const user = await me(), list = local.read(user);
      if (!list.some(x => x.qkey === item.qkey)) local.write(user, [{ ...item, id: item.qkey }, ...list]);
    },
    async list() {
      const user = await me(), kept = local.read(user), rows = [];
      if (kept.length && !(await send(kept.map(({ id, ...item }) => item))).error) local.write(user, []);
      for (let from = 0; ; from += 1000) {
        const { data, error } = await db.from("quiz_reviews").select("id, subject, label, question").order("id", { ascending: false }).range(from, from + 999);
        if (missing(error)) return kept;
        if (error) throw error;
        rows.push(...data);
        if (data.length < 1000) return rows;
      }
    },
    async remove(id) {
      if (typeof id === "string") {  // 이 기기에 둔 문제
        const user = await me();
        local.write(user, local.read(user).filter(item => item.id !== id));
        return;
      }
      const { error } = await db.from("quiz_reviews").delete().eq("id", id);
      if (error) throw error;
    }
  };

  /* 내신·모의고사 유형 문제의 출처입니다. 실제 기출이 아니라 유형에 맞춰 새로 쓴 문제라서 그대로 밝힙니다.
     복습 목록의 문제도 저장된 이름(label)으로 알아냅니다. */
  const sourceOf = label => {
    const kind = Object.entries(subjects.eng.games.exam[0]).find(([, name]) => String(label).endsWith(name));
    return kind ? `출처: GStudy 자체 제작 (${subjects.eng.levels[kind[0]]} ${kind[1].replace(" 문제", "")})` : null;
  };

  /* ---------- 문제 풀이 화면 ---------- */
  function play(items, { title, back, again, save, solved }) {
    const root = panel(), missed = [];
    let index = 0, right = 0;
    const keep = async item => {
      if (!save) return;
      try { await save(item); } catch (error) { console.error(error); notice("틀린 문제를 복습 목록에 저장하지 못했습니다.", true); }
    };
    function ask() {
      if (index >= items.length) return finish();
      const item = items[index], result = el("div", { role: "status" }), source = sourceOf(item.row?.label || title);
      let done = false, controls;
      const grade = (ok, chosen) => {
        if (done) return;
        done = true;
        if (ok) { right++; solved?.(item); } else { missed.push(item); keep(item); }
        if (item.input) {
          controls.querySelectorAll("input, button").forEach(node => { node.disabled = true; });
        } else [...controls.children].forEach((node, i) => {
          node.disabled = true;
          if (i === item.answer) node.classList.add("right"); else if (i === chosen) node.classList.add("wrong");
        });
        const next = button(index + 1 < items.length ? "다음 문제" : "결과 보기", async () => { index++; ask(); });
        result.replaceChildren(el("p", { class: "verdict " + (ok ? "ok" : "no") }, ok ? "정답이에요!" : item.input ? `정답: ${item.input}` : "아쉬워요. 초록색이 정답이에요."),
          item.explain && el("p", { class: "hint" }, item.explain), el("div", { class: "actions" }, next));
        next.focus({ preventScroll: true });
      };
      if (item.input) {
        const input = el("input", { type: "text", maxLength: 40, autocomplete: "off", autocapitalize: "off", spellcheck: false, "aria-label": "답" });
        controls = el("form", { class: "send", onsubmit: event => {
          event.preventDefault();
          const value = input.value.trim().toLowerCase();
          if (value) grade(value === item.input.toLowerCase());
        } }, input, el("button", { class: "btn" }, "확인"));
      } else controls = el("div", { class: "choices" + (item.lines || item.wide ? " lines" : "") }, item.choices.map((text, i) =>
        el("button", { type: "button", onclick: () => grade(i === item.answer, i) }, (item.lines || item.wide) && el("b", {}, i + 1), text)));
      root.replaceChildren(...[
        el("div", { class: "head" }, el("span", { class: "meta" }, `${title} · ${index + 1} / ${items.length}`), el("a", { class: "btn small secondary", href: back }, "그만하기")),
        el("div", { class: "track" }, el("i", { style: `width:${index / items.length * 100}%` })),
        source && el("span", { class: "tag source" }, source),
        item.topic && el("span", { class: "tag topic" }, item.topic),
        item.passage && el("div", { class: "quiz-passage" + (item.lines ? " formula" : "") }, item.passage),
        el("p", { class: "quiz-q" }, item.q), item.hint && el("p", { class: "hint" }, item.hint), controls, result].filter(Boolean));
      controls.querySelector("input")?.focus();
    }
    function finish() {
      root.replaceChildren(...[el("p", { class: "big" }, `${items.length}문제 중 ${right}문제 정답`),
        el("p", { class: "state" }, missed.length ? (save ? `틀린 ${missed.length}문제는 복습 목록에 저장했어요.` : `틀린 ${missed.length}문제는 복습 목록에 남아 있어요.`) : "모두 맞혔어요!"),
        el("div", { class: "actions center" }, again && button("한 번 더", async () => again()), missed.length > 0 && save && el("a", { class: "btn secondary", href: "#review" }, "복습하러 가기"),
          el("a", { class: "btn secondary", href: back }, "목록으로")),
        missed.length > 0 && el("h3", {}, "틀린 문제"), missed.length > 0 && missed.map(answerRow)].flat().filter(Boolean));
    }
    ask();
    return root;
  }
  const answerOf = item => item.input || (item.lines ? `${item.answer + 1}번째 줄` : item.choices[item.answer]);
  const answerRow = item => el("div", { class: "item" }, el("div", {}, el("strong", {}, item.lines ? item.passage : item.q),
    el("p", { class: "meta" }, `정답: ${answerOf(item)}`), item.explain && el("p", { class: "meta" }, item.explain)));

  /* ---------- 짝 맞추기 ---------- */
  function match(level, title, back, restart) {
    const all = GSQuiz.english.words[level], pairs = shuffle(all).slice(0, ROUND), root = panel(), missed = new Set();
    let first = null, left = pairs.length, tries = 0;
    const status = el("p", { class: "state", role: "status" }, "단어를 누르고, 알맞은 뜻을 누르세요.");
    const card = (pair, side) => {
      const node = el("button", { type: "button", "aria-pressed": "false" }, pair[side]);
      node.addEventListener("click", () => {
        if (!first || first.side === side) {
          first?.node.setAttribute("aria-pressed", "false");
          first = first?.node === node ? null : { pair, side, node };
          if (first) node.setAttribute("aria-pressed", "true");
          return;
        }
        const other = first;
        first = null;
        other.node.setAttribute("aria-pressed", "false");
        tries++;
        if (other.pair === pair) {
          for (const x of [node, other.node]) { x.disabled = true; x.className = "right"; }
          status.textContent = `${pair[0]} = ${pair[1]}`;
          if (!--left) setTimeout(finish, 500);
          return;
        }
        for (const x of [node, other.node]) { x.className = "wrong"; setTimeout(() => { if (!x.disabled) x.className = ""; }, 600); }
        status.textContent = "짝이 아니에요. 다시 골라 보세요.";
        const word = side === 0 ? pair : other.pair;
        if (!missed.has(word)) {
          missed.add(word);
          review.add("eng", title, meaning(all, word)).catch(error => { console.error(error); notice("틀린 문제를 복습 목록에 저장하지 못했습니다.", true); });
        }
      });
      return node;
    };
    function finish() {
      root.replaceChildren(...[el("p", { class: "big" }, "모두 맞췄어요!"), el("p", { class: "state" }, `${tries}번 만에 ${pairs.length}쌍을 맞췄어요.` + (missed.size ? ` 틀린 단어 ${missed.size}개는 복습 목록에 저장했어요.` : "")),
        el("div", { class: "actions center" }, button("한 번 더", async () => restart()), missed.size > 0 && el("a", { class: "btn secondary", href: "#review" }, "복습하러 가기"), el("a", { class: "btn secondary", href: back }, "목록으로")),
        pairs.map(pair => el("div", { class: "item" }, el("strong", {}, pair[0]), el("span", { class: "meta" }, pair[1])))].flat());
    }
    root.append(el("div", { class: "head" }, el("span", { class: "meta" }, title), el("a", { class: "btn small secondary", href: back }, "그만하기")), status,
      el("div", { class: "match" }, el("div", { class: "choices" }, shuffle(pairs).map(p => card(p, 0))), el("div", { class: "choices" }, shuffle(pairs).map(p => card(p, 1)))));
    return root;
  }

  /* ---------- 화면 ---------- */
  const remembered = (subject, value) => { try { if (value) localStorage.setItem("gstudy-level-" + subject, value); return localStorage.getItem("gstudy-level-" + subject); } catch { return null; } };
  function subjectTiles() {
    return el("div", { class: "subjects" }, Object.entries(subjects).map(([key, s]) =>
      el("a", { href: "#subject=" + key }, el("b", { "aria-hidden": "true" }, s.mark), el("strong", {}, s.name), el("span", {}, s.text))));
  }
  async function subjectView(key) {
    await banksReady();
    const s = subjects[key];
    if (!s) throw new Error("과목을 찾을 수 없습니다.");
    const keys = Object.keys(s.levels || {}), games = el("div", { class: "games" });
    let level = keys.includes(remembered(key)) ? remembered(key) : keys[0];
    const tabs = keys.map(id => el("button", { type: "button", onclick: () => { level = id; remembered(key, id); draw(); } }, s.levels[id]));
    function draw() {
      tabs.forEach((tab, i) => tab.setAttribute("aria-pressed", String(keys[i] === level)));
      const list = byUnit(key) ? [["all", "전체 단원", "여러 단원의 문제를 섞어서 풀어요."], ...unitsOf(key, level, "all").map((u, i) => [i, u.name])]
        : Object.entries(s.games).map(([id, [name, about]]) => [id, gameText(name, level), gameText(about, level)]);
      if (key === "math") list.push(["wrong", "틀린 풀이 찾기", "풀이에서 처음으로 틀린 줄을 찾아요."]);
      games.replaceChildren(...list.map(([id, name, about]) => el("a", { href: `#play=${key}.${level || "all"}.${id}` }, el("strong", {}, byUnit(key) && typeof id === "number" && el("b", { class: "unit-no" }, String(id + 1)), name), about && el("span", {}, about))));
    }
    draw();
    return [el("a", { class: "back", href: "#" }, "‹ 문제풀이 첫 화면"),
      panel(el("h2", {}, s.name), keys.length > 0 && [el("p", { class: "hint" }, byUnit(key) ? "학년을 고르세요." : "난이도를 고르세요."), el("div", { class: "levels" }, tabs)],
        el("h3", {}, byUnit(key) ? "단원" : "문제 종류"), el("p", { class: "hint" }, `한 판에 ${ROUND}문제가 무작위로 나와요.`), games)];
  }
  /* 문제 파일은 커서 화면을 먼저 띄운 뒤에 받습니다. 과목을 열 때 아직 받는 중이면 기다립니다. */
  const banksReady = () => document.readyState !== "loading" ? null
    : new Promise(resolve => document.addEventListener("DOMContentLoaded", resolve, { once: true }));

  async function playView(code) {
    await banksReady();
    const [subject, level, game] = code.split(".");
    if (!subjects[subject] || (subjects[subject].levels && !subjects[subject].levels[level]) || (!byUnit(subject) && !subjects[subject].games[game])) throw new Error("게임을 찾을 수 없습니다.");
    const holder = el("div", {}), title = labelOf(subject, level, game), back = "#subject=" + subject;
    const begin = () => {
      holder.replaceChildren(subject === "eng" && game === "match" ? match(level, title, back, begin)
        : play(subject === "sci" ? science(level, game) : subject === "math" ? math(level, game) : makers[subject][game](level), { title, back, again: begin, save: item => review.add(subject, title, item) }));
      window.scrollTo(0, 0);
    };
    begin();
    return holder;
  }
  async function reviewView(filter) {
    const rows = await review.list(), root = el("div", {});
    let subject = subjects[filter] ? filter : "all";
    function draw() {
      const shown = rows.filter(r => subject === "all" || r.subject === subject);
      const tabs = [["all", "전체"], ...Object.entries(subjects).map(([key, s]) => [key, s.name])].map(([key, name]) => el("button", {
        type: "button", "aria-pressed": String(key === subject), onclick: () => { subject = key; draw(); } }, `${name} ${key === "all" ? rows.length : rows.filter(r => r.subject === key).length}`));
      const begin = () => {
        const picked = shuffle(shown).slice(0, REVIEW);
        const items = picked.map(r => ({ ...r.question, row: r }));
        root.replaceChildren(play(items, { title: "복습", back: "#", solved: item => {
          review.remove(item.row.id).then(() => rows.splice(rows.indexOf(item.row), 1), error => { console.error(error); notice("복습 목록에서 빼지 못했습니다.", true); });
        }, again: () => draw() }));
      };
      root.replaceChildren(el("a", { class: "back", href: "#" }, "‹ 문제풀이 첫 화면"), panel(el("div", { class: "head" }, el("h2", {}, "복습 목록"), shown.length > 0 && button("복습 시작", async () => begin())),
        el("p", { class: "hint" }, "틀린 문제가 자동으로 모여요. 다시 풀어서 맞히면 목록에서 빠져요."), el("div", { class: "levels" }, tabs),
        shown.length ? shown.slice(0, 50).map(r => el("div", { class: "item" }, el("div", {}, el("strong", {}, r.question.lines ? r.question.passage : r.question.q), el("p", { class: "meta" }, r.label)),
          button("빼기", async () => { await review.remove(r.id); rows.splice(rows.indexOf(r), 1); draw(); }, "small secondary"))) : empty("복습할 문제가 없어요."),
        shown.length > 50 && el("p", { class: "hint" }, `최근 50문제만 보여요. 전체 ${shown.length}문제에서 골고루 나와요.`)));
    }
    draw();
    return root;
  }
  return { subjectTiles, subjectView, playView, reviewView, review, banksReady };
})();
