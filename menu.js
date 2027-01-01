/* 3줄 버튼과 메뉴. 누르면 메뉴가 왼쪽에서 나옵니다. 왼쪽 메뉴가 늘 보이는 넓은 메인페이지에서는 버튼을 숨깁니다.
   메인페이지 가운데에 뜬 화면에서는 아무것도 하지 않습니다. 모양은 mobile.css에 있습니다. */
(() => {
  try { if (window !== top && parent === top && parent.GStudyShell) return; } catch {}
  const root = new URL(".", document.currentScript.src), narrow = window.matchMedia("(max-width:1099px)");
  document.documentElement.classList.add("has-menu");

  const LINES = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.500h16M4 12h16M4 17.500h16"/></svg>';
  // 메인페이지의 왼쪽 메뉴(index.html의 .side-menu)와 같은 순서와 그림입니다. 고칠 때 함께 고칩니다.
  const ITEMS = [
    ["index.html", "홈", '<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>'],
    ["timer/timer.html", "공부 타이머", '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>'],
    ["study-records.html", "공부 기록", '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>'],
    ["attendance.html", "출석", '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M9 15l2 2 4-4"/>'],
    ["achievements.html", "업적", '<path d="M8 4h8v6a4 4 0 01-8 0zM8 6H4v1a4 4 0 004 4M16 6h4v1a4 4 0 01-4 4M12 14v4M8 21h8"/>'],
    ["word-game.html", "문제풀이", '<path d="M9 18h6M10 21h4M12 3a6 6 0 00-4 10.500c.7.7 1 1.500 1 2.500h6c0-1 .3-1.800 1-2.500A6 6 0 0012 3z"/>'],
    ["flashcards.html", "플래시카드", '<rect x="3" y="7" width="13" height="14" rx="2.500"/><path d="M8 7V5.500A2.500 2.500 0 0110.500 3h8A2.500 2.500 0 0121 5.500v9a2.500 2.500 0 01-2.500 2.500H16"/>'],
    ["cloze.html", "빈칸 지문", '<path stroke-width="1.800" d="M1.500 4h4M18.500 4h4M1.500 12h8.500M1.500 20h4M18.500 20h4"/><path stroke-width="1.400" stroke-linecap="butt" stroke-dasharray="2 1" d="M8 2h8v4h-8zM12.500 10h9v4h-9zM8 18h8v4h-8z"/>'],
    ["groups.html", "공부그룹", '<circle cx="9" cy="8" r="3.500"/><path d="M2 20c.7-4 3.300-6 7-6s6.300 2 7 6M16 4.800a3.500 3.500 0 010 6.400M18.500 14.500c2 .8 3 2.700 3.500 5.500"/>'],
    ["board.html", "게시판", '<path d="M4 5h16v11H11l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>'],
    ["ranking.html", "랭킹", '<path d="M3 21V13h5v8M8 21V6h8v15M16 21v-10h5v10"/>'],
    ["shop.html", "상점", '<path d="M5 4h14l2 5a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0zM5 12v8h14v-8M10 20v-5h4v5"/>'],
    ["mypage.html", "마이페이지", '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>'],
    ["about.html", "서비스 소개", '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.800v.100"/>']
  ];

  document.addEventListener("DOMContentLoaded", () => {
    const header = document.querySelector("body>header");
    if (!header) return;
    const place = header.querySelector(".header-inner") || header;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "menu-btn";
    button.setAttribute("aria-label", "메뉴 열기");
    button.setAttribute("aria-expanded", "false");
    button.setAttribute("aria-controls", "menuDrawer");
    button.innerHTML = LINES;
    place.prepend(button);

    const drawer = document.createElement("dialog");
    drawer.id = "menuDrawer";
    drawer.className = "menu-drawer";
    drawer.setAttribute("aria-label", "메뉴");
    // 닫는 버튼은 3줄 버튼과 같은 자리에 있어서, 같은 곳을 다시 누르면 닫힙니다.
    drawer.innerHTML = `<div class="menu-head"><button type="button" class="menu-btn" aria-label="메뉴 닫기">${LINES}</button><a class="menu-logo" href="${new URL("index.html", root)}">G<span>Study</span></a></div>
<div class="menu-list" role="navigation" aria-label="전체 메뉴">${ITEMS.map(([page, name, icon]) =>
      `<a href="${new URL(page, root)}" data-page="${page}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg>${name}${page === "groups.html" ? '<span class="count" data-unread hidden></span>' : ""}</a>`).join("")}</div>
<button type="button" class="menu-logout" hidden>로그아웃</button>`;
    document.body.append(drawer);

    const logout = drawer.querySelector(".menu-logout"), source = document.getElementById("logoutBtn");
    let timer = 0;
    function open() {
      const here = window.GStudyShell?.page || location.pathname.slice(root.pathname.length) || "index.html";
      for (const link of drawer.querySelectorAll("[data-page]")) {
        if (link.dataset.page === here.split(/[?#]/)[0]) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      }
      logout.hidden = !source || source.hidden;
      clearTimeout(timer);
      drawer.classList.remove("closing");
      drawer.showModal();
      button.setAttribute("aria-expanded", "true");
      document.documentElement.classList.add("menu-open");
    }
    function close() {
      if (!drawer.open || drawer.classList.contains("closing")) return;
      drawer.classList.add("closing");
      timer = setTimeout(() => drawer.close(), window.matchMedia("(prefers-reduced-motion:reduce)").matches ? 0 : 180);
    }
    button.addEventListener("click", open);
    drawer.addEventListener("cancel", event => { event.preventDefault(); close(); });
    drawer.addEventListener("close", () => {
      drawer.classList.remove("closing");
      button.setAttribute("aria-expanded", "false");
      document.documentElement.classList.remove("menu-open");
    });
    // 어두운 바깥이나 메뉴를 누르면 닫힙니다.
    drawer.addEventListener("click", event => {
      if (event.target === drawer || event.target.closest(".menu-btn,a")) close();
    });
    logout.addEventListener("click", () => { close(); source.click(); });
    // 화면을 넓히면 원래의 왼쪽 메뉴가 나오므로 닫습니다. 뒤로 가기로 돌아왔을 때도 닫힌 채로 둡니다.
    narrow.addEventListener("change", () => { if (!narrow.matches && drawer.open && header.querySelector(".header-inner")) drawer.close(); });
    window.addEventListener("pagehide", () => { if (drawer.open) drawer.close(); });
  });
})();
