
// ==========================================
// 1. Supabase 설정
// ==========================================

const SUPABASE_URL = "https://qhlrfjngxxqkiaywdyco.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_hEE2tteHoPQc6WPxTigT2A_Y1tmeS0h";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const $ = (id) => document.getElementById(id);

// ==========================================
// 2. 데이터
// ==========================================

let user = null;
let activeSession = null;
let ticker = null;
let records = [];
let resetTimes = {};
let busy = false;

let selectedDate = dateKey(new Date());
let calendarMonth = new Date();

// ==========================================
// 3. 날짜 및 시간 함수
// ==========================================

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

function elapsedSeconds(session) {
  if (!session) return 0;

  const start = new Date(session.started_at).getTime();

  const end = session.ended_at
    ? new Date(session.ended_at).getTime()
    : Date.now();

  return Math.max(0, (end - start) / 1000);
}

function showMessage(text) {
  const element = $("message");

  if (element) {
    element.textContent = text;
  }
}

function getSelectedSubject() {
  return $("subject").value.trim();
}

// ==========================================
// 4. 과목별 타이머 계산
// ==========================================

function getSubjectSeconds(subject) {
  if (!subject) return 0;

  const resetAt = resetTimes[subject]
    ? new Date(resetTimes[subject]).getTime()
    : -Infinity;

  let total = 0;

  for (const record of records) {
    if (record.subject !== subject) continue;

    const start = Math.max(
      new Date(record.started_at).getTime(),
      resetAt
    );

    const end = record.ended_at
      ? new Date(record.ended_at).getTime()
      : Date.now();

    if (end > start) {
      total += (end - start) / 1000;
    }
  }

  return total;
}

// ==========================================
// 5. 버튼 상태
// ==========================================

function setButtons() {
  const running = Boolean(activeSession);
  const subject = getSelectedSubject();

  $("start").disabled =
    busy || running || !user || !subject;

  $("pause").disabled =
    busy || !running;

  $("reset").disabled =
    busy || !subject;

  $("subject").disabled = busy || running;

  document.querySelectorAll(".subject-chip").forEach((button) => {
    button.disabled = busy || running;
  });
}

// ==========================================
// 6. 타이머 화면
// ==========================================

function updateTimer() {
  const subject = getSelectedSubject();

  if (!subject) {
    $("timer").textContent = "00:00:00.0";
    $("timerStatus").textContent = "과목을 입력하고 시작해 보세요.";
    return;
  }

  $("timer").textContent = formatTime(
    getSubjectSeconds(subject)
  );

  if (activeSession) {
    $("timerStatus").textContent = `${subject} 공부 중`;
  } else {
    $("timerStatus").textContent = `${subject} 누적 공부 시간`;
  }
}

// ==========================================
// 7. 타이머 자동 갱신
// ==========================================

function startTicker() {
  stopTicker();

  ticker = setInterval(() => {
    updateTimer();
    renderStats();
    renderCalendar();
  }, 100);
}

function stopTicker() {
  if (ticker) {
    clearInterval(ticker);
    ticker = null;
  }
}

// ==========================================
// 8. 공부 기록 불러오기
// ==========================================

async function loadRecords() {
  const { data, error } = await db
    .from("study_sessions")
    .select("*")
    .eq("user_id", user.id)
    .order("started_at", { ascending: true });

  if (error) throw error;

  records = data || [];
}

// ==========================================
// 9. 진행 중인 타이머 불러오기
// ==========================================

async function loadActiveSession() {
  const { data, error } = await db
    .from("study_sessions")
    .select("*")
    .eq("user_id", user.id)
    .is("ended_at", null)
    .maybeSingle();

  if (error) throw error;

  activeSession = data || null;

  if (activeSession) {
    $("subject").value = activeSession.subject;

    if (!records.some((r) => r.id === activeSession.id)) {
      records.push(activeSession);
    }

    startTicker();
  }
}

// ==========================================
// 10. 초기화 시각 불러오기
// ==========================================

async function loadResetTimes() {
  const { data, error } = await db
    .from("study_timer_resets")
    .select("subject, reset_at")
    .eq("user_id", user.id);

  if (error) throw error;

  resetTimes = {};

  for (const row of data || []) {
    resetTimes[row.subject] = row.reset_at;
  }
}

// ==========================================
// 11. 데이터 새로고침
// ==========================================

async function refreshData() {
  await loadRecords();

  if (activeSession &&
      !records.some((r) => r.id === activeSession.id)) {
    records.push(activeSession);
  }

  renderStats();
  renderCalendar();
  updateTimer();
  setButtons();
}

// ==========================================
// 12. 공부 시작
// ==========================================

async function startTimer() {
  if (busy || activeSession) return;

  if (!user) {
    showMessage("먼저 로그인해 주세요.");
    return;
  }

  const subject = getSelectedSubject();

  if (!subject) {
    showMessage("공부할 과목을 입력해 주세요.");
    $("subject").focus();
    return;
  }

  busy = true;
  setButtons();

  showMessage("타이머를 시작하는 중...");

  try {
    const start = new Date();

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

    activeSession = data;
    records.push(data);

    startTicker();

    showMessage(`${subject} 공부를 시작했습니다!`);

  } catch (error) {
    console.error(error);
    showMessage("시작 실패: " + error.message);

  } finally {
    busy = false;
    setButtons();
    updateTimer();
  }
}

// ==========================================
// 13. 공부 일시정지
// ==========================================

async function pauseTimer() {
  if (!activeSession || busy) return;

  const session = activeSession;
  const end = new Date();

  const duration = Math.max(
    0,
    (end.getTime() -
      new Date(session.started_at).getTime()) / 1000
  );

  const pausedRecord = {
    ...session,
    ended_at: end.toISOString(),
    duration_seconds: Math.round(duration * 10) / 10
  };

  stopTicker();
  activeSession = null;

  const index = records.findIndex(
    (record) => record.id === session.id
  );

  if (index >= 0) {
    records[index] = pausedRecord;
  } else {
    records.push(pausedRecord);
  }

  busy = true;
  updateTimer();
  renderStats();
  renderCalendar();
  setButtons();

  try {
    const { error } = await db
      .from("study_sessions")
      .update({
        ended_at: pausedRecord.ended_at,
        duration_seconds: pausedRecord.duration_seconds
      })
      .eq("id", session.id)
      .eq("user_id", user.id);

    if (error) throw error;

    showMessage("공부가 일시정지되었습니다.");

  } catch (error) {
    console.error(error);

    activeSession = session;

    const i = records.findIndex(
      (record) => record.id === session.id
    );

    if (i >= 0) {
      records[i] = session;
    }

    startTicker();

    showMessage("일시정지 저장 실패: " + error.message);

  } finally {
    busy = false;
    setButtons();
    updateTimer();
    renderStats();
    renderCalendar();
  }
}

// ==========================================
// 14. 선택한 과목 타이머 초기화
// ==========================================

async function resetTimer() {
  if (busy) return;

  const subject = getSelectedSubject();

  if (!subject) {
    showMessage("초기화할 과목을 선택해 주세요.");
    return;
  }

  const confirmed = confirm(
    `${subject} 타이머를 초기화할까요?\n\n` +
    "타이머 표시만 0초로 돌아갑니다.\n" +
    "기존 공부 기록과 달력 기록은 삭제되지 않습니다."
  );

  if (!confirmed) return;

  busy = true;
  setButtons();

  try {
    // 현재 과목이 공부 중이면 먼저 기록을 저장하고 멈춤
    if (activeSession && activeSession.subject === subject) {
      const session = activeSession;
      const end = new Date();

      const duration = Math.max(
        0,
        (end.getTime() -
          new Date(session.started_at).getTime()) / 1000
      );

      const endedAt = end.toISOString();

      const { error } = await db
        .from("study_sessions")
        .update({
          ended_at: endedAt,
          duration_seconds: Math.round(duration * 10) / 10
        })
        .eq("id", session.id)
        .eq("user_id", user.id);

      if (error) throw error;

      const index = records.findIndex(
        (r) => r.id === session.id
      );

      if (index >= 0) {
        records[index] = {
          ...session,
          ended_at: endedAt,
          duration_seconds: Math.round(duration * 10) / 10
        };
      }

      activeSession = null;
      stopTicker();
    }

    // 초기화 시각만 저장. 공부 기록은 삭제하지 않음.
    const resetAt = new Date().toISOString();

    const { error: resetError } = await db
      .from("study_timer_resets")
      .upsert(
        {
          user_id: user.id,
          subject,
          reset_at: resetAt
        },
        {
          onConflict: "user_id,subject"
        }
      );

    if (resetError) throw resetError;

    resetTimes[subject] = resetAt;

    showMessage(
      `${subject} 타이머가 초기화되었습니다. 기존 기록은 보존됩니다.`
    );

  } catch (error) {
    console.error(error);

    showMessage("초기화 실패: " + error.message);

  } finally {
    busy = false;
    setButtons();
    updateTimer();
    renderStats();
    renderCalendar();
  }
}

// ==========================================
// 15. 날짜별 공부 시간 계산
// ==========================================

function getDailyTotals() {
  const totals = {};

  for (const record of records) {
    const start = new Date(record.started_at);
    const end = record.ended_at
      ? new Date(record.ended_at)
      : new Date();

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      continue;
    }

    let cursor = new Date(start);

    while (cursor < end) {
      const nextDay = new Date(cursor);
      nextDay.setHours(24, 0, 0, 0);

      const segmentEnd = nextDay < end ? nextDay : end;
      const key = dateKey(cursor);

      const seconds =
        (segmentEnd.getTime() - cursor.getTime()) / 1000;

      if (!totals[key]) {
        totals[key] = {};
      }

      totals[key][record.subject] =
        (totals[key][record.subject] || 0) + seconds;

      cursor = segmentEnd;
    }
  }

  return totals;
}

// ==========================================
// 16. 과목별 누적 시간 및 전체 통계
// ==========================================

function renderStats() {
  const subjectTotals = {};

  for (const record of records) {
    const seconds = elapsedSeconds(record);

    subjectTotals[record.subject] =
      (subjectTotals[record.subject] || 0) + seconds;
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
// 17. 달력 표시
// ==========================================

function renderCalendar() {
  const year = calendarMonth.getFullYear();
  const month = calendarMonth.getMonth();

  $("monthTitle").textContent =
    `${year}년 ${month + 1}월`;

  const calendar = $("calendar");
  calendar.innerHTML = "";

  const weekdays = [
    "일", "월", "화", "수", "목", "금", "토"
  ];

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
    const daySubjects = dailyTotals[key] || {};

    const total = Object.values(daySubjects)
      .reduce((sum, value) => sum + value, 0);

    const cell = document.createElement("button");
    cell.className = "calendar-cell";

    if (total > 0) {
      cell.classList.add("has-record");
    }

    if (key === selectedDate) {
      cell.classList.add("selected");
    }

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
// 18. 선택한 날짜의 상세 기록
// ==========================================

function renderDayDetails() {
  const dailyTotals = getDailyTotals();
  const daySubjects = dailyTotals[selectedDate] || {};

  const details = $("dayDetails");
  details.innerHTML = "";

  const heading = document.createElement("strong");
  heading.textContent = `${selectedDate} 공부 기록`;

  details.appendChild(heading);

  const entries = Object.entries(daySubjects);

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
  totalLine.textContent =
    `총 공부 시간: ${formatTime(total)}`;

  details.appendChild(totalLine);
}

// ==========================================
// 19. 이벤트 연결
// ==========================================

function setupEvents() {
  $("start").addEventListener("click", startTimer);
  $("pause").addEventListener("click", pauseTimer);
  $("reset").addEventListener("click", resetTimer);

  $("subject").addEventListener("input", () => {
    updateTimer();
    setButtons();
  });

  document.querySelectorAll(".subject-chip").forEach((button) => {
    button.addEventListener("click", () => {
      if (activeSession || busy) return;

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
// 20. 페이지 시작
// ==========================================

async function initialize() {
  setupEvents();

  try {
    showMessage("로그인 확인 중...");

    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (!data.session) {
      showMessage(
        "공부 기록을 사용하려면 먼저 로그인해 주세요."
      );

      setButtons();
      return;
    }

    user = data.session.user;

    await Promise.all([
      loadRecords(),
      loadActiveSession(),
      loadResetTimes()
    ]);

    renderStats();
    renderCalendar();
    updateTimer();
    setButtons();

    showMessage("공부 기록을 불러왔습니다!");

  } catch (error) {
    console.error(error);

    showMessage(
      "데이터 불러오기 실패: " + error.message
    );
  }
}

initialize();
