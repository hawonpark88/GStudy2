/* 데일리 퀘스트. 메인페이지와 업적 페이지가 같은 모양으로 보여 줍니다. 완료 확인과 XP 지급은 서버가 합니다. */
(() => {
  const root = new URL(".", document.currentScript.src);
  const PAGES = { attendance: "attendance.html", total: "timer/timer.html", longest: "timer/timer.html", subjects: "timer/timer.html",
    games: "word-game.html#cards", answers: "word-game.html#cards", decks: "flashcards.html#new", cloze: "cloze.html#new" };
  const style = document.createElement("style");
  style.textContent = `
.quests{display:grid;gap:9px}
.quest{display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:4px 10px;align-items:center;padding:11px 12px;border:2px solid #e1e8f2;border-radius:14px;background:white;color:#182840;text-decoration:none;text-align:left}
a.quest:hover{border-color:#b9d9f6;background:#f8fcff}
.quest.done{background:#eefaf3;border-color:#bfe6cf}
.quest-check{grid-row:1/3;width:26px;height:26px;border-radius:50%;border:2px solid #cbd8e8;display:grid;place-items:center;color:white}
.quest-check svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;visibility:hidden}
.quest.done .quest-check{background:#2f9e66;border-color:#2f9e66}
.quest.done .quest-check svg{visibility:visible}
.quest strong{font-size:14px;line-height:1.4;word-break:keep-all}
.quest-xp{font-size:12px;font-weight:800;color:#8a5a10;background:#fff0d0;border-radius:20px;padding:4px 9px;white-space:nowrap}
.quest.done .quest-xp{background:#d5f1e1;color:#1c7a4b}
.quest-bar{height:8px;border-radius:8px;background:#e8eef6;overflow:hidden}
.quest-bar i{display:block;height:100%;border-radius:8px;background:#1d8fe8}
.quest.done .quest-bar i{background:#2f9e66}
.quest-count{font-size:12px;color:#60718a;text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.quest-streak{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:2px 2px 0;font-size:13px;color:#60718a}
.quest-streak b{color:#182840}
.quest-line{display:grid;gap:5px}
.quest-swap{justify-self:end;font:inherit;font-size:13px;font-weight:700;min-height:36px;margin:0;padding:6px 13px;border:0;border-radius:10px;background:#e9f0f9;color:#24507d;cursor:pointer}
.quest-swap:disabled{opacity:.5}`;
  document.head.append(style);

  let db = null, swapping = false;
  const make = (tag, className, ...children) => { const node = document.createElement(tag); if (className) node.className = className; node.append(...children); return node; };
  function amount(metric, value) {
    if (["total", "longest"].includes(metric)) return Math.floor(value / 60) + "분";
    return value + ({ subjects: "과목", games: "판", answers: "문제", attendance: "번" }[metric] || "개");
  }
  function toggle(redraw, count) {
    const button = make("button", "quest-swap", swapping ? "그만두기" : `퀘스트 바꾸기 ${count}장`);
    button.type = "button";
    button.addEventListener("click", () => { swapping = !swapping; redraw(); });
    return button;
  }
  window.GStudyQuests = {
    today: () => new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10),
    async fetch(client) {
      db = client;
      const { data, error } = await db.rpc("my_daily_quests");
      if (error) throw error;
      return data;
    },
    render(box, data) {
      // 어제 적어 둔 내용이면 새 퀘스트가 올 때까지 기다립니다.
      if (data.day !== this.today()) return false;
      const done = data.items.filter(item => item.done).length;
      box.className = "quests";
      box.replaceChildren(...data.items.map(item => {
        const value = item.done ? Number(item.goal) : Math.min(Number(item.value), Number(item.goal));
        const check = make("span", "quest-check"), bar = make("i");
        check.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 13l5 5 9-11"/></svg>';
        bar.style.width = value / item.goal * 100 + "%";
        const row = make(item.done ? "div" : "a", "quest" + (item.done ? " done" : ""), check, make("strong", "", item.title),
          make("span", "quest-xp", item.done ? `+${item.xp} XP 받음` : item.xp + " XP"), make("span", "quest-bar", bar),
          make("span", "quest-count", item.done ? "완료" : `${amount(item.metric, value)} / ${amount(item.metric, Number(item.goal))}`));
        if (item.done) return row;
        row.href = new URL(PAGES[item.metric], root).href;
        if (!swapping || !data.swaps) return row;
        // 상점에서 산 '퀘스트 바꾸기'로 이 퀘스트를 다른 것으로 바꿉니다.
        const button = make("button", "quest-swap", "이걸 바꾸기");
        button.type = "button";
        button.addEventListener("click", async () => {
          button.disabled = true;
          const { data: next, error } = await db.rpc("swap_quest", { p_slot: item.slot });
          if (error) { button.disabled = false; alert(error.message); return; }
          swapping = false;
          window.GStudyCache?.forget("quests", "achievements");
          this.render(box, next);
        });
        return make("div", "quest-line", row, button);
      }), make("div", "quest-streak", make("span", "", "연속 달성 ", make("b", "", data.streak + "일"), ` · 최고 ${data.best}일`),
        make("span", "", done === data.items.length ? "오늘 퀘스트 모두 완료!" : `${Math.max(1, Math.ceil(data.resets_in / 3600))}시간 뒤 새 퀘스트`)),
        ...(data.swaps > 0 && done < data.items.length ? [toggle(() => this.render(box, data), data.swaps)] : []));
      return true;
    }
  };
})();
