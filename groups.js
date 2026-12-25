const { el, rpc, notice, button, empty, routes, every, start, duration, $ } = GS;
const panel = (...children) => el("section", { class: "panel" }, ...children);

async function listView(_, alive) {
  const root = el("div", {});
  const name = el("input", { id: "groupName", maxLength: 40, placeholder: "예: 1반 스터디" });
  const lists = el("div", {});
  async function load() {
    const { groups, invites } = await rpc("my_groups");
    if (!alive()) return;
    const respond = (invite, accept) => async () => {
      const id = await rpc("respond_group_invite", { p_invite: invite.id, p_accept: accept });
      notice(accept ? "그룹에 참여했습니다." : "초대를 거절했습니다.");
      if (accept) location.hash = "group=" + id; else await load();
    };
    lists.replaceChildren(...[
      invites.length && panel(el("h2", {}, "받은 초대"), invites.map(invite => el("div", { class: "item" },
        el("div", {}, el("strong", {}, invite.name), el("p", { class: "meta" }, `${invite.inviter}님이 초대했어요.`)),
        el("div", { class: "actions" }, button("수락", respond(invite, true), "small good"), button("거절", respond(invite, false), "small secondary"))))),
      panel(el("h2", {}, "내 그룹"), groups.length ? groups.map(group => el("div", { class: "item" },
        el("div", {}, el("strong", {}, group.name), el("p", { class: "meta" }, `멤버 ${group.members}명` + (group.is_owner ? " · 내가 그룹장" : ""))),
        el("a", { class: "btn small", href: "#group=" + group.id }, "들어가기"))) : empty("아직 참여한 그룹이 없어요."))
    ].filter(Boolean));
  }
  await load();
  every(10000, load);
  root.append(lists, panel(el("h2", {}, "새 그룹 만들기"), el("label", { htmlFor: "groupName" }, "그룹 이름"), name,
    el("div", { class: "actions" }, button("그룹 만들기", async () => {
      if (!name.value.trim()) { name.focus(); throw new Error("그룹 이름을 입력해 주세요."); }
      location.hash = "group=" + await rpc("create_group", { p_name: name.value });
    }))));
  return root;
}

async function groupView(id, alive) {
  let group = await rpc("group_detail", { p_group: id });
  let fetchedAt = Date.now(), managing = false;
  const members = el("div", {}), pending = el("div", {}), summary = el("span", { class: "meta" });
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
    summary.textContent = `멤버 ${group.members.length}명 · 지금 ${group.members.filter(m => m.studying).length}명 공부 중`;
    const time = (member, key) => {
      const node = el("strong", {}, duration(member[key]));
      if (member.studying) live.push({ node, seconds: member[key] });
      return node;
    };
    members.replaceChildren(...group.members.map(member => el("div", { class: "member" }, avatar(member),
      el("div", {}, el("span", { class: "name" }, member.nickname + (member.is_me ? " (나)" : "")), member.is_owner && el("span", { class: "tag" }, "그룹장"),
        el("p", { class: "meta" }, el("span", { class: "tag " + (member.studying ? "on" : "") }, member.studying ? "● 공부 중" : "공부 종료"), member.studying ? " " + member.subject : "")),
      el("div", { class: "times" }, "오늘", time(member, "today"), "누적 ", time(member, "total")),
      managing && group.is_owner && !member.is_owner && el("div", { class: "actions" },
        button("그룹장 넘기기", act(`${member.nickname}님에게 그룹장을 넘길까요?`, "transfer_group", { p_group: id, p_user: member.user_id }, "그룹장을 넘겼습니다."), "small secondary"),
        button("내보내기", act(`${member.nickname}님을 그룹에서 내보낼까요?`, "remove_group_member", { p_group: id, p_user: member.user_id }, "내보냈습니다."), "small danger")))));
    pending.replaceChildren(...(group.invites || []).map(invite => el("div", { class: "item" },
      el("div", {}, invite.nickname, el("p", { class: "meta" }, "수락 대기 중")),
      button("초대 취소", act(null, "cancel_group_invite", { p_invite: invite.id }, "초대를 취소했습니다."), "small secondary"))));
  }
  draw();
  every(5000, async () => {
    try { await reload(); }
    catch (error) { if (error.hint === "NOT_MEMBER" && alive()) { notice("더 이상 이 그룹의 멤버가 아닙니다.", true); location.hash = ""; } else throw error; }
  });
  every(1000, tick);

  const nickname = el("input", { id: "invitee", maxLength: 30, placeholder: "초대할 닉네임", autocomplete: "off" });
  const manage = button("멤버 관리", async () => { managing = !managing; manage.textContent = managing ? "관리 닫기" : "멤버 관리"; draw(); }, "small secondary");
  return el("div", {},
    panel(el("div", { class: "head" }, el("div", {}, el("h2", {}, group.name), summary), group.is_owner && manage), members,
      el("p", { class: "hint" }, "공부 타이머 기록으로 계산해요. 오늘은 한국 시간 기준이고, 겹친 기록은 한 번만 세요. 5초마다 새로 확인해요.")),
    group.is_owner && panel(el("h2", {}, "멤버 초대"), el("label", { htmlFor: "invitee" }, "닉네임"), nickname,
      el("div", { class: "actions" }, button("초대하기", async () => {
        if (!nickname.value.trim()) { nickname.focus(); throw new Error("닉네임을 입력해 주세요."); }
        await rpc("invite_to_group", { p_group: id, p_nickname: nickname.value });
        nickname.value = "";
        notice("초대를 보냈습니다.");
        await reload();
      })), pending),
    el("div", { class: "actions" }, el("a", { class: "btn secondary", href: "#" }, "목록으로"),
      group.is_owner ? button("그룹 삭제", act("그룹을 삭제할까요? 멤버와 초대가 모두 사라지며 되돌릴 수 없습니다. 공부 기록은 남습니다.", "delete_group", { p_group: id }, "그룹을 삭제했습니다.", true), "danger")
        : button("그룹 탈퇴", act("이 그룹에서 탈퇴할까요?", "leave_group", { p_group: id }, "그룹에서 탈퇴했습니다.", true), "danger")));
}

let refresh;
start(() => { refresh = routes($("app"), { "": listView, group: groupView }); });
