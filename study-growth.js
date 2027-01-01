/* 공부 기록 화면의 주간 목표와 성장 기록입니다. db, $, duration은 study-records.js의 것을 씁니다. */
const dayText = value => value.slice(5).replace("-", "/").replace(/\b0/g, "");
const make = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
let growth = null;

function goalBar(label, value, goal, text) {
  const row = make("div", "goal-row"), head = make("div", "goal-head"), track = make("div", "goal-track"), fill = make("i");
  head.append(make("span", "", label), make("strong", "", text));
  fill.style.width = Math.min(100, value / goal * 100) + "%";
  track.append(fill);
  row.append(head, track);
  return row;
}
function renderGoal() {
  const { goal, weeks } = growth, now = weeks.at(-1), bars = $("goalBars");
  bars.replaceChildren();
  $("goalCount").hidden = !growth.goal_weeks;
  $("goalCount").textContent = "지금까지 주간 목표를 " + growth.goal_weeks + "번 달성했어요.";
  $("goalEdit").hidden = !goal;
  $("goalClear").hidden = !goal;
  $("goalForm").hidden = !!goal;
  $("goalHours").value = goal ? Math.round(goal.minutes / 60) : 10;
  $("goalDays").value = goal ? goal.days : 5;
  if (!goal) {
    $("goalText").textContent = "일주일 동안 공부할 시간과 날을 정해 보세요. 달성하면 업적과 XP를 받아요.";
    return;
  }
  const left = goal.minutes * 60 - now.seconds, daysLeft = goal.days - now.days;
  $("goalText").textContent = left <= 0 && daysLeft <= 0 ? "이번 주 목표를 달성했어요!"
    : "목표까지 " + [left > 0 && duration(Math.ceil(left / 60) * 60), daysLeft > 0 && daysLeft + "일"].filter(Boolean).join(", ") + " 남았어요.";
  bars.append(goalBar("공부 시간", now.seconds, goal.minutes * 60, duration(now.seconds) + " / " + duration(goal.minutes * 60)));
  if (goal.days) bars.append(goalBar("공부한 날", now.days, goal.days, now.days + "일 / " + goal.days + "일"));
}
function renderGrowth() {
  const { weeks, best_day: day, best_week: week, longest } = growth, now = weeks.at(-1), last = weeks.at(-2);
  if (!day) { $("growthText").textContent = "공부를 한 번 마치면 여기에 나의 기록이 쌓여요."; $("growthBody").hidden = true; return; }
  const gap = now.seconds - last.seconds;
  $("growthText").textContent = !last.seconds ? "이번 주에 " + duration(now.seconds) + " 공부했어요."
    : gap > 0 ? "지난주 전체보다 " + duration(gap) + " 더 공부했어요."
    : gap === 0 ? "지난주와 똑같이 공부했어요."
    : "지난주 기록까지 " + duration(-gap) + " 남았어요.";
  $("records").replaceChildren(...[
    ["전체 공부 시간", duration(growth.total_seconds), "공부한 날 " + growth.study_days + "일"],
    ["하루 최고 기록", duration(day.seconds), dayText(day.date)],
    ["한 번에 가장 오래", duration(longest.seconds), dayText(longest.date) + " · " + longest.subject],
    ["최고의 한 주", duration(week.seconds), dayText(week.start) + " 시작한 주"]
  ].map(([label, value, note]) => {
    const box = make("div");
    box.append(make("span", "", label), make("strong", "", value), make("span", "", note));
    return box;
  }));
  const max = Math.max(...weeks.map(item => item.seconds), 1);
  $("weeks").replaceChildren(...weeks.map((item, index) => {
    const row = make("div", "week-row"), track = make("div", "goal-track"), fill = make("i");
    fill.style.width = item.seconds / max * 100 + "%";
    track.append(fill);
    row.append(make("span", "", index === 7 ? "이번 주" : dayText(item.start) + "~"), track,
      make("strong", "", duration(item.seconds)), ...(item.reached ? [make("em", "", "목표 달성")] : []));
    return row;
  }));
  $("growthBody").hidden = false;
}
async function loadGrowth() {
  try {
    await GStudyCache.load("growth", user.id, async () => {
      const { data, error } = await db.rpc("my_growth");
      if (error) throw error;
      return data;
    }, data => {
      growth = data;
      renderGoal();
      renderGrowth();
    });
  } catch (error) {
    console.error(error);
    const text = error.code === "PGRST202" ? "이 기능은 아직 준비 중이에요." : "불러오지 못했습니다. 새로고침해 주세요.";
    $("goalText").textContent = $("growthText").textContent = text;
  }
}
async function saveGoal(minutes, days) {
  const buttons = $("goalForm").querySelectorAll("button");
  buttons.forEach(button => { button.disabled = true; });
  const { error } = await db.rpc("set_weekly_goal", { p_minutes: minutes, p_days: days });
  buttons.forEach(button => { button.disabled = false; });
  if (error) { console.error(error); $("goalText").textContent = "목표를 저장하지 못했습니다. " + error.message; return; }
  GStudyCache.forget("growth", "achievements", "ranking");
  await loadGrowth();
}
$("goalForm").addEventListener("submit", event => {
  event.preventDefault();
  saveGoal(Number($("goalHours").value) * 60, Number($("goalDays").value));
});
$("goalClear").addEventListener("click", () => { if (confirm("주간 목표를 없앨까요? 지금까지 달성한 기록은 남아요.")) saveGoal(0, 0); });
$("goalEdit").addEventListener("click", () => { $("goalForm").hidden = !$("goalForm").hidden; });
