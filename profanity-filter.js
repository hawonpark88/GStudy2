/* 욕설 검사(화면용). 단어 목록은 DB의 profanity_words / profanity_exceptions, 앞뒤 말을 보는 규칙은 gs_profanity_patterns()에서 가져오며,
   같은 규칙을 서버의 contains_profanity()가 등록 직전에 다시 검사합니다. */
(() => {
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const JUNG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
  const JONG = "ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ";
  const collapse = text => text.replace(/(.)\1+/gu, "$1");
  const jamo = text => text.normalize("NFD").replace(/[\u1100-\u11C2]/g, char => {
    const code = char.charCodeAt(0);
    return code < 0x1161 ? CHO[code - 0x1100] : code < 0x11A8 ? JUNG[code - 0x1161] : JONG[code - 0x11A8];
  });
  const hangul = /^[가-힣]+$/, latin = /^[a-z]+$/;

  function prepare(rules) {
    const contains = rules.words.filter(w => w.kind === "contains").map(w => w.word);
    return {
      all: new Set(rules.words.map(w => w.word)),
      exact: new Set(rules.words.filter(w => w.kind === "exact").map(w => w.word)),
      contains,
      jamo: contains.filter(w => hangul.test(w)).map(jamo),
      patterns: Object.fromEntries(["join", "clear", "bad"].map(name => [name, (rules.patterns?.[name] || []).map(x => new RegExp(x, "gu"))])),
      exceptions: [...rules.exceptions].sort((a, b) => b.length - a.length)
    };
  }
  function badToken(token, r) {
    if (r.exact.has(token)) return true;
    for (let v of [token, collapse(token), collapse(token.replace(/[ㄱ-ㅎㅏ-ㅣ]/g, ""))]) {
      for (const word of r.exceptions) v = v.replaceAll(word, " ");
      if (r.contains.some(w => v.includes(w) || (latin.test(w) && v.includes(collapse(w))))) return true;
    }
    const j = jamo(token);
    if (/[ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅛㅣ]/.test(token))
      return r.jamo.some(w => collapse(j).includes(collapse(w)));
    const k = j.replace(/([ㅏ-ㅣ])(ㅇ\1)+/g, "$1");
    return k !== j && r.jamo.some(w => k.includes(w) && !j.includes(w));
  }
  /* '새끼 고양이'는 두고 '장애인 새끼'는 막는 것처럼 앞뒤 말까지 보아야 하는 표현입니다. */
  function badPhrase(text, { join, clear, bad }) {
    let v = ` ${text.split(/\s+/).map(word => word.replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-z]/g, "")).filter(Boolean).join(" ")} `;
    for (const x of join) v = v.replace(x, "새끼");
    for (const x of clear) v = v.replace(x, " ");
    return bad.some(x => v.search(x) >= 0);
  }
  function check(text, r) {
    if (badPhrase(String(text ?? "").normalize("NFC").toLowerCase(), r.patterns)) return true;
    let prev = "", run = "";
    for (const raw of String(text ?? "").normalize("NFC").toLowerCase().split(/\s+/)) {
      const token = raw.replace(/[0-9]시발(?!놈|년|새)/g, "").replace(/[^가-힣ㄱ-ㅎㅏ-ㅣa-z]/g, "");
      if (!token) continue;
      if (badToken(token, r)) return true;
      if (collapse(token).length === 1) {
        run += token;
        if (run.length > 1 && badToken(run, r)) return true;
      } else run = "";
      if (prev && (prev.length === 1 || token.length === 1) && r.all.has(prev + token)) return true;
      prev = token;
    }
    return false;
  }
  const api = { prepare, check };
  if (typeof window !== "undefined") window.GStudyProfanity = api;
  else globalThis.GStudyProfanity = api;
})();
