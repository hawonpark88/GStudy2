const { el, rpc, notice, button, empty, guide, routes, every, start, duration, $ } = GS;
const panel = (...children) => el("section", { class: "panel" }, ...children);
/* 카카오톡처럼 안 읽은 메시지 수를 보여 주는 숫자. 어디까지 읽었는지는 서버에 저장되어 어느 기기에서나 같습니다. */
function unreadBadge() {
  const node = el("span", { class: "count", hidden: true });
  return Object.assign(node, { show(count) { node.hidden = !count; node.textContent = count > 99 ? "99+" : count; node.setAttribute("aria-label", `안 읽은 메시지 ${count}개`); } });
}

async function listView(_, alive) {
  const root = el("div", {});
  const name = el("input", { id: "groupName", maxLength: 40, placeholder: "예: 1반 스터디" });
  const lists = el("div", {});
  let help;
  const badgeOf = count => { const badge = unreadBadge(); badge.show(count || 0); return badge; };
  async function load() {
    const [{ groups, invites }, unread] = await Promise.all([rpc("my_groups"), rpc("my_group_unread")]);
    if (!alive()) return;
    const respond = (invite, accept) => async () => {
      const id = await rpc("respond_group_invite", { p_invite: invite.id, p_accept: accept });
      notice(accept ? "그룹에 참여했습니다." : "초대를 거절했습니다.");
      if (accept) location.hash = "group=" + id; else await load();
    };
    if (!help) lists.before(help = guide(!groups.length, ["그룹 만들기", "이름만 정하면 바로 만들어져요."], ["친구 초대", "친구의 닉네임으로 초대해요."], ["함께 공부", "서로의 공부 시간을 보고 채팅해요."]));
    lists.replaceChildren(...[
      invites.length && panel(el("h2", {}, "받은 초대"), invites.map(invite => el("div", { class: "item" },
        el("div", {}, el("strong", {}, invite.name), el("p", { class: "meta" }, `${invite.inviter}님이 초대했어요.`)),
        el("div", { class: "actions" }, button("수락", respond(invite, true), "small good"), button("거절", respond(invite, false), "small secondary"))))),
      panel(el("h2", {}, "내 그룹"), groups.length ? groups.map(group => el("div", { class: "item" },
        el("div", {}, el("strong", {}, group.name), badgeOf(unread.groups[group.id]?.unread), el("p", { class: "meta" }, `멤버 ${group.members}명` + (group.is_owner ? " · 내가 그룹장" : ""))),
        el("a", { class: "btn small", href: "#group=" + group.id }, "들어가기"))) : empty("아직 참여한 그룹이 없어요."))
    ].filter(Boolean));
  }
  root.append(lists);
  await load();
  every(10000, load);
  root.append(panel(el("h2", {}, "새 그룹 만들기"), el("label", { htmlFor: "groupName" }, "그룹 이름"), name,
    el("div", { class: "actions" }, button("그룹 만들기", async () => {
      if (!name.value.trim()) { name.focus(); throw new Error("그룹 이름을 입력해 주세요."); }
      location.hash = "group=" + await rpc("create_group", { p_name: name.value });
    }))));
  return root;
}

/* 그룹 채팅. 3초마다 새 메시지를 확인합니다. */
function chatView(id, isOwner, readId, onUnread) {
  const list = el("div", { class: "chat", role: "log", "aria-label": "그룹 채팅", tabIndex: 0 });
  const input = el("input", { id: "message", maxLength: 500, placeholder: "메시지 입력", autocomplete: "off", "aria-label": "메시지" });
  const error = el("p", { class: "error-text", role: "alert" });
  const nodes = new Map();
  let last = 0, open = false, busy = false, sent = readId;
  const dayOf = value => new Date(value).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", weekday: "short" });
  const timeOf = value => new Date(value).toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul", hour: "numeric", minute: "2-digit" });

  function bubble(item) {
    const remove = (item.is_me || isOwner()) && button("삭제", async () => {
      if (!confirm("이 메시지를 지울까요? 모두에게서 사라집니다.")) return;
      await rpc("delete_group_message", { p_id: item.id });
      await load();
    });
    if (remove) remove.className = "";
    return el("div", { class: "message" + (item.is_me ? " mine" : "") }, !item.is_me && el("span", { class: "who" }, item.nickname),
      el("p", {}, item.content), el("small", {}, timeOf(item.created_at), remove));
  }
  function draw() {
    let day = "";
    list.replaceChildren(...[...nodes.values()].flatMap(({ item, node }) => {
      const next = dayOf(item.created_at), head = next !== day && el("span", { class: "day" }, next);
      day = next;
      return [head, node].filter(Boolean);
    }));
    if (!nodes.size) list.append(el("p", { class: "state" }, "첫 메시지를 보내 보세요."));
  }
  function unread() {
    // 채팅을 열어 두고 실제로 보고 있을 때만 읽은 것으로 칩니다.
    if (open && !document.hidden) {
      onUnread(0);
      if (last > readId) readId = last;
      if (readId > sent) {
        const upTo = sent = readId;
        rpc("mark_group_read", { p_group: id, p_last: upTo }).then(() => GStudyNavigation.unreadChanged(),
          error => { console.error(error); if (sent === upTo) sent = 0; });
      }
      return;
    }
    onUnread([...nodes.values()].filter(({ item }) => !item.is_me && item.id > readId).length);
  }
  async function load() {
    if (busy) return;
    busy = true;
    try {
      const { ids, messages } = await rpc("group_chat", { p_group: id, p_after: last });
      const alive = new Set(ids), bottom = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
      let changed = !last || messages.length > 0;
      for (const key of nodes.keys()) if (!alive.has(key)) { nodes.delete(key); changed = true; }
      messages.forEach(item => nodes.set(item.id, { item, node: bubble(item) }));
      if (messages.length) last = messages.at(-1).id;
      if (changed) {
        draw();
        if (bottom || messages.some(item => item.is_me)) list.scrollTop = list.scrollHeight;
      }
      unread();
    } finally { busy = false; }
  }
  const form = el("form", { class: "send" }, input, el("button", { class: "btn" }, "보내기"));
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const send = form.lastChild, text = input.value.trim();
    if (!text || send.disabled) return;
    send.disabled = true;
    error.textContent = "";
    try {
      await rpc("send_group_message", { p_group: id, p_content: text });
      input.value = "";
      await load();
    } catch (problem) { error.textContent = problem.message; }
    finally { send.disabled = false; input.focus(); }
  });
  return {
    load,
    node: panel(list, error, form, el("p", { class: "hint" }, "이 그룹의 멤버만 볼 수 있어요. 내가 들어온 뒤의 대화부터 보여요.")),
    show(value) { open = value; if (value) { unread(); list.scrollTop = list.scrollHeight; } }
  };
}

async function groupView(id, alive) {
  let [group, unreadState] = await Promise.all([rpc("group_detail", { p_group: id }), rpc("my_group_unread")]);
  let fetchedAt = Date.now();
  const members = el("div", {}), manage = el("div", {}), pending = el("div", {}), summary = el("span", { class: "meta" }), title = el("h2", {});
  const live = [];
  const reload = async () => {
    const next = await rpc("group_detail", { p_group: id });
    if (!alive()) return;
    const roleChanged = next.is_owner !== group.is_owner;
    group = next; fetchedAt = Date.now();
    if (roleChanged) return refresh();
    draw();
  };
  const act = (question, name, args, message, home) => async () => {
    if (question && !confirm(question)) return;
    await rpc(name, args);
    notice(message);
    if (home) location.hash = ""; else await reload();
  };
  /* 새로고침 사이에도 공부 중인 멤버의 시간이 흐르게 합니다. */
  function tick() {
    const extra = (Date.now() - fetchedAt) / 1000;
    live.forEach(({ node, seconds }) => { node.textContent = duration(seconds + extra); });
  }
  function avatar(member) {
    const letter = () => el("span", { class: "avatar", "aria-hidden": "true" }, [...member.nickname][0] || "G");
    if (!member.avatar_url) return letter();
    const image = el("img", { class: "avatar", alt: "", src: member.avatar_url });
    image.onerror = () => image.replaceWith(letter());
    return image;
  }
  function draw() {
    live.length = 0;
    title.textContent = group.name;
    summary.textContent = `멤버 ${group.members.length}명 · 지금 ${group.members.filter(m => m.studying).length}명 공부 중`;
    const time = (member, key) => {
      const node = el("strong", {}, duration(member[key]));
      if (member.studying) live.push({ node, seconds: member[key] });
      return node;
    };
    members.replaceChildren(...group.members.map(member => el("div", { class: "member" }, avatar(member),
      el("div", {}, el("a", { class: "name", href: "mypage.html?id=" + member.user_id }, member.nickname + (member.is_me ? " (나)" : "")), member.is_owner && el("span", { class: "tag" }, "그룹장"),
        el("p", { class: "meta" }, el("span", { class: "tag " + (member.studying ? "on" : "") }, member.studying ? "● 공부 중" : "쉬는 중"), member.studying ? " " + member.subject : "")),
      el("div", { class: "times" }, "오늘", time(member, "today"), "누적 ", time(member, "total")))));
    if (group.is_owner && group.members.length === 1) members.append(el("p", { class: "state" }, "아직 혼자예요. 친구를 초대해 보세요."),
      el("div", { class: "actions center" }, button("친구 초대하기", async () => { open("settings"); nickname.focus(); })));
    const others = group.members.filter(member => !member.is_owner);
    manage.replaceChildren(...(group.is_owner && others.length ? [el("h3", {}, "멤버 관리"), ...others.map(member => el("div", { class: "item" },
      el("strong", {}, member.nickname), el("div", { class: "actions" },
        button("그룹장 넘기기", act(`${member.nickname}님에게 그룹장을 넘길까요?`, "transfer_group", { p_group: id, p_user: member.user_id }, "그룹장을 넘겼습니다."), "small secondary"),
        button("내보내기", act(`${member.nickname}님을 그룹에서 내보낼까요?`, "remove_group_member", { p_group: id, p_user: member.user_id }, "내보냈습니다."), "small danger"))))] : []));
    pending.replaceChildren(...(group.invites || []).map(invite => el("div", { class: "item" },
      el("div", {}, invite.nickname, el("p", { class: "meta" }, "수락 대기 중")),
      button("초대 취소", act(null, "cancel_group_invite", { p_invite: invite.id }, "초대를 취소했습니다."), "small secondary"))));
  }

  const nickname = el("input", { id: "invitee", maxLength: 30, placeholder: "친구의 닉네임", autocomplete: "off" });
  const badge = unreadBadge();
  const chat = chatView(id, () => group.is_owner, unreadState.groups[id]?.last_id || 0, badge.show);
  const newName = el("input", { id: "groupRename", maxLength: 40, value: group.name, autocomplete: "off" });
  const views = {
    status: panel(members, el("p", { class: "hint" }, "공부 타이머를 켜면 자동으로 표시돼요.")),
    chat: chat.node,
    settings: panel(
      group.is_owner && [el("h3", {}, "그룹 이름"), el("label", { htmlFor: "groupRename" }, "새 이름"), newName,
        el("div", { class: "actions" }, button("그룹 이름 변경", async () => {
          if (!newName.value.trim()) { newName.focus(); throw new Error("그룹 이름을 입력해 주세요."); }
          await rpc("rename_group", { p_group: id, p_name: newName.value });
          notice("그룹 이름을 바꿨습니다.");
          await reload();
        }))],
      group.is_owner && [el("h3", {}, "친구 초대"), el("label", { htmlFor: "invitee" }, "닉네임"), nickname,
        el("div", { class: "actions" }, button("초대하기", async () => {
          if (!nickname.value.trim()) { nickname.focus(); throw new Error("닉네임을 입력해 주세요."); }
          await rpc("invite_to_group", { p_group: id, p_nickname: nickname.value });
          nickname.value = "";
          notice("초대를 보냈습니다.");
          await reload();
        })), pending, manage],
      el("h3", {}, group.is_owner ? "그룹 삭제" : "그룹 나가기"),
      el("p", { class: "hint" }, group.is_owner ? "멤버와 대화가 모두 사라져요. 각자의 공부 기록은 남아요." : "나가도 공부 기록은 남아요. 다시 들어오려면 초대가 필요해요."),
      el("div", { class: "actions" }, group.is_owner
        ? button("그룹 삭제", act("그룹을 삭제할까요? 멤버, 초대, 채팅이 모두 사라지며 되돌릴 수 없습니다. 공부 기록은 남습니다.", "delete_group", { p_group: id }, "그룹을 삭제했습니다.", true), "danger")
        : button("그룹 탈퇴", act("이 그룹에서 탈퇴할까요?", "leave_group", { p_group: id }, "그룹에서 탈퇴했습니다.", true), "danger")))
  };
  const tabs = Object.fromEntries([["status", "공부 현황"], ["chat", "채팅"], ["settings", group.is_owner ? "초대·설정" : "설정"]].map(([key, text]) =>
    [key, el("button", { type: "button", onclick: () => open(key) }, text, key === "chat" && badge)]));
  function open(key) {
    for (const name of Object.keys(views)) {
      views[name].hidden = name !== key;
      tabs[name].setAttribute("aria-pressed", String(name === key));
    }
    chat.show(key === "chat");
  }

  draw();
  open("status");
  const guard = task => async () => {
    try { await task(); }
    catch (error) { if (error.hint === "NOT_MEMBER" && alive()) { notice("더 이상 이 그룹의 멤버가 아닙니다.", true); location.hash = ""; } else throw error; }
  };
  every(5000, guard(reload));
  every(1000, tick);
  /* 채팅 설정(SQL)이 아직 없으면 안내만 보여 주고, 연결이 끊긴 것이면 계속 다시 시도합니다. */
  chat.load().catch(error => {
    console.error(error);
    if (error.code !== "PGRST202") return true;
    chat.node.replaceChildren(empty("채팅은 아직 준비 중이에요."));
    return false;
  }).then(retry => { if (retry !== false && alive()) every(3000, guard(chat.load)); });

  return el("div", {},
    el("a", { class: "back", href: "#" }, "‹ 그룹 목록"),
    el("div", { class: "head group-head" }, title, summary),
    el("div", { class: "tabs", role: "group", "aria-label": "그룹 메뉴" }, Object.values(tabs)), Object.values(views));
}

let refresh;
start(() => { refresh = routes($("app"), { "": listView, group: groupView }); });
