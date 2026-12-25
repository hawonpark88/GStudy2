
const SUPABASE_URL = "https://qhlrfjngxxqkiaywdyco.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_hEE2tteHoPQc6WPxTigT2A_Y1tmeS0h";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const $ = (id) => document.getElementById(id);

let user = null;
let activeSession = null;
let records = [];      // 저장한 공부 기록 (누적 시간과 달력에 들어갑니다)
let unsaved = [];      // 일시정지했지만 아직 저장하지 않은 시간
let leaving = false;   // 안내 창에서 나가기를 골랐을 때
let ticker = null;
let busy = false;

let selectedDate = dateKey(new Date());
let calendarMonth = new Date();

function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatTime(seconds) {
  const tenths = Math.floor(Math.max(0, seconds) * 10);
  const hours = Math.floor(tenths / 36000);
  const minutes = Math.floor((tenths % 36000) / 600);
  const secs = Math.floor((tenths % 600) / 10);
  const decimal = tenths % 10;

  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(secs).padStart(2, "0")
  ].join(":") + "." + decimal;
}

// 진행 중인 공부는 이 기기에서 시작한 때(clientStart)부터 잽니다. 기기와 서버의 시계가 달라도 맞습니다.
function elapsedSeconds(record) {
  const start = record.clientStart ?? new Date(record.started_at).getTime();
  const end = record.ended_at
    ? new Date(record.ended_at).getTime()
    : Date.now();

  return Math.max(0, (end - start) / 1000);
}

function readableTime(seconds) {
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);

  if (!hours && !minutes) return `${total}초`;

  return [hours && `${hours}시간`, minutes && `${minutes}분`]
    .filter(Boolean).join(" ");
}

function hasUnsaved() {
  return Boolean(activeSession) || unsaved.length > 0;
}

function unsavedSeconds() {
  return [...unsaved, ...(activeSession ? [activeSession] : [])]
    .reduce((sum, record) => sum + elapsedSeconds(record), 0);
}

function getSelectedSubject() {
  return $("subject").value.trim();
}

function showMessage(text) {
  $("message").textContent = text;
}

function setButtons() {
  const running = Boolean(activeSession);
  const subject = getSelectedSubject();
  const locked = busy || hasUnsaved();

  $("start").textContent = unsaved.length ? "계속하기" : "시작";
  $("start").disabled = busy || running || !user || !subject;
  $("pause").disabled = busy || !running;
  $("save").disabled = busy || !hasUnsaved();
  $("reset").disabled = busy || !hasUnsaved();
  $("subject").disabled = locked;

  document.querySelectorAll(".subject-chip").forEach((button) => {
    button.disabled = locked;
  });
}

// ==========================================
// 타이머 표시 (저장하기 전의 시간만 보여 줍니다)
// ==========================================

function updateTimer() {
  const subject = getSelectedSubject();

  $("timer").textContent = formatTime(unsavedSeconds());

  $("timerStatus").textContent = activeSession
    ? `${subject} 공부 중`
    : unsaved.length
      ? `${subject} 일시정지 · 아직 저장하지 않았어요`
      : subject
        ? `${subject} 공부를 시작해 보세요.`
        : "과목을 선택하고 시작해 보세요.";
}

function startTicker() {
  stopTicker();

  ticker = setInterval(updateTimer, 100);
}

function stopTicker() {
  if (ticker) {
    clearInterval(ticker);
    ticker = null;
  }
}

// ==========================================
// 데이터 불러오기
// ==========================================

async function fetchRecords() {
  const { data, error } = await db
    .from("study_sessions")
    .select("subject, started_at, ended_at")
    .eq("user_id", user.id)
    .not("ended_at", "is", null)
    .order("started_at", { ascending: true });

  if (error) throw error;

  return data || [];
}

function showRecords(list) {
  records = list;
  renderStats();
  renderCalendar();
}

// 서버에 요청하고 결과(진행 중인 공부, 저장하지 않은 시간)를 한 번에 받습니다.
// seconds는 버튼을 누른 순간까지의 시간이라서, 요청이 늦게 도착해도 공부 시간이 늘어나지 않습니다.
async function syncTimer(action, seconds = null) {
  const { data, error } = await db.rpc("timer_sync", {
    p_action: action,
    p_seconds: seconds
  });

  if (error) throw error;

  return data;
}

function applyTimer(state) {
  unsaved = state.unsaved;
  activeSession = state.active && {
    ...state.active,
    clientStart: Date.now() -
      (new Date(state.now) - new Date(state.active.started_at))
  };

  if (hasUnsaved()) {
    $("subject").value = (activeSession || unsaved.at(-1)).subject;
  }

  if (activeSession) startTicker();
  else stopTicker();
}

// ==========================================
// 공부 시작
// ==========================================

async function startTimer() {
  if (busy || activeSession) return;

  const subject = getSelectedSubject();

  if (!user) {
    showMessage("먼저 로그인해 주세요.");
    return;
  }

  if (!subject) {
    showMessage("공부할 과목을 입력해 주세요.");
    $("subject").focus();
    return;
  }

  const start = new Date();

  // 누르는 즉시 시간이 흐르고, 서버 저장은 뒤에서 진행합니다.
  busy = true;
  activeSession = {
    subject,
    started_at: start.toISOString(),
    clientStart: start.getTime()
  };
  startTicker();
  updateTimer();
  setButtons();

  try {

    const { data, error } = await db
      .from("study_sessions")
      .insert({
        user_id: user.id,
        subject,
        started_at: start.toISOString(),
        duration_seconds: 0
      })
      .select()
      .single();

    if (error) throw error;

    activeSession = { ...data, clientStart: start.getTime() };

    showMessage(`${subject} 공부를 시작했습니다!`);

  } catch (error) {
    activeSession = null;
    stopTicker();
    showMessage("시작 실패: " + error.message);

  } finally {
    busy = false;
    setButtons();
    updateTimer();
  }
}

// ==========================================
// 일시정지 · 기록 저장하기 · 초기화
// ==========================================

// 누르는 즉시 화면을 바꾸고 서버에 요청합니다. 실패하면 누르기 전으로 되돌립니다.
async function changeTimer(action, failed) {
  if (busy) return false;

  const before = { activeSession, unsaved };
  const seconds = activeSession ? elapsedSeconds(activeSession) : null;

  busy = true;
  stopTicker();

  if (activeSession) {
    const { subject, started_at } = activeSession;

    unsaved = [...unsaved, {
      subject,
      started_at,
      ended_at: new Date(new Date(started_at).getTime() + seconds * 1000).toISOString()
    }];
    activeSession = null;
  }

  updateTimer();
  setButtons();

  try {
    const state = await syncTimer(action, seconds);

    applyTimer(state);

    if (state.saved.length) {
      showRecords([...records, ...state.saved]
        .sort((a, b) => new Date(a.started_at) - new Date(b.started_at)));
      GStudyCache.put("timer", user.id, records);
      GStudyCache.forget("records", "growth", "achievements", "ranking");
    }

    return true;

  } catch (error) {
    console.error(error);
    ({ activeSession, unsaved } = before);
    if (activeSession) startTicker();
    showMessage(`${failed}: ` + error.message);
    return false;

  } finally {
    busy = false;
    setButtons();
    updateTimer();
  }
}

async function pauseTimer() {
  if (!activeSession) return;

  showMessage("잠시 멈췄어요. 공부를 마쳤다면 기록 저장하기를 눌러 주세요.");
  await changeTimer("pause", "일시정지 실패");
}

async function saveTimer() {
  // 앞서 누른 버튼을 처리하는 중이면 끝난 다음에 저장합니다.
  while (busy) await new Promise((resolve) => setTimeout(resolve, 50));

  if (!hasUnsaved()) return false;

  const subject = getSelectedSubject();
  const time = readableTime(unsavedSeconds());

  showMessage("저장하는 중...");

  const saved = await changeTimer("save", "저장 실패");

  if (saved) showMessage(`${subject} ${time} 저장 완료! 누적 공부 시간에 더했어요.`);

  return saved;
}

async function resetTimer() {
  if (busy || !hasUnsaved()) return;

  const confirmed = confirm(
    `저장하지 않은 기록(${getSelectedSubject()} ${readableTime(unsavedSeconds())})을 지우고 0초로 돌아갈까요?\n\n` +
    "이미 저장한 공부 기록과 달력은 그대로 유지됩니다."
  );

  if (!confirmed) return;

  if (await changeTimer("discard", "초기화 실패")) {
    showMessage("타이머가 초기화되었습니다!");
  }
}

// ==========================================
// 저장하지 않은 기록 안내
// ==========================================

// 안내 창을 띄우고 "save", "leave", "stay" 중 고른 것을 돌려줍니다.
function askUnsaved({ save, leave, stay }) {
  const dialog = $("unsavedDialog");
  const time = document.createElement("strong");

  time.textContent = `${getSelectedSubject()} ${readableTime(unsavedSeconds())}`;
  $("unsavedText").replaceChildren(time, activeSession
    ? " · 저장해야 누적 공부 시간에 들어가요. 지금은 타이머가 켜져 있어서, 그냥 나가면 시간이 계속 흘러가요."
    : " · 저장해야 누적 공부 시간에 들어가요. 그냥 나가도 기록은 타이머에 남아 있어요.");

  $("dialogSave").textContent = save;
  $("dialogLeave").textContent = leave || "";
  $("dialogLeave").hidden = !leave;
  $("dialogStay").textContent = stay;

  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      resolve(dialog.returnValue || "stay");
    }, { once: true });

    dialog.returnValue = "";
    dialog.showModal();
  });
}

// 사이트 안의 다른 화면으로 가는 링크를 눌렀을 때
async function confirmLeave(event) {
  const link = event.target.closest("a[href]");

  if (!link || !hasUnsaved() || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey ||
      link.target === "_blank" || !$("unsavedDialog").showModal) return;

  event.preventDefault();

  const choice = await askUnsaved({
    save: "저장하고 나가기",
    leave: "저장하지 않고 나가기",
    stay: "계속 공부하기"
  });

  if (choice === "stay") return;
  if (choice === "save" && !(await saveTimer())) return;

  leaving = true;
  location.href = link.href;
}

// 창을 닫거나 새로고침, 뒤로 가기를 할 때는 브라우저가 정한 안내 창이 뜹니다.
function warnBeforeUnload(event) {
  if (leaving || !hasUnsaved()) return;

  event.preventDefault();
  event.returnValue = "";
}

// 저장하지 않은 기록을 두고 나갔다가 다시 들어왔을 때
async function remindUnsaved() {
  if (!hasUnsaved()) return;

  showMessage("저장하지 않은 기록이 남아 있어요. 기록 저장하기를 눌러 주세요.");

  if (!$("unsavedDialog").showModal) return;

  const choice = await askUnsaved({
    save: "기록 저장하기",
    stay: "이어서 하기"
  });

  if (choice === "save") await saveTimer();
}

// ==========================================
// 날짜별 기록 계산
// ==========================================

function getDailyTotals() {
  const totals = {};

  for (const record of records) {
    let cursor = new Date(record.started_at);
    const end = record.ended_at
      ? new Date(record.ended_at)
      : new Date();

    if (
      Number.isNaN(cursor.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= cursor
    ) continue;

    while (cursor < end) {
      const nextDay = new Date(cursor);
      nextDay.setHours(24, 0, 0, 0);

      const segmentEnd = nextDay < end ? nextDay : end;
      const key = dateKey(cursor);

      const seconds =
        (segmentEnd.getTime() - cursor.getTime()) / 1000;

      if (!totals[key]) totals[key] = {};

      totals[key][record.subject] =
        (totals[key][record.subject] || 0) + seconds;

      cursor = segmentEnd;
    }
  }

  return totals;
}

// ==========================================
// 통계
// ==========================================

function renderStats() {
  const subjectTotals = {};

  for (const record of records) {
    subjectTotals[record.subject] =
      (subjectTotals[record.subject] || 0) +
      elapsedSeconds(record);
  }

  const entries = Object.entries(subjectTotals)
    .sort((a, b) => b[1] - a[1]);

  $("subjectStats").innerHTML = "";

  if (entries.length === 0) {
    $("subjectStats").textContent =
      "아직 공부 기록이 없습니다.";
  } else {
    for (const [subject, seconds] of entries) {
      const row = document.createElement("div");
      row.className = "subject-stat";

      const name = document.createElement("span");
      name.textContent = subject;

      const time = document.createElement("strong");
      time.textContent = formatTime(seconds);

      row.append(name, time);
      $("subjectStats").appendChild(row);
    }
  }

  const total = entries.reduce(
    (sum, item) => sum + item[1],
    0
  );

  $("totalTime").textContent = formatTime(total);
}

// ==========================================
// 달력
// ==========================================

function renderCalendar() {
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();

  $("monthTitle").textContent =
    `${year}년 ${month + 1}월`;

  const calendar = $("calendar");
  calendar.innerHTML = "";

  const weekdays = ["일", "월", "화", "수", "목", "금", "토"];

  for (const day of weekdays) {
    const cell = document.createElement("div");
    cell.className = "calendar-cell weekday";
    cell.textContent = day;
    calendar.appendChild(cell);
  }

  const firstDay = new Date(year, month, 1).getDay();
  const lastDate = new Date(year, month + 1, 0).getDate();

  const dailyTotals = getDailyTotals();

  for (let i = 0; i < firstDay; i++) {
    calendar.appendChild(document.createElement("div"));
  }

  for (let day = 1; day <= lastDate; day++) {
    const key = dateKey(new Date(year, month, day));
    const subjects = dailyTotals[key] || {};

    const total = Object.values(subjects)
      .reduce((sum, value) => sum + value, 0);

    const cell = document.createElement("button");
    cell.className = "calendar-cell";
    cell.dataset.date = key;

    if (total > 0) cell.classList.add("has-record");
    if (key === selectedDate) cell.classList.add("selected");

    const number = document.createElement("span");
    number.textContent = day;
    cell.appendChild(number);

    if (total > 0) {
      const small = document.createElement("small");
      small.textContent = formatTime(total);
      cell.appendChild(small);
    }

    cell.addEventListener("click", () => {
      selectedDate = key;
      renderCalendar();
      renderDayDetails();
    });

    calendar.appendChild(cell);
  }

  renderDayDetails();
}

// ==========================================
// 날짜별 상세 기록
// ==========================================

function renderDayDetails() {
  const totals = getDailyTotals();
  const subjects = totals[selectedDate] || {};

  const details = $("dayDetails");
  details.innerHTML = "";

  const heading = document.createElement("strong");
  heading.textContent = `${selectedDate} 공부 기록`;
  details.appendChild(heading);

  const entries = Object.entries(subjects);

  if (entries.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "이 날짜에는 공부 기록이 없습니다.";
    details.appendChild(empty);
    return;
  }

  for (const [subject, seconds] of entries) {
    const line = document.createElement("p");
    line.textContent = `${subject}: ${formatTime(seconds)}`;
    details.appendChild(line);
  }

  const total = entries.reduce(
    (sum, item) => sum + item[1],
    0
  );

  const totalLine = document.createElement("strong");
  totalLine.textContent = `총 공부 시간: ${formatTime(total)}`;
  details.appendChild(totalLine);
}

// ==========================================
// 이벤트
// ==========================================

function setupEvents() {
  $("start").addEventListener("click", startTimer);
  $("pause").addEventListener("click", pauseTimer);
  $("save").addEventListener("click", saveTimer);
  $("reset").addEventListener("click", resetTimer);

  document.addEventListener("click", confirmLeave);
  window.addEventListener("beforeunload", warnBeforeUnload);
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });

  $("subject").addEventListener("input", () => {
    updateTimer();
    setButtons();
  });

  document.querySelectorAll(".subject-chip").forEach((button) => {
    button.addEventListener("click", () => {
      if (hasUnsaved() || busy) return;

      $("subject").value = button.dataset.subject;

      updateTimer();
      setButtons();
    });
  });

  $("prevMonth").addEventListener("click", () => {
    calendarMonth.setMonth(calendarMonth.getMonth() - 1);
    renderCalendar();
  });

  $("nextMonth").addEventListener("click", () => {
    calendarMonth.setMonth(calendarMonth.getMonth() + 1);
    renderCalendar();
  });
}

// ==========================================
// 초기화
// ==========================================

async function initialize() {
  setupEvents();

  try {
    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (!data.session) {
      GStudyNavigation.requireLogin();
      setButtons();
      return;
    }

    user = data.session.user;

    await Promise.all([
      GStudyCache.load("timer", user.id, fetchRecords, showRecords),
      syncTimer("state").then(applyTimer)
    ]);

    updateTimer();
    setButtons();

    showMessage("공부 기록을 불러왔습니다!");
    await remindUnsaved();

  } catch (error) {
    console.error(error);
    showMessage("오류: " + error.message);
  }
}

initialize();
