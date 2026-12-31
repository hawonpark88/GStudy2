/* 이용약관과 개인정보 처리방침에 나오는 운영자 정보입니다. 아래 두 줄만 채우면 모든 곳에 표시됩니다.
   개인정보 보호법에 따라 공개해야 하는 정보이니, 사이트에 올리기 전에 꼭 채워 주세요. */
const OPERATOR = {
  name: "GStudy 운영팀",   // 운영하는 곳의 이름. 실명 대신 담당 부서 이름을 적었습니다.
  email: ""    // 문의를 받을 이메일. 예: "help@example.com"
};
document.querySelectorAll("[data-operator]").forEach(node => {
  const value = OPERATOR[node.dataset.operator];
  node.textContent = value || "(준비 중)";
  if (value && node.dataset.operator === "email") { node.replaceChildren(Object.assign(document.createElement("a"), { href: "mailto:" + value, textContent: value })); }
});
