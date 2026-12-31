/* GStudy의 로그인 복귀 주소는 사이트 내부 페이지로 제한합니다. */
(() => {
  const root = new URL(".", document.currentScript.src);
  const pages = new Set([
    "index.html", "timer/timer.html", "attendance.html",
    "achievements.html", "mypage.html", "ranking.html", "study-records.html",
    "flashcards.html", "word-game.html", "cloze.html", "groups.html", "board.html", "about.html",
    "shop.html", "terms.html", "privacy.html"
  ]);

  function safeDestination(value) {
    if (!value) return new URL("index.html", root).href;
    try {
      const url = new URL(value, root);
      if (url.origin === root.origin && url.pathname.startsWith(root.pathname) &&
          pages.has(url.pathname.slice(root.pathname.length))) return url.href;
    } catch {}
    return new URL("index.html", root).href;
  }

  /* 사이트 안의 화면이면 "timer/timer.html" 같은 짧은 주소를, 홈이면 ""를, 그 밖의 주소면 null을 돌려줍니다. */
  function pageOf(value) {
    try {
      const url = new URL(value, root);
      if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return null;
      const name = url.pathname.slice(root.pathname.length) || "index.html";
      if (!pages.has(name)) return null;
      return name === "index.html" ? "" : name + url.search + url.hash;
    } catch { return null; }
  }

  /* 메인페이지 가운데에 떠 있으면 바깥의 메인페이지(GStudyShell)와 이야기합니다. 따로 열면 null입니다. */
  const shell = (() => {
    try { return window !== top && parent === top && parent.GStudyShell || null; } catch { return null; }
  })();

  /* 지난번에 본 내용을 이 기기에 적어 두었다가 먼저 보여 주고, 서버의 최신 내용이 다르면 바꿔 줍니다.
     회원마다 따로 적고, 로그아웃하거나 다른 회원이 로그인하면 지웁니다. */
  const PREFIX = "gstudy-cache:";
  const keyOf = (userId, name) => PREFIX + userId + ":" + name;
  const cacheKeys = () => { try { return Object.keys(localStorage).filter(key => key.startsWith(PREFIX)); } catch { return []; } };
  function read(name, userId) {
    for (const key of cacheKeys()) if (!key.startsWith(PREFIX + userId + ":")) localStorage.removeItem(key);
    try { return localStorage.getItem(keyOf(userId, name)); } catch { return null; }
  }
  window.GStudyCache = {
    get(name, userId) { try { return JSON.parse(read(name, userId)); } catch { return null; } },
    put(name, userId, value) { try { localStorage.setItem(keyOf(userId, name), JSON.stringify(value)); } catch {} },
    /* 이름을 주면 그것만, 주지 않으면 모두 지웁니다. */
    forget(...names) {
      for (const key of cacheKeys())
        if (!names.length || names.some(name => key.split(":")[2].startsWith(name))) localStorage.removeItem(key);
      shell?.changed();   // 기록이 바뀌었으니 오른쪽 '내 현황'도 새로 불러옵니다.
    },
    /* render(value)는 지난번 내용이 있으면 바로, 최신 내용이 다르면 한 번 더 불립니다. */
    async load(name, userId, fetcher, render) {
      const before = read(name, userId);
      let shown = false;
      if (before) try { render(JSON.parse(before)); shown = true; } catch (error) { console.error(error); }
      const value = await fetcher();
      if (!shown || JSON.stringify(value) !== before) render(value);
      this.put(name, userId, value);
      return value;
    }
  };

  /* 링크에 마우스를 올리면 다음 화면 파일을 미리 받습니다. 지원하지 않는 브라우저는 무시합니다. */
  const rules = document.createElement("script");
  rules.type = "speculationrules";
  rules.textContent = JSON.stringify({ prefetch: [{ where: { href_matches: root.pathname + "*" }, eagerness: "moderate" }] });
  document.head.append(rules);

  window.GStudyNavigation = {
    pageOf,
    embedded: Boolean(shell),
    requireLogin() {
      window.GStudyCache.forget();
      const login = new URL("login.html", root), page = shell ? top : window;
      login.searchParams.set("next", page.location.href);
      page.location.replace(login.href);
    },
    /* 안 읽은 그룹 메시지 수가 바뀌었다고 메인페이지에 알립니다. */
    unreadChanged() { shell?.unread(); },
    /* 다른 화면으로 갑니다. 가운데에 떠 있으면 가운데만 바뀝니다. */
    go(href) {
      if (shell) shell.open(pageOf(href) || "");
      else location.replace(href);
    },
    afterLogin() {
      location.replace(safeDestination(new URLSearchParams(location.search).get("next")));
    }
  };

  if (shell) {
    // 로고와 메뉴는 바깥에 이미 있으니 위쪽 바는 숨깁니다.
    const style = document.createElement("style");
    style.textContent = "body>header{display:none!important}html{scrollbar-width:thin;scrollbar-color:#c3d0e0 transparent}";
    document.head.append(style);
    const here = new URL(location.href).pathname;
    if (here === new URL("login.html", root).pathname) top.location.replace(location.href);
    else if (pageOf(location.href) === "") shell.open("");
    const tell = () => shell.loaded(window);
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", tell); else tell();
    window.addEventListener("hashchange", tell);
    window.addEventListener("click", event => {
      const link = event.target.closest?.("a[href]");
      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin) return;
      if (url.pathname + url.search === location.pathname + location.search && link.href.includes("#")) return;
      event.preventDefault();
      const page = pageOf(link.href);
      if (page === null) top.location.href = link.href; else shell.open(page);
    });
  }
})();
