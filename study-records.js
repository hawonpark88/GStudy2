const db = window.supabase.createClient(
  "https://qhlrfjngxxqkiaywdyco.supabase.co",
  "sb_publishable_hEE2tteHoPQc6WPxTigT2A_Y1tmeS0h"
);
const $ = id => document.getElementById(id);
const DAY = 86400000;
const SEOUL = 9 * 3600000;
const today = Math.floor((Date.now() + SEOUL) / DAY);
let mode = "week";
let offset = 0;
let user = null;
let request = 0;
let daily = new Map();
let selected = today;

function dayDate(day) { return new Date(day * DAY); }
function dateLabel(day) {
  const d = dayDate(day);
  return (d.getUTCMonth() + 1) + "/" + d.getUTCDate();
}
function period() {
  const d = dayDate(today);
  if (mode === "week") {
    const monday = today - (d.getUTCDay() + 6) % 7;
    return [monday + offset * 7, monday + (offset + 1) * 7];
  }
  return [
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset, 1) / DAY,
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + offset + 1, 1) / DAY
  ];
}
function duration(seconds) {
  const minutes = Math.floor(seconds / 60);
  if (seconds > 0 && minutes === 0) return Math.floor(seconds) + "초";
  const hours = Math.floor(minutes / 60);
  return hours ? hours + "시간 " + (minutes % 60) + "분" : minutes + "분";
}
function secondsFor(day) {
  return [...(daily.get(day) || new Map()).values()].reduce((a,b) => a+b, 0);
}
function addRecord(record, startDay, endDay) {
  const start = Date.parse(record.started_at);
  const end = Date.parse(record.ended_at);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return;
  const first = Math.max(startDay, Math.floor((start + SEOUL) / DAY));
  for (let day = first; day < endDay && day * DAY - SEOUL < end; day++) {
    const from = Math.max(start, day * DAY - SEOUL);
    const to = Math.min(end, (day + 1) * DAY - SEOUL);
    if (to <= from) continue;
    if (!daily.has(day)) daily.set(day, new Map());
    const subjects = daily.get(day);
    const subject = record.subject || "기타";
    subjects.set(subject, (subjects.get(subject) || 0) + (to - from) / 1000);
  }
}
function subjectRow(subject, seconds) {
  const row = document.createElement("div");
  row.className = "subject-row";
  const name = document.createElement("span");
  name.textContent = subject;
  const time = document.createElement("strong");
  time.textContent = duration(seconds);
  row.append(name, time);
  return row;
}
function renderDetail() {
  const detail = $("detail");
  detail.hidden = false;
  detail.replaceChildren();
  const title = document.createElement("strong");
  title.textContent = dateLabel(selected) + " 기록";
  detail.append(title);
  const subjects = daily.get(selected);
  if (!subjects?.size) {
    const line = document.createElement("div");
    line.textContent = "공부 기록이 없습니다.";
    detail.append(line);
  } else {
    for (const [subject, seconds] of subjects) {
      detail.append(subjectRow(subject, seconds));
    }
  }
  $("bars").querySelectorAll("button").forEach(button =>
    button.setAttribute("aria-pressed", String(Number(button.dataset.day) === selected))
  );
}
function render(start, end) {
  let total = 0, activeDays = 0;
  const subjects = new Map();
  const values = [];
  for (let day = start; day < end; day++) {
    const seconds = secondsFor(day);
    values.push(seconds);
    total += seconds;
    if (seconds > 0) activeDays++;
    for (const [subject, value] of daily.get(day) || []) {
      subjects.set(subject, (subjects.get(subject) || 0) + value);
    }
  }
  $("total").textContent = duration(total);
  $("days").textContent = activeDays + "일";
  $("average").textContent = duration(total / Math.max(1, Math.min(end, today + 1) - start));
  $("status").textContent = total ? "막대를 누르면 그날의 기록이 보여요." : "이 기간에는 공부 기록이 없어요.";
  $("plot").hidden = false;
  const max = Math.max(1800, Math.ceil(Math.max(...values) / 1800) * 1800);
  $("axis").replaceChildren();
  for (let i = 4; i >= 0; i--) {
    const label = document.createElement("span");
    label.textContent = i === 0 ? "0" : (max * i / 4 / 60).toLocaleString("ko-KR") + "분";
    $("axis").append(label);
  }
  const bars = $("bars");
  bars.replaceChildren();
  bars.classList.toggle("monthly", mode === "month");
  values.forEach((seconds, index) => {
    const day = start + index;
    const button = document.createElement("button");
    button.className = "bar-button";
    button.dataset.day = day;
    button.setAttribute("aria-label", dateLabel(day) + " " + duration(seconds));
    const track = document.createElement("span");
    track.className = "bar-track";
    const fill = document.createElement("span");
    fill.className = "bar-fill";
    fill.style.height = (seconds / max * 100) + "%";
    track.append(fill);
    const label = document.createElement("span");
    label.className = "bar-label";
    label.textContent = mode === "week"
      ? ["월","화","수","목","금","토","일"][index]
      : String(dayDate(day).getUTCDate());
    button.append(track, label);
    button.addEventListener("click", () => { selected = day; renderDetail(); });
    bars.append(button);
  });
  selected = Math.max(start, Math.min(selected, end - 1));
  renderDetail();
  const container = $("subjects");
  container.replaceChildren();
  if (!subjects.size) { container.textContent = "과목별 기록이 없습니다."; return; }
  for (const [subject, seconds] of [...subjects].sort((a,b) => b[1]-a[1])) {
    container.append(subjectRow(subject, seconds));
  }
}
async function load() {
  const token = ++request;
  const [start, end] = period();
  $("periodTitle").textContent = mode === "week"
    ? dateLabel(start) + " – " + dateLabel(end - 1)
    : dayDate(start).getUTCFullYear() + "년 " + (dayDate(start).getUTCMonth() + 1) + "월";
  $("next").disabled = offset === 0;
  $("week").setAttribute("aria-pressed", String(mode === "week"));
  $("month").setAttribute("aria-pressed", String(mode === "month"));
  $("plot").hidden = true;
  $("detail").hidden = true;
  $("status").textContent = "불러오는 중...";
  for (const id of ["total","days","average"]) $(id).textContent = "—";
  $("subjects").textContent = "불러오는 중...";
  if (!user) return;
  daily = new Map();
  try {
    const from = new Date(start * DAY - SEOUL).toISOString();
    const to = new Date(end * DAY - SEOUL).toISOString();
    const show = rows => {
      if (token !== request) return;
      daily = new Map();
      for (const record of rows) addRecord(record, start, end);
      render(start, end);
    };
    const fetchRows = async () => {
      const rows = [];
      for (let page = 0; ; page += 1000) {
        const { data, error } = await db.from("study_sessions")
          .select("id, subject, started_at, ended_at")
          .eq("user_id", user.id).not("ended_at", "is", null)
          .lt("started_at", to).gt("ended_at", from)
          .order("started_at").order("id").range(page, page + 999);
        if (error) throw error;
        rows.push(...data || []);
        if (!data || data.length < 1000) return rows;
      }
    };
    // 이번 주와 이번 달은 지난번 내용을 먼저 보여 줍니다.
    if (offset === 0) await GStudyCache.load("records-" + mode, user.id, fetchRows, show);
    else show(await fetchRows());
  } catch (error) {
    if (token !== request) return;
    console.error(error);
    $("status").textContent = "공부 기록을 불러오지 못했습니다. 기간을 다시 선택해 주세요.";
    $("subjects").textContent = "조회 실패";
  }
}
$("week").addEventListener("click", () => { mode = "week"; offset = 0; selected = today; load(); });
$("month").addEventListener("click", () => { mode = "month"; offset = 0; selected = today; load(); });
$("prev").addEventListener("click", () => { offset--; selected = period()[0]; load(); });
$("next").addEventListener("click", () => { if (offset < 0) offset++; selected = period()[0]; load(); });
// 공부 시간 / 주간 목표 / 성장 기록 바꿔 보기
function showView(name) {
  document.querySelectorAll("[data-panel]").forEach(panel => { panel.hidden = panel.dataset.panel !== name; });
  document.querySelectorAll("[data-view]").forEach(button =>
    button.setAttribute("aria-pressed", String(button.dataset.view === name)));
  window.scrollTo(0, 0);
}
const viewOf = () => ["goal", "growth"].find(name => location.hash === "#" + name) || "time";
document.querySelectorAll("[data-view]").forEach(button =>
  button.addEventListener("click", () => showView(button.dataset.view)));
window.addEventListener("hashchange", () => showView(viewOf()));
showView(viewOf());
async function initialize() {
  try {
    const { data, error } = await db.auth.getSession();
    if (error) throw error;
    if (!data.session) { GStudyNavigation.requireLogin(); return; }
    user = data.session.user;
    loadGrowth();
    await load();
  } catch (error) {
    console.error(error);
    $("status").textContent = "로그인 상태를 확인하지 못했습니다.";
  }
}
window.addEventListener("DOMContentLoaded", initialize);
