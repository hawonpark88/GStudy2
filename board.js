const { db, el, rpc, check, notice, button, empty, routes, start, when, $ } = GS;
const panel = (...children) => el("section", { class: "panel" }, ...children);
const BLOCKED = "부적절한 표현이 포함되어 있어 등록할 수 없습니다. 표현을 수정해 주세요.";
let rules, page = 0, search = "";

async function assertClean(...texts) {
  rules ||= GStudyProfanity.prepare(await rpc("profanity_rules"));
  if (texts.some(text => GStudyProfanity.check(text, rules))) throw new Error(BLOCKED);
}
/* 오류를 입력칸 바로 아래에 계속 보여 줍니다. */
const guarded = (box, task) => async () => {
  box.textContent = "";
  try { await task(); } catch (error) { box.textContent = error.message; }
};
const stamp = item => when(item.created_at) + (item.updated_at ? " (수정됨)" : "");
const errorBox = () => el("p", { class: "error-text", role: "alert" });

async function listView() {
  const data = await rpc("board_list", { p_page: page, p_search: search });
  const last = Math.max(0, Math.ceil(data.total / data.per_page) - 1);
  if (page > last) { page = last; return listView(); }
  const input = el("input", { type: "search", value: search, maxLength: 50, placeholder: "제목이나 내용 검색", "aria-label": "게시글 검색" });
  const move = step => button(step < 0 ? "‹ 이전" : "다음 ›", async () => { page += step; refresh(); }, "small secondary");
  const previous = move(-1), next = move(1);
  previous.disabled = page === 0;
  next.disabled = page >= last;
  return panel(el("div", { class: "head" }, el("h2", {}, "게시글"), el("a", { class: "btn", href: "#write" }, "글쓰기")),
    el("form", { class: "search", onsubmit: event => { event.preventDefault(); search = input.value.trim(); page = 0; refresh(); } }, input, el("button", { class: "btn secondary" }, "검색")),
    data.posts.length ? data.posts.map(post => el("a", { class: "post-link", href: "#post=" + post.id },
      el("strong", {}, post.title), el("em", {}, `댓글 ${post.comments}`), el("p", { class: "meta" }, `${post.author} · ${stamp(post)}`)))
      : empty(search ? "검색 결과가 없어요." : "아직 게시글이 없어요. 첫 글을 남겨 보세요."),
    last > 0 && el("div", { class: "pager" }, previous, el("span", { class: "meta" }, `${page + 1} / ${last + 1}`), next));
}

async function writeView(id) {
  const post = id ? await rpc("board_get", { p_id: Number(id) }) : { title: "", content: "", mine: true };
  if (!post.mine) throw new Error("내가 쓴 글만 수정할 수 있습니다.");
  const title = el("input", { id: "title", maxLength: 100, value: post.title });
  const content = el("textarea", { id: "content", maxLength: 5000, value: post.content });
  const errors = errorBox();
  return panel(el("h2", {}, id ? "글 수정" : "글쓰기"), el("label", { htmlFor: "title" }, "제목"), title,
    el("label", { htmlFor: "content" }, "내용"), content, errors,
    el("div", { class: "actions" }, button(id ? "수정하기" : "등록하기", guarded(errors, async () => {
      const values = { title: title.value.trim(), content: content.value.trim() };
      if (!values.title) { title.focus(); throw new Error("제목을 입력해 주세요."); }
      if (!values.content) { content.focus(); throw new Error("내용을 입력해 주세요."); }
      await assertClean(values.title, values.content);
      const saved = check(await (id ? db.from("board_posts").update(values).eq("id", id) : db.from("board_posts").insert(values)).select("id").maybeSingle());
      if (!saved) throw new Error("수정할 권한이 없거나 삭제된 글입니다.");
      notice(id ? "수정했습니다." : "등록했습니다.");
      location.hash = "post=" + saved.id;
    })), el("a", { class: "btn secondary", href: id ? "#post=" + id : "#" }, "취소")));
}

async function postView(id, alive) {
  const root = el("div", {});
  async function draw() {
    const post = await rpc("board_get", { p_id: Number(id) });
    if (!alive()) return;
    const text = el("textarea", { id: "comment", maxLength: 1000, placeholder: "댓글을 입력하세요." }), errors = errorBox();
    root.replaceChildren(panel(el("h2", {}, post.title), el("p", { class: "meta" }, `${post.author} · ${stamp(post)}`),
        el("div", { class: "content" }, post.content),
        el("div", { class: "actions" }, el("a", { class: "btn secondary", href: "#" }, "목록으로"),
          post.mine && el("a", { class: "btn secondary", href: "#edit=" + id }, "수정"),
          post.mine && button("삭제", async () => {
            if (!confirm("게시글과 댓글을 모두 삭제할까요? 되돌릴 수 없습니다.")) return;
            check(await db.from("board_posts").delete().eq("id", id));
            notice("삭제했습니다.");
            location.hash = "";
          }, "danger"))),
      panel(el("h2", {}, `댓글 ${post.comments.length}`),
        post.comments.length ? post.comments.map(comment => commentView(comment, draw)) : empty("아직 댓글이 없어요."),
        el("div", { class: "comment-form" }, el("label", { htmlFor: "comment" }, "댓글 쓰기"), text, errors,
          el("div", { class: "actions" }, button("댓글 등록", guarded(errors, async () => {
            if (!text.value.trim()) { text.focus(); throw new Error("댓글을 입력해 주세요."); }
            await assertClean(text.value);
            check(await db.from("board_comments").insert({ post_id: Number(id), content: text.value.trim() }));
            notice("댓글을 등록했습니다.");
            await draw();
          }))))));
  }
  await draw();
  return root;
}

function commentView(comment, redraw) {
  const root = el("div", { class: "comment" });
  function read() {
    root.replaceChildren(el("p", { class: "meta" }, `${comment.author} · ${stamp(comment)}`), el("p", {}, comment.content),
      comment.mine ? el("div", { class: "actions" }, button("수정", async () => edit(), "small secondary"),
        button("삭제", async () => {
          if (!confirm("댓글을 삭제할까요?")) return;
          check(await db.from("board_comments").delete().eq("id", comment.id));
          notice("댓글을 삭제했습니다.");
          await redraw();
        }, "small danger")) : "");
  }
  function edit() {
    const text = el("textarea", { maxLength: 1000, value: comment.content, "aria-label": "댓글 수정" }), errors = errorBox();
    root.replaceChildren(text, errors, el("div", { class: "actions" }, button("저장", guarded(errors, async () => {
      if (!text.value.trim()) throw new Error("댓글을 입력해 주세요.");
      await assertClean(text.value);
      const saved = check(await db.from("board_comments").update({ content: text.value.trim() }).eq("id", comment.id).select("id").maybeSingle());
      if (!saved) throw new Error("수정할 권한이 없거나 삭제된 댓글입니다.");
      notice("댓글을 수정했습니다.");
      await redraw();
    }), "small"), button("취소", async () => read(), "small secondary")));
    text.focus();
  }
  read();
  return root;
}

let refresh;
start(() => { refresh = routes($("app"), { "": listView, write: () => writeView(""), edit: writeView, post: postView }); });
