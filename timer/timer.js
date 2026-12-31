
const SUPABASE_URL = "https://qhlrfjngxxqkiaywdyco.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_hEE2tteHoPQc6WPxTigT2A_Y1tmeS0h";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const $ = (id) => document.getElementById(id);

let user = null;
let records = [];      // 저장한 공부 기록 (누적 시간과 달력에 들어갑니다)

// 진행 중인 공부와 저장하지 않은 시간은 모든 화면이 함께 쓰는 timer-core.js에 있습니다.
const T = window.GStudyTimer;
const P = window.GStudyPomodoro;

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

function elapsedSeconds(record) {
  return Math.max(0, (new Date(record.ended_at) - new Date(record.started_at)) / 1000);
}

function readableTime(seconds) {
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);

  if (!hours && !minutes) return `${total}초`;

  return [hours && `${hours}시간`, minutes && `${minutes}분`]
    .filter(Boolean).join(" ");
}

function getSelectedSubject() {
  return $("subject").value.trim();
}

function showMessage(text) {
  $("message").textContent = text;
}

function setButtons() {
  const running = Boolean(T.active);
  const subject = getSelectedSubject();
  const locked = T.busy || T.hasUnsaved;

  $("start").textContent = P.phase === "break" ? "쉬는 시간 건너뛰기"
    : P.phase === "ready" ? "다음 집중 시작"
    : P.on && P.phase === "idle" ? "집중 시작"
    : T.unsaved.length ? "계속하기" : "시작";
  $("start").disabled = T.busy || running || !user || !subject;
  $("pause").disabled = T.busy || !running;
  $("save").disabled = T.busy || !T.hasUnsaved;
  $("reset").disabled = T.busy || !T.hasUnsaved;
  $("subject").disabled = locked;

  document.querySelectorAll(".subject-chip").forEach((button) => {
    button.disabled = locked;
  });

  const inRound = P.phase === "focus" || P.phase === "break";

  $("modeBasic").setAttribute("aria-pressed", String(!P.on));
  $("modePomodoro").setAttribute("aria-pressed", String(P.on));
  $("modeBasic").disabled = $("modePomodoro").disabled = !user || T.busy || running;

  $("pomodoroSetup").hidden = $("pomodoroInfo").hidden = !P.on;
  document.querySelectorAll(".pomodoro-presets button").forEach((button) => {
    button.disabled = inRound;
    button.setAttribute("aria-pressed",
      String(Number(button.dataset.focus) === P.focus && Number(button.dataset.rest) === P.rest));
  });

  for (const [id, value] of [["focusMinutes", P.focus], ["restMinutes", P.rest]]) {
    $(id).disabled = inRound;
    if (document.activeElement !== $(id)) $(id).value = value;
  }

  $("notifyBtn").hidden = !("Notification" in window) || Notification.permission !== "default";
}

// ==========================================
// 타이머 표시 (저장하기 전의 시간만 보여 줍니다)
// ==========================================

// 뽀모도로에서는 이번 집중이나 휴식의 남은 시간을 거꾸로 셉니다.
function countdown(seconds) {
  const left = Math.ceil(seconds);
  const hours = Math.floor(left / 3600);

  return [
    ...(hours ? [hours] : []),
    String(Math.floor((left % 3600) / 60)).padStart(2, "0"),
    String(left % 60).padStart(2, "0")
  ].join(":");
}

function updatePomodoro(subject) {
  const round = P.done % 4;

  $("timer").textContent = countdown(P.left);
  $("timerStatus").textContent =
    P.phase === "break" ? (P.long ? "긴 휴식 시간이에요. 푹 쉬어요." : "쉬는 시간이에요. 잠깐 쉬어요.")
    : P.phase === "ready" ? "쉬는 시간이 끝났어요. 다음 집중을 시작해 보세요."
    : T.active ? `${subject} 집중 중`
    : P.phase === "focus" ? `${subject} 일시정지 · 아직 저장하지 않았어요`
    : subject ? `${subject} ${P.focus}분 집중을 시작해 보세요.`
    : "과목을 선택하고 시작해 보세요.";

  // 네 번째 집중을 마치고 긴 휴식을 하는 동안에는 네 칸을 모두 채워 둡니다.
  const filled = P.resting && P.long ? 4 : round;

  [...$("pomodoroDots").children].forEach((dot, index) => {
    dot.className = index < filled ? "done" : index === filled && P.phase === "focus" ? "now" : "";
  });

  $("pomodoroCount").textContent = `오늘 ${P.done}번 집중 완료` +
    (T.hasUnsaved ? ` · 저장할 공부 시간 ${formatTime(T.seconds).split(".")[0]}` : "");
}

// 상점에서 산 배경 소리와 알림음. 소리는 sound.js가 내고, 여기서는 고르기만 합니다. 알림음은 뽀모도로일 때만 보여 줍니다.
let soundsDrawn = "";

function drawSoundPick() {
  const S = GStudySound, kinds = P.on ? ["sound", "alarm"] : ["sound"];
  const now = JSON.stringify([S.muted, kinds.map(kind => [S.owned(kind), S.chosen(kind)])]);

  if (now === soundsDrawn) return;

  soundsDrawn = now;

  const focused = document.activeElement?.closest?.("#soundPick") && document.activeElement.dataset.id;
  const mine = kinds.filter(kind => S.owned(kind).length);
  const link = document.createElement("a");

  link.href = "../shop.html#sound";
  link.textContent = mine.length ? "소리 더 보기" : "타이머 소리 고르기";

  const rows = mine.map(kind => {
    const row = document.createElement("div"), title = document.createElement("span");

    title.textContent = kind === "sound" ? "배경 소리" : "알림음";
    row.append(title, ...["", ...S.owned(kind)].map(id => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.id = `${kind}:${id}`;
      button.textContent = id ? S.names[kind][id] : kind === "sound" ? "없음" : "기본";
      button.setAttribute("aria-pressed", String(S.chosen(kind) === id));
      button.addEventListener("click", () => {
        S.choose(kind, id);
        if (kind === "alarm") S.test();
        drawSoundPick();
      });
      return button;
    }));

    return row;
  });

  if (mine.length && S.muted) {
    const note = document.createElement("p");
    note.textContent = "소리가 꺼져 있어요. 설정(톱니바퀴)에서 켤 수 있어요.";
    rows.push(note);
  }

  $("soundPick").replaceChildren(...rows, link);
  if (focused) $("soundPick").querySelector(`[data-id="${focused}"]`)?.focus();
}

function updateTimer() {
  drawSoundPick();
  updateTimerText();
}

// 타이머 / 공부 통계 / 기록 달력 바꿔 보기
let view = "timer";

function showView(name) {
  view = name;
  document.querySelectorAll("[data-panel]").forEach((panel) => { panel.hidden = panel.dataset.panel !== name; });
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.view === name));
  });
  updateTimer();
  window.scrollTo(0, 0);
}

// 통계나 달력을 보는 동안에는 가고 있는 시간을 타이머 탭에 보여 줍니다.
function updateTabTime() {
  const show = view !== "timer" && (T.active || P.phase === "break");
  const text = !show ? "" : P.on ? countdown(P.left) : formatTime(T.seconds).split(".")[0];

  $("tabTime").hidden = !show;
  if ($("tabTime").textContent !== text) $("tabTime").textContent = text;
}

function updateTimerText() {
  const subject = getSelectedSubject();

  updateTabTime();

  document.querySelector(".timer-display").classList.toggle("resting", P.resting);

  if (P.on) {
    updatePomodoro(subject);
    return;
  }

  $("timer").textContent = formatTime(T.seconds);

  $("timerStatus").textContent = T.active
    ? `${subject} 공부 중`
    : T.unsaved.length
      ? `${subject} 일시정지 · 아직 저장하지 않았어요`
      : subject
        ? `${subject} 공부를 시작해 보세요.`
        : "과목을 선택하고 시작해 보세요.";
}

// 타이머가 바뀔 때마다 불립니다. 다른 탭이나 미니 타이머에서 누른 것도 여기로 옵니다.
function timerChanged({ saved } = {}) {
  if (T.hasUnsaved) $("subject").value = T.subject;
  else if (P.resting && !getSelectedSubject()) $("subject").value = P.subject;

  if (saved && user) {
    showRecords([...records, ...saved]
      .sort((a, b) => new Date(a.started_at) - new Date(b.started_at)));
    GStudyCache.put("timer", user.id, records);
  }

  updateTimer();
  setButtons();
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

// ==========================================
// 시작 · 일시정지 · 기록 저장하기 · 초기화
// ==========================================

async function startTimer() {
  if (T.busy || T.active) return;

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

  try {
    await P.start(subject);
    showMessage(P.on
      ? `${subject} 집중을 시작했어요! ${P.focus}분이 지나면 저절로 멈추고 쉬는 시간이 돼요.`
      : `${subject} 공부를 시작했습니다! 다른 화면으로 가도 타이머는 계속 켜져 있어요.`);
  } catch (error) {
    showMessage("시작 실패: " + error.message);
  }
}

// 요청이 실패하면 타이머는 누르기 전으로 돌아가고, 이유를 보여 줍니다.
async function change(task, failed) {
  try {
    return Boolean(await task());
  } catch (error) {
    console.error(error);
    showMessage(`${failed}: ` + error.message);
    return false;
  }
}

async function pauseTimer() {
  if (!T.active) return;

  showMessage("잠시 멈췄어요. 공부를 마쳤다면 기록 저장하기를 눌러 주세요.");
  await change(() => T.pause(), "일시정지 실패");
}

async function saveTimer() {
  if (!T.hasUnsaved) return false;

  const subject = getSelectedSubject();
  const time = readableTime(T.seconds);

  showMessage("저장하는 중...");

  const saved = await change(() => T.save(), "저장 실패");

  if (saved) showMessage(`${subject} ${time} 저장 완료! 누적 공부 시간에 더했어요.`);

  return saved;
}

async function resetTimer() {
  if (T.busy || !T.hasUnsaved) return;

  const confirmed = confirm(
    `저장하지 않은 기록(${getSelectedSubject()} ${readableTime(T.seconds)})을 지우고 0초로 돌아갈까요?\n\n` +
    "이미 저장한 공부 기록과 달력은 그대로 유지됩니다."
  );

  if (!confirmed) return;

  if (await change(() => T.discard(), "초기화 실패")) {
    P.stop();
    showMessage("타이머가 초기화되었습니다!");
  }
}

// ==========================================
// 뽀모도로
// ==========================================

let lastPhase = "idle";

function pomodoroChanged() {
  if (lastPhase === "focus" && P.phase === "break") {
    showMessage(`${P.focus}분 집중을 마쳤어요! 공부를 끝내려면 기록 저장하기를 눌러 주세요.`);
  }

  lastPhase = P.phase;
  timerChanged();
}

function setupPomodoro() {
  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => showView(button.dataset.view));
  });

  $("modeBasic").addEventListener("click", () => { if (P.on) P.turn(false); });
  $("modePomodoro").addEventListener("click", () => { if (!P.on) P.turn(true); });

  document.querySelectorAll(".pomodoro-presets button").forEach((button) => {
    button.addEventListener("click", () => P.setup(button.dataset.focus, button.dataset.rest));
  });

  for (const id of ["focusMinutes", "restMinutes"]) {
    $(id).addEventListener("change", () => {
      P.setup($("focusMinutes").value, $("restMinutes").value);
      $(id).value = id === "focusMinutes" ? P.focus : P.rest;
    });
  }

  $("notifyBtn").addEventListener("click", async () => {
    await Notification.requestPermission();
    setButtons();
  });

  window.addEventListener("pagehide", P.listen(pomodoroChanged));
}

// ==========================================
// 저장하지 않은 기록 안내
// ==========================================

// 저장하지 않은 기록을 두고 사이트를 나갔다가 다시 들어왔을 때 한 번 알려 줍니다.
// 사이트 안에서 화면을 옮겨 다닐 때는 미니 타이머가 이어서 보여 주므로 묻지 않습니다.
async function remindUnsaved() {
  if (!T.hasUnsaved || T.known) return;

  T.seen();
  showMessage("저장하지 않은 기록이 남아 있어요. 기록 저장하기를 눌러 주세요.");

  const dialog = $("unsavedDialog");

  if (!dialog.showModal) return;

  const time = document.createElement("strong");

  time.textContent = `${T.subject} ${readableTime(T.seconds)}`;
  $("unsavedText").replaceChildren(time, " · 기록 저장하기를 눌러야 누적 공부 시간에 들어가요.");

  dialog.addEventListener("close", () => {
    if (dialog.returnValue === "save") saveTimer();
  }, { once: true });

  dialog.returnValue = "";
  dialog.showModal();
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

  // 메인페이지 가운데에 떠 있을 때는 바깥 메인페이지가 이 일을 합니다.
  if (!GStudyNavigation.embedded) T.warnOnLeave();

  const stop = T.listen(timerChanged);
  window.addEventListener("pagehide", stop);
  setupPomodoro();
  GStudyShop.listen(updateTimer);
  setInterval(() => { if (T.active || P.phase === "break") updateTimer(); }, 100);

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) location.reload();
  });

  $("subject").addEventListener("input", () => {
    updateTimer();
    setButtons();
  });

  document.querySelectorAll(".subject-chip").forEach((button) => {
    button.addEventListener("click", () => {
      if (T.hasUnsaved || T.busy) return;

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
      T.connect(db, user.id)
    ]);

    lastPhase = P.phase;
    timerChanged();
    GStudyShop.refresh(db).catch((error) => console.error("상점 조회 오류:", error));

    showMessage("공부 기록을 불러왔습니다!");
    await remindUnsaved();

  } catch (error) {
    console.error(error);
    showMessage("오류: " + error.message);
  }
}

initialize();
