const { db, el, rpc, check, notice, button, empty, routes, start, when, $ } = GS;
const panel = (...children) => el("section", { class: "panel" }, ...children);
const BLOCKED = "부적절한 표현이 포함되어 있어 등록할 수 없습니다. 표현을 수정해 주세요.";
const REASONS = { spam: "광고·도배", abuse: "욕설·비방·괴롭힘", sexual: "음란하거나 불쾌한 내용", privacy: "개인정보 노출", other: "기타 (직접 작성)" };
const pages = { free: 0, notice: 0 };
let rules, search = "";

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

const boardUrl = board => board === "notice" ? "#notice" : "#";
/* 자유 게시판과 공지사항을 오가는 탭 */
const boardTabs = (now, admin) => el("div", { class: "board-tabs", role: "navigation", "aria-label": "게시판 종류" },
  [["free", "자유 게시판", "#"], ["notice", "공지사항", "#notice"], admin && ["reports", "신고 관리", "#reports"]].filter(Boolean).map(([key, text, href]) =>
    el("a", { href, class: key, "aria-current": key === now ? "page" : null }, text, key === "reports" && admin.open > 0 && el("span", { class: "count" }, admin.open))));
const author = item => el("a", { class: "author", href: "mypage.html?id=" + item.author_id }, item.author);

/* 좋아요. 누르면 바로 바뀌고, 다시 누르면 취소됩니다. */
function likeButton(kind, item) {
  const text = el("span", {}), node = el("button", { type: "button", class: "like" });
  node.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.500S3.500 15.500 3.500 9.300A4.800 4.800 0 0112 6.300a4.800 4.800 0 018.500 3c0 6.200-8.500 11.200-8.500 11.200z"/></svg>';
  node.append(text);
  const draw = () => { text.textContent = "좋아요 " + item.likes; node.setAttribute("aria-pressed", String(item.liked)); };
  node.addEventListener("click", () => GS.run(node, async () => {
    const before = { liked: item.liked, likes: item.likes };
    Object.assign(item, { liked: !before.liked, likes: before.likes + (before.liked ? -1 : 1) });
    draw();
    try { Object.assign(item, await rpc("set_board_like", { p_kind: kind, p_id: item.id, p_on: item.liked })); }
    catch (error) { Object.assign(item, before); throw error; }
    finally { draw(); }
  }));
  draw();
  return node;
}
/* 신고. 사유를 고르고, 기타이면 직접 적습니다. 같은 글은 한 번만 신고할 수 있습니다. */
function reportButton(kind, item) {
  const node = el("button", { type: "button", class: "report" });
  const draw = () => { node.textContent = item.reported ? "신고함" : "신고"; node.disabled = item.reported; };
  node.addEventListener("click", () => {
    const errors = errorBox(), detail = el("textarea", { id: "reportDetail", maxLength: 300, placeholder: "자세한 내용 (기타는 꼭 적어 주세요)" });
    const dialog = el("dialog", { class: "report-dialog", "aria-labelledby": "reportTitle" });
    dialog.append(el("h2", { id: "reportTitle" }, kind === "post" ? "게시글 신고" : "댓글 신고"),
      el("p", { class: "hint" }, "신고한 사람은 상대방에게 알려지지 않아요. 관리자가 확인해요."),
      el("div", { class: "reasons" }, Object.entries(REASONS).map(([value, text]) => el("label", {}, el("input", { type: "radio", name: "reason", value }), text))),
      el("label", { htmlFor: "reportDetail" }, "내용"), detail, errors,
      el("div", { class: "actions" }, button("신고하기", guarded(errors, async () => {
        const reason = dialog.querySelector("input[name=reason]:checked")?.value;
        if (!reason) throw new Error("신고 사유를 골라 주세요.");
        try { await rpc("report_board", { p_kind: kind, p_id: item.id, p_reason: reason, p_detail: detail.value }); }
        catch (error) { if (error.hint !== "REPORTED") throw error; }
        item.reported = true;
        draw();
        dialog.close();
        notice("신고했습니다. 관리자가 확인할게요.");
      }), "danger"), button("취소", async () => dialog.close(), "secondary")));
    dialog.addEventListener("close", () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  });
  draw();
  return node;
}

const listView = board => async () => {
  const data = await rpc("board_page", { p_board: board, p_page: pages[board], p_search: search });
  const last = Math.max(0, Math.ceil(data.total / data.per_page) - 1);
  if (pages[board] > last) { pages[board] = last; return listView(board)(); }
  const page = pages[board], isNotice = board === "notice";
  const input = el("input", { type: "search", value: search, maxLength: 50, placeholder: "제목이나 내용 검색", "aria-label": "게시글 검색" });
  const move = step => button(step < 0 ? "‹ 이전" : "다음 ›", async () => { pages[board] += step; refresh(); }, "small secondary");
  const previous = move(-1), next = move(1);
  previous.disabled = page === 0;
  next.disabled = page >= last;
  return [boardTabs(board, data.is_admin && { open: data.open_reports }), panel(
    el("div", { class: "head" }, el("div", {}, el("h2", {}, isNotice ? "공지사항" : "자유 게시판"), el("p", { class: "hint" }, isNotice ? "GStudy가 알려 드리는 소식이에요." : "공부 이야기와 질문을 자유롭게 나눠요.")),
      (!isNotice || data.is_admin) && el("a", { class: "btn", href: isNotice ? "#write=notice" : "#write" }, isNotice ? "공지 쓰기" : "글쓰기")),
    el("form", { class: "search", onsubmit: event => { event.preventDefault(); search = input.value.trim(); pages.free = pages.notice = 0; refresh(); } }, input, el("button", { class: "btn secondary" }, "검색")),
    data.posts.length ? data.posts.map(post => el("a", { class: "post-link" + (isNotice ? " notice" : ""), href: "#post=" + post.id },
      el("strong", {}, isNotice && el("span", { class: "notice-mark" }, "공지"), post.title), !isNotice && el("em", {}, `좋아요 ${post.likes} · 댓글 ${post.comments}`), el("p", { class: "meta" }, `${post.author} · ${stamp(post)}`)))
      : empty(search ? "검색 결과가 없어요." : isNotice ? "아직 공지사항이 없어요." : "아직 게시글이 없어요. 첫 글을 남겨 보세요."),
    last > 0 && el("div", { class: "pager" }, previous, el("span", { class: "meta" }, `${page + 1} / ${last + 1}`), next))];
};

/* 관리자만 볼 수 있습니다. 서버가 요청마다 관리자인지 확인합니다. */
async function reportsView(which) {
  const open = which !== "done";
  const [items, admin] = await Promise.all([rpc("admin_reports", { p_open: open }), rpc("board_page", { p_board: "free" })]);
  const handle = (item, remove) => async () => {
    const name = item.kind === "post" ? "게시글" : "댓글";
    if (!confirm(remove ? `이 ${name}을 삭제할까요? 되돌릴 수 없습니다.` : `문제가 없다고 보고 이 ${name}을 그대로 둘까요?`)) return;
    await rpc("admin_handle_report", { p_kind: item.kind, p_id: item.target_id, p_delete: remove });
    notice(remove ? "삭제하고 신고를 처리했습니다." : "그대로 두고 신고를 처리했습니다.");
    refresh();
  };
  return [boardTabs("reports", { open: admin.open_reports }), panel(el("h2", {}, "신고 관리"),
    el("div", { class: "levels" }, [["", "처리할 신고"], ["done", "처리한 신고"]].map(([key, text]) =>
      el("button", { type: "button", "aria-pressed": String(open === (key === "")), onclick: () => { location.hash = key ? "reports=done" : "reports"; } }, text))),
    items.length ? items.map(item => el("div", { class: "report-item" },
      el("p", { class: "meta" }, el("span", { class: "tag" }, item.kind === "post" ? "게시글" : "댓글"), ` ${item.author} · 신고 ${item.reports}건 · ${when(item.last_at)}`),
      el("div", { class: "report-text" }, item.excerpt),
      el("ul", {}, item.items.map(one => el("li", {}, el("strong", {}, REASONS[one.reason]), one.detail && ` — ${one.detail}`, el("span", { class: "meta" }, ` (${one.reporter})`)))),
      open ? el("div", { class: "actions" }, item.alive && el("a", { class: "btn small secondary", href: "#post=" + item.post_id }, "글 보기"),
          item.alive && button("삭제하기", handle(item, true), "small danger"), button(item.alive ? "그대로 두기" : "이미 없는 글 · 처리 완료", handle(item, false), "small good"))
        : el("p", { class: "meta" }, `${item.status === "deleted" ? "삭제함" : "그대로 둠"} · ${item.handler} · ${when(item.handled_at)}`)))
      : empty(open ? "처리할 신고가 없어요." : "아직 처리한 신고가 없어요."))];
}

async function writeView(id, board = "free") {
  const post = id ? await rpc("board_get", { p_id: Number(id) }) : { title: "", content: "", mine: true, board };
  if (!id && board === "notice" && !(await rpc("is_admin"))) throw new Error("공지사항은 관리자만 쓸 수 있습니다.");
  if (!post.mine) throw new Error("내가 쓴 글만 수정할 수 있습니다.");
  const title = el("input", { id: "title", maxLength: 100, value: post.title });
  const content = el("textarea", { id: "content", maxLength: 5000, value: post.content });
  const errors = errorBox();
  return panel(el("h2", {}, (post.board === "notice" ? "공지사항 " : "") + (id ? "글 수정" : "글쓰기")), el("label", { htmlFor: "title" }, "제목"), title,
    el("label", { htmlFor: "content" }, "내용"), content, errors,
    el("div", { class: "actions" }, button(id ? "수정하기" : "등록하기", guarded(errors, async () => {
      const values = { title: title.value.trim(), content: content.value.trim() };
      if (!values.title) { title.focus(); throw new Error("제목을 입력해 주세요."); }
      if (!values.content) { content.focus(); throw new Error("내용을 입력해 주세요."); }
      await assertClean(values.title, values.content);
      const saved = check(await (id ? db.from("board_posts").update(values).eq("id", id) : db.from("board_posts").insert(post.board === "notice" ? { ...values, board: "notice" } : values)).select("id").maybeSingle());
      if (!saved) throw new Error("수정할 권한이 없거나 삭제된 글입니다.");
      notice(id ? "수정했습니다." : "등록했습니다.");
      location.hash = "post=" + saved.id;
    })), el("a", { class: "btn secondary", href: id ? "#post=" + id : boardUrl(post.board) }, "취소")));
}

async function postView(id, alive) {
  const root = el("div", {});
  async function draw() {
    const post = await rpc("board_get", { p_id: Number(id) });
    if (!alive()) return;
    const text = el("textarea", { id: "comment", maxLength: 1000, placeholder: "댓글을 입력하세요." }), errors = errorBox();
    const isNotice = post.board === "notice";
    root.replaceChildren(...[panel(isNotice && el("span", { class: "notice-mark" }, "공지"), el("h2", {}, post.title), el("p", { class: "meta" }, author(post), ` · ${stamp(post)}`),
        el("div", { class: "content" }, post.content),
        !isNotice && el("div", { class: "reactions" }, likeButton("post", post), !post.mine && reportButton("post", post)),
        el("div", { class: "actions" }, el("a", { class: "btn secondary", href: boardUrl(post.board) }, "목록으로"),
          post.mine && el("a", { class: "btn secondary", href: "#edit=" + id }, "수정"),
          post.can_delete && button("삭제", async () => {
            if (!confirm(isNotice ? "공지사항을 삭제할까요? 되돌릴 수 없습니다." : "게시글과 댓글을 모두 삭제할까요? 되돌릴 수 없습니다.")) return;
            check(await db.from("board_posts").delete().eq("id", id));
            notice("삭제했습니다.");
            location.hash = isNotice ? "notice" : "";
          }, "danger"))),
      !isNotice && panel(el("h2", {}, `댓글 ${post.comments.length}`),
        post.comments.length ? post.comments.map(comment => commentView(comment, draw)) : empty("아직 댓글이 없어요."),
        el("div", { class: "comment-form" }, el("label", { htmlFor: "comment" }, "댓글 쓰기"), text, errors,
          el("div", { class: "actions" }, button("댓글 등록", guarded(errors, async () => {
            if (!text.value.trim()) { text.focus(); throw new Error("댓글을 입력해 주세요."); }
            await assertClean(text.value);
            check(await db.from("board_comments").insert({ post_id: Number(id), content: text.value.trim() }));
            notice("댓글을 등록했습니다.");
            await draw();
          })))))].filter(Boolean));
  }
  await draw();
  return root;
}

function commentView(comment, redraw) {
  const root = el("div", { class: "comment" });
  function read() {
    root.replaceChildren(el("p", { class: "meta" }, author(comment), ` · ${stamp(comment)}`), el("p", {}, comment.content),
      el("div", { class: "reactions" }, likeButton("comment", comment), !comment.mine && reportButton("comment", comment)),
      comment.can_delete ? el("div", { class: "actions" }, comment.mine && button("수정", async () => edit(), "small secondary"),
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
start(() => { refresh = routes($("app"), { "": listView("free"), notice: listView("notice"), reports: reportsView,
  write: board => writeView("", board === "notice" ? "notice" : "free"), edit: id => writeView(id), post: postView }); });
