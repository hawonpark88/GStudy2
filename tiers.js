/* 랭킹과 프로필이 같은 XP 기준과 장식을 사용합니다. */
(() => {
  const tiers = [
    {name:"LEGEND",ko:"레전드",min:220000,bg:"#fff0bb",ink:"#805400",dark:"#9d5807",mid:"#ffc544",light:"#fff4a4"},
    {name:"OBSIDIAN",ko:"옵시디언",min:160000,bg:"#e9ddf5",ink:"#291039",dark:"#261831",mid:"#76509e",light:"#c7a6ed"},
    {name:"DIAMOND",ko:"다이아몬드",min:120000,bg:"#d9f5ff",ink:"#176080",dark:"#177caa",mid:"#48c9eb",light:"#c1faff"},
    {name:"SAPPHIRE",ko:"사파이어",min:85000,bg:"#dce7ff",ink:"#244fa3",dark:"#163a8d",mid:"#3375e4",light:"#9ec9ff"},
    {name:"EMERALD",ko:"에메랄드",min:60000,bg:"#d4f4e4",ink:"#176a49",dark:"#14613e",mid:"#25b865",light:"#a6f4b3"},
    {name:"RUBY",ko:"루비",min:40000,bg:"#ffe0e6",ink:"#a62242",dark:"#8b1331",mid:"#e53f60",light:"#ffacbc"},
    {name:"PLATINUM",ko:"플래티넘",min:25000,bg:"#e0eef0",ink:"#34616b",dark:"#527880",mid:"#a4c5ce",light:"#ecffff"},
    {name:"GOLD",ko:"골드",min:15000,bg:"#fff0c8",ink:"#805b15",dark:"#a0650a",mid:"#e9ad32",light:"#fff0a0"},
    {name:"SILVER",ko:"실버",min:8000,bg:"#e5eaf0",ink:"#495968",dark:"#657282",mid:"#aebbc8",light:"#f1f7ff"},
    {name:"BRONZE",ko:"브론즈",min:3000,bg:"#f6dfcb",ink:"#854b25",dark:"#814822",mid:"#c98450",light:"#ffd0a1"},
    {name:"IRON",ko:"아이언",min:0,bg:"#e6e8eb",ink:"#48515d",dark:"#363e48",mid:"#687583",light:"#b6c0ca"}
  ];
  function tierFor(xp) {
    return tiers.find(tier => xp >= tier.min) || tiers[tiers.length - 1];
  }
  function decorate(element, tier) {
    for (const key of ["bg","ink","dark","mid","light"])
      element.style.setProperty("--tier-" + key, tier[key]);
  }
  let serial = 0;
  function medal(tier) {
    const el = document.createElement("span");
    el.className = "tier-medal";
    el.setAttribute("role","img");
    el.setAttribute("aria-label",tier.name + " · " + tier.ko);
    decorate(el,tier);
    const id = "medal-metal-" + (++serial);
    const leaves = Array.from({length:5}, (_,i) => {
      const y = 60 + i * 5;
      const x = 18 + i * 2;
      return `<ellipse cx="${x}" cy="${y}" rx="2.2" ry="5" transform="rotate(-38 ${x} ${y})"/><ellipse cx="${100-x}" cy="${y}" rx="2.2" ry="5" transform="rotate(38 ${100-x} ${y})"/>`;
    }).join("");
    el.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
        <stop stop-color="var(--tier-light)"/><stop offset=".32" stop-color="var(--tier-mid)"/>
        <stop offset=".55" stop-color="var(--tier-light)"/><stop offset="1" stop-color="var(--tier-dark)"/>
      </linearGradient></defs>
      <circle cx="50" cy="50" r="48" fill="url(#${id})" stroke="var(--tier-dark)" stroke-width="2"/>
      <circle cx="50" cy="50" r="43" fill="none" stroke="var(--tier-dark)" stroke-width="1.4"/>
      <circle cx="50" cy="50" r="39" fill="var(--tier-dark)" stroke="var(--tier-light)" stroke-width="1.5"/>
      <circle cx="50" cy="50" r="34" fill="url(#${id})" opacity=".45"/>
      <g fill="var(--tier-dark)">${leaves}</g>
      <path d="M43 13l7 3 7-3v6l-7 3-7-3z M43 82l7 3 7-3v5l-7 3-7-3z" fill="var(--tier-light)" stroke="var(--tier-dark)" stroke-width="1"/>
    </svg><span class="medal-mark" aria-hidden="true"></span>`;
    return el;
  }
  async function fetchXp(db, userId) {
    let total = 0;
    for (let offset = 0; ; offset += 1000) {
      const {data,error} = await db.from("xp_ledger").select("amount")
        .eq("user_id",userId).order("amount").range(offset,offset+999);
      if (error) throw error;
      for (const row of data || []) total += Number(row.amount || 0);
      if (!data || data.length < 1000) return {total:Math.max(0,total),hasRows:offset > 0 || Boolean(data?.length)};
    }
  }
  window.GStudyTiers = {tiers,tierFor,decorate,medal,fetchXp};
})();
