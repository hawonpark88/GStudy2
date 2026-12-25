/* GStudy의 로그인 복귀 주소는 사이트 내부 페이지로 제한합니다. */
(() => {
  const root = new URL(".", document.currentScript.src);
  const pages = new Set([
    "index.html", "timer/timer.html", "attendance.html",
    "achievements.html", "mypage.html", "ranking.html", "study-records.html",
    "flashcards.html", "word-game.html", "cloze.html", "groups.html", "board.html"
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
    requireLogin() {
      window.GStudyCache.forget();
      const login = new URL("login.html", root);
      login.searchParams.set("next", location.href);
      location.replace(login.href);
    },
    afterLogin() {
      location.replace(safeDestination(new URLSearchParams(location.search).get("next")));
    }
  };
})();
