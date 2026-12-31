/* 업적의 종류와 내용에 맞춘 그림입니다. 홈 화면 버튼과 같은 남색·흰색·하늘색만 씁니다. */
(() => {
  const W = "#fff", B = "#8cbef0", N = "#06183c";
  const f = (d, fill = W) => `<path d="${d}" fill="${fill}"/>`;
  const l = (d, color = W, width = 3) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const c = (x, y, r, fill = W) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const o = (x, y, r, color = W, width = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
  const r = (x, y, w, h, q, fill = W) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${q}" fill="${fill}"/>`;
  const t = (text, x, y, size, fill = N) => `<text x="${x}" y="${y}" font-family=""NanumSquareRound",Arial,"Apple SD Gothic Neo","Noto Sans KR",sans-serif" font-size="${size}" font-weight="900" text-anchor="middle" fill="${fill}">${text}</text>`;
  const star = (x, y, s, fill = B) => f(`M${x} ${y - s}l${s * .29} ${s * .6} ${s * .66} ${s * .09}-${s * .48} ${s * .46} ${s * .12} ${s * .66}-${s * .59}-${s * .31}-${s * .59} ${s * .31} ${s * .12}-${s * .66}-${s * .48}-${s * .46} ${s * .66}-${s * .09}z`, fill);

  /* 달력: 연속 출석은 고리, 누적 출석은 도장 모양으로 구분합니다. */
  const calendar = n => r(8, 11, 32, 30, 5) + f("M8 19v-3a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v3z", B) + l("M16 7v7M32 7v7") + t(n, 24, 35, String(n).length > 2 ? 14 : 17);
  const stamp = n => c(24, 24, 18, B) + `<circle cx="24" cy="24" r="14.5" fill="${W}"/>` + t(n, 24, 29.5, String(n).length > 2 ? 13 : 16);
  const watch = n => r(20, 4, 8, 5, 1.5) + l("M36 12l2.5-2.5", W, 4) + o(24, 26, 16, W, 3.5) + c(24, 26, 11.5, B) + t(n, 24, 31, String(n).length > 2 ? 11.5 : 14);
  const target = o(24, 24, 17) + o(24, 24, 10, B) + c(24, 24, 4);
  const book = f("M23 14C18 10 12 10 7 11v25c5-1 11-1 16 3zM25 14c5-4 11-4 16-3v25c-5-1-11-1-16 3z") + l("M12 18c3 0 5 .3 7 1.4M12 24c3 0 5 .3 7 1.4", B, 2.2);
  const trophy = f("M15 8h18v11a9 9 0 0 1-18 0z") + l("M15 12H9c0 7 3 10 7 10M33 12h6c0 7-3 10-7 10", B) + f("M22 27h4v6h-4z") + r(15, 33, 18, 6, 2, B);
  const medal = f("M15 5h7l5 13h-7zM33 5h-7l-5 13h7z", B) + c(24, 29, 12) + star(24, 30, 8);
  const flag = l("M13 42V7", W, 3.5) + f("M15 8h23l-6 8 6 8H15z", B) + l("M8 42h11");
  const mount = f("M4 40 19 16l8 12 5-7 12 19z") + f("M19 16l-5.5 9 4 2.500 3-3 3.500 2.300z", B) + l("M19 15V6", W, 2.500) + f("M20 6h9l-3 3 3 3h-9z", B);

  const icons = {
    attendance_first: r(8, 11, 32, 30, 5) + f("M8 19v-3a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v3z", B) + l("M16 7v7M32 7v7") + l("M17 29l5 5 9-9", N, 3.5),
    fun_pioneer: flag,
    fun_morning: f("M12 31a12 12 0 0 1 24 0z", B) + l("M5 31h38M11 38h26") + l("M24 8v6M10 15l4 4M38 15l-4 4"),
    fun_focus: f("M13 9h22c0 8-5 11-8 15 3 4 8 7 8 15H13c0-8 5-11 8-15-3-4-8-7-8-15z") + f("M17 13h14c-1.500 4-4.500 6-7 9-2.500-3-5.500-5-7-9zM17 37c1-4 4-6 7-6s6 2 7 6z", B) + l("M11 7h26M11 41h26"),
    fun_deep_focus: o(24, 11, 4.500) + l("M24 16v25", W, 3.500) + l("M17 21h14", B, 3.500) + l("M8 28c1 8 8 13 16 13s15-5 16-13M8 28l-3 5M8 28l5 3.500M40 28l3 5M40 28l-5 3.500"),
    fun_three_subjects: r(8, 12, 9, 28, 2) + r(19, 8, 9, 32, 2, B) + f("M30.500 14l8.500-2.300 7 26-8.500 2.300z") + l("M10.500 18h4M10.500 34h4", N, 2) + l("M21.500 14h4M21.500 34h4", N, 2),
    fun_multitalented: r(11, 14, 26, 27, 8) + l("M18 14v-3a6 6 0 0 1 12 0v3") + r(16, 27, 16, 10, 3, B) + l("M16 21h16", N, 2.500) + r(6, 24, 4, 13, 2, B) + r(38, 24, 4, 13, 2, B),
    fun_consistent: l("M8 7v33h33") + l("M14 32l8-9 6 5 11-15", B, 3.500) + f("M40 9l1 9-8-3z", B),
    fun_sessions_10: r(12, 7, 26, 34, 4) + l("M9 14h6M9 24h6M9 34h6", B) + t("10", 26, 30, 15),
    fun_sessions_100: r(7, 14, 26, 28, 4, B) + r(14, 7, 27, 29, 4) + t("100", 27.500, 26.500, 13),
    subject_1h: f("M12 9c5-2 8 2 8 8 0 4-1 7-4 7s-5-3-6-7-1-7 2-8z") + c(16.500, 29.500, 4) + f("M36 19c-5-2-8 2-8 8 0 4 1 7 4 7s5-3 6-7 1-7-2-8z", B) + c(31.500, 39.500, 4, B),
    subject_3h: book,
    subject_5h: target + l("M24 24 39 9", W, 3) + f("M36 5v7h7l-4 4h-7V9z", B),
    subject_10h: o(24, 24, 17) + f("M33 15l-6 12-6-6z", B) + f("M15 33l6-12 6 6z") + c(24, 24, 2.200, N),
    subject_20h: f("M24 10 45 19 24 28 3 19z") + f("M12 25v8c0 3 6 6 12 6s12-3 12-6v-8l-12 5z", B) + l("M41 21v11", W, 2.500) + c(41, 34, 2.500),
    subject_30h: medal,
    subject_50h: f("M7 14l9 8 8-13 8 13 9-8-4 20H11z") + r(11, 36, 26, 5, 2, B) + c(24, 28, 3, B),
    subject_100h: r(9, 33, 30, 8, 2) + r(12, 24, 27, 8, 2, B) + r(8, 15, 29, 8, 2) + star(23, 9, 6) + l("M14 37h5M17 28h5M13 19h5", N, 2),
    goal_first: target + c(36, 36, 9, N) + c(36, 36, 7.500, W) + l("M32.500 36l2.500 2.700 4.500-5", N, 2.500),
    goal_4: mount,
    goal_12: trophy,
    growth_week_up: f("M6 34h9v7H6zM17 26h9v15h-9zM28 18h9v23h-9z") + l("M8 24 28 8M28 8h-8M28 8v8", B),
    growth_week_up_5: r(6, 33, 6, 8, 1.500) + r(14, 28, 6, 13, 1.500) + r(22, 23, 6, 18, 1.500) + r(30, 17, 6, 24, 1.500) + r(38, 10, 6, 31, 1.500, B) + l("M7 24 28 9", B),
    growth_days_10: l("M24 40V23") + f("M24 25C12 25 9 18 9 12c9 0 15 4 15 13z", B) + f("M24 22c0-9 6-13 15-13 0 7-4 13-15 13z") + l("M13 41h22"),
    growth_days_50: l("M24 41V12") + f("M24 18c-1-6 0-10 0-12 4 3 5 8 0 12zM23 25c-8 0-11-4-12-9 7 0 12 3 12 9zM25 25c8 0 11-4 12-9-7 0-12 3-12 9z") + f("M23 35c-9 0-13-4-14-9 8 0 14 3 14 9zM25 35c9 0 13-4 14-9-8 0-14 3-14 9z", B) + l("M15 42h18"),
    growth_days_100: r(21, 28, 6, 13, 1) + c(24, 14, 9, B) + c(15, 21, 8.500, B) + c(33, 21, 8.500, B) + c(24, 23, 8, B) + c(18, 17, 2) + c(29, 14, 2) + c(31, 24, 2) + c(22, 25, 2) + l("M13 42h22"),
    growth_day_4h: r(5, 13, 34, 22, 5) + r(40, 20, 4, 8, 1.500) + r(9, 17, 6, 14, 1.500, B) + r(16.300, 17, 6, 14, 1.500, B) + r(23.600, 17, 6, 14, 1.500, B) + r(30.900, 17, 4.500, 14, 1.500, B),
    growth_evening: f("M29 6a18 18 0 1 0 13 26A15 15 0 0 1 29 6z") + star(36, 15, 6.500) + c(29, 24, 1.800, B),
    growth_weekend: r(4, 13, 19, 25, 4) + r(25, 13, 19, 25, 4, B) + l("M9 9v6M18 9v6M30 9v6M39 9v6") + l("M9 27l3.500 3.500 6-7M30 27l3.500 3.500 6-7", N, 2.800),
    activity_cards_30: `<g transform="rotate(12 30 26)">${r(20, 11, 20, 28, 3, B)}</g><g transform="rotate(-8 19 25)">${r(9, 10, 20, 28, 3)}${t("A", 19, 30, 17)}</g>`,
    activity_cards_200: r(18, 6, 24, 17, 3, B) + r(13, 14, 24, 17, 3) + r(12, 13, 26, 3, 1.500, N) + r(7, 23, 26, 19, 3) + l("M11 20.500h24", N, 2.500) + t("A", 20, 38, 14),
    activity_known_50: f("M24 5a13 13 0 0 0-8 23c2 2 2.500 3 2.500 5h11c0-2 .500-3 2.500-5a13 13 0 0 0-8-23z") + r(18.500, 35, 11, 3.500, 1.500, B) + r(20.500, 40, 7, 3, 1.500, B) + l("M19 18l4 4 7-7", N, 3),
    activity_solo_10: f("M15 14h18c7 0 11 10 11 18 0 6-6 7-9 2l-2-3H15l-2 3c-3 5-9 4-9-2 0-8 4-18 11-18z") + l("M15 19v7M11.500 22.500h7", N, 2.800) + c(31, 20, 2.200, B) + c(35, 24, 2.200, B),
    activity_perfect: r(10, 6, 28, 36, 4) + t("100", 24, 25, 13.500) + l("M15 30h18M17 35h14", B, 2.800),
    activity_battle: l("M9 8l22 24M39 8 17 32", W, 4) + l("M27 36l8-8M21 36l-8-8", B, 3.500) + l("M33 34l6 6M15 34l-6 6", W, 4),
    activity_win: c(24, 19, 13, B) + c(24, 19, 9) + t("1", 24, 24.500, 15) + f("M15 30l-3 13 7-3 4 4 2-11zM33 30l3 13-7-3-4 4-2-11z"),
    activity_win_10: trophy + star(24, 18, 6.500),
    activity_cloze: l("M7 14h10M37 14h4M7 34h18") + `<rect x="21" y="9" width="13" height="10" rx="2" fill="none" stroke="${B}" stroke-width="2.500"/>` + l("M7 24h4M31 24h10") + r(15, 19, 12, 10, 2, B),
    activity_cloze_10: f("M8 16h9c-2-6 9-6 7 0h9v9c6-2 6 9 0 7v9H8v-9c5 1.500 5-8 0-7z") + r(34, 6, 8, 8, 2, B),
    activity_group: c(12, 17, 5.500, B) + c(36, 17, 5.500, B) + f("M3 37c0-8 4-12 9-12s9 4 9 12zM27 37c0-8 4-12 9-12s9 4 9 12z", B) + c(24, 15, 7) + `<path d="M12 41c0-10 5-15 12-15s12 5 12 15z" fill="${W}" stroke="${N}" stroke-width="2"/>`,
    activity_post: f("M10 20h8l16-10v28L18 28h-8a3 3 0 0 1-3-3v-2a3 3 0 0 1 3-3z") + l("M39 19c2 3 2 7 0 10", B) + f("M12 30h7l3 10h-6z", B),
    activity_comment_10: f("M8 8h26a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H19l-9 8v-8H8a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4z") + f("M42 18c2 .500 3 2 3 4v12c0 2-2 4-4 4v6l-7-6H24l5-4h7a6 6 0 0 0 6-6z", B) + f("M21 26c-9-6-7-12-3.500-12 2 0 3 1.500 3.500 2.500.500-1 1.500-2.500 3.500-2.500 3.500 0 5.500 6-3.500 12z", B)
  };

  /* 이름을 모르는 업적이 나중에 추가되어도 조건에 맞는 그림이 나옵니다. */
  const byCondition = {
    attendance_streak: calendar, attendance_total: stamp, total_study_hours: watch,
    subject_hours: () => book, weekly_goals: () => target, battle_wins: () => trophy, completed_sessions: () => icons.fun_sessions_10
  };
  const byCategory = { attendance: icons.attendance_first, subject: book, fun: flag, growth: icons.fun_consistent, activity: icons.activity_cards_30 };

  window.GStudyAchievementIcons = {
    svg(definition) {
      const n = Number(definition.threshold_value) || "";
      const art = icons[definition.code] || byCondition[definition.condition_type]?.(n) || byCategory[definition.category] || medal;
      return `<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">${art}</svg>`;
    }
  };
})();
