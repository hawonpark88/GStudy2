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

  window.GStudyNavigation = {
    requireLogin() {
      const login = new URL("login.html", root);
      login.searchParams.set("next", location.href);
      location.replace(login.href);
    },
    afterLogin() {
      location.replace(safeDestination(new URLSearchParams(location.search).get("next")));
    }
  };
})();
