
(() => {
  // ==========================================
  // 1. Supabase 설정
  // ==========================================

  const SUPABASE_URL = "https://qhlrfjngxxqkiaywdyco.supabase.co";
  const SUPABASE_KEY = "sb_publishable_hEE2tteHoPQc6WPxTigT2A_Y1tmeS0h";

  let db = null;
  let currentUser = null;

  // ==========================================
  // 2. 화면 요소
  // ==========================================

  const $ = (id) => document.getElementById(id);

  const subjectInput = $("subject");
  const timerDisplay = $("timer");
  const timerStatus = $("timerStatus");

  const startButton = $("start");
  const pauseButton = $("pause");
  const resetButton = $("reset");

  const subjectStats = $("subjectStats");
  const totalTime = $("totalTime");

  const prevMonthButton = $("prevMonth");
  const nextMonthButton = $("nextMonth");
  const monthTitle = $("monthTitle");
  const calendar = $("calendar");
  const dayDetails = $("dayDetails");

  const message = $("message");

  // ==========================================
  // 3. 데이터
  // ==========================================

  let records = [];
  let activeSession = null;

  // 과목별 타이머 초기화 시각
  let resetTimes = {};

  let ticker = null;
  let selectedDate = new Date();

  let displayedMonth = new Date();
  displayedMonth.setDate(1);

  let busy = false;

  // ==========================================
  // 4. 공통 함수
  // ==========================================

  function showMessage(text, isError = false) {
    if (!message) return;

    message.textContent = text;
    message.style.color = isError ? "#dc2626" : "";
  }

  function getSubject() {
    return subjectInput?.value.trim() || "";
  }

  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    })[char]);
  }

  function formatTime(seconds, tenths = false) {
    seconds = Math.max(0, seconds);

    const wholeSeconds = Math.floor(seconds);
    const hours = Math.floor(wholeSeconds / 3600);
    const minutes = Math.floor((wholeSeconds % 3600) / 60);
    const secs = wholeSeconds % 60;

    const base = [
      String(hours).padStart(2, "0"),
      String(minutes).padStart(2, "0"),
      String(secs).padStart(2, "0")
    ].join(":");

    if (!tenths) return base;

    const tenth = Math.floor((seconds % 1) * 10);
    return `${base}.${tenth}`;
  }

  function formatDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");

    return `${y}-${m}-${d}`;
  }

  function getLocalMidnight(date) {
    return new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );
  }

  function getRecordStart(record) {
    return new Date(record.started_at).getTime();
  }

  function getRecordEnd(record) {
    return record.ended_at
      ? new Date(record.ended_at).getTime()
      : Date.now();
  }

  function getRecordDuration(record) {
    const start = getRecordStart(record);
    const end = getRecordEnd(record);

    return Math.max(0, (end - start) / 1000);
  }

  function setBusy(value) {
    busy = value;
    updateButtons();
  }

  function updateButtons() {
    const hasSubject = !!getSubject();

    if (startButton) {
      startButton.disabled =
        busy || !hasSubject || !!activeSession;
    }

    if (pauseButton) {
      pauseButton.disabled =
        busy || !activeSession;
    }

    if (resetButton) {
      resetButton.disabled =
        busy || !hasSubject;
    }

    if (subjectInput) {
      subjectInput.disabled = !!activeSession || busy;
    }

    document.querySelectorAll(".subject-chip").forEach((chip) => {
      chip.disabled = !!activeSession || busy;
    });
  }

  // ==========================================
  // 5. 과목별 타이머 계산
  // ==========================================

  function getSubjectTimerSeconds(subject) {
    const resetAt = resetTimes[subject]
      ? new Date(resetTimes[subject]).getTime()
      : -Infinity;

    let total = 0;

    for (const record of records) {
      if (record.subject !== subject) continue;

      const start = Math.max(
        getRecordStart(record),
        resetAt
      );

      const end = getRecordEnd(record);

      if (end > start) {
        total += (end - start) / 1000;
      }
    }

    return total;
  }

  function updateTimer() {
    const subject = getSubject();

    if (!subject) {
      timerDisplay.textContent = "00:00:00.0";

      if (timerStatus) {
        timerStatus.textContent = "과목을 선택해 주세요.";
      }

      return;
    }

    const seconds = getSubjectTimerSeconds(subject);

    timerDisplay.textContent = formatTime(seconds, true);

    if (timerStatus) {
      if (activeSession && activeSession.subject === subject) {
        timerStatus.textContent = "공부 중";
      } else {
        timerStatus.textContent = "일시정지";
      }
    }
  }

  // ==========================================
  // 6. 공부 통계
  // ==========================================

  function renderStats() {
    const totals = {};
    let overallTotal = 0;

    for (const record of records) {
      const duration = getRecordDuration(record);

      totals[record.subject] =
        (totals[record.subject] || 0) + duration;

      overallTotal += duration;
    }

    if (subjectStats) {
      const subjects = Object.keys(totals);

      if (subjects.length === 0) {
        subjectStats.textContent = "아직 공부 기록이 없습니다.";
      } else {
        subjectStats.innerHTML = subjects
          .sort((a, b) => totals[b] - totals[a])
          .map((subject) => `
            <div class="subject-stat">
              <span>${escapeHTML(subject)}</span>
              <strong>${formatTime(totals[subject])}</strong>
            </div>
          `)
          .join("");
      }
    }

    if (totalTime) {
      totalTime.textContent = formatTime(overallTotal);
    }
  }

  // ==========================================
  // 7. 달력 계산
  // ==========================================

  function getDailyTotals() {
    const daily = {};

    for (const record of records) {
      let cursor = getRecordStart(record);
      const end = getRecordEnd(record);

      if (end <= cursor) continue;

      while (cursor < end) {
        const currentDate = new Date(cursor);

        const nextMidnight = new Date(
          currentDate.getFullYear(),
          currentDate.getMonth(),
          currentDate.getDate() + 1
        ).getTime();

        const segmentEnd = Math.min(end, nextMidnight);
        const dateKey = formatDate(currentDate);

        if (!daily[dateKey]) {
          daily[dateKey] = {
            total: 0,
            subjects: {}
          };
        }

        const duration = (segmentEnd - cursor) / 1000;

        daily[dateKey].total += duration;

        daily[dateKey].subjects[record.subject] =
          (daily[dateKey].subjects[record.subject] || 0) +
          duration;

        cursor = segmentEnd;
      }
    }

    return daily;
  }

  function renderCalendar() {
    if (!calendar) return;

    const daily = getDailyTotals();

    const year = displayedMonth.getFullYear();
    const month = displayedMonth.getMonth();

    if (monthTitle) {
      monthTitle.textContent =
        `${year}년 ${month + 1}월`;
    }

    const firstDay = new Date(year, month, 1).getDay();
    const lastDate = new Date(year, month + 1, 0).getDate();

    let html = `
      <div class="calendar-grid">
        <div>일</div>
        <div>월</div>
        <div>화</div>
        <div>수</div>
        <div>목</div>
        <div>금</div>
        <div>토</div>
    `;

    for (let i = 0; i < firstDay; i++) {
      html += `<div class="calendar-empty"></div>`;
    }

    for (let day = 1; day <= lastDate; day++) {
      const date = new Date(year, month, day);
      const key = formatDate(date);

      const info = daily[key];
      const seconds = info?.total || 0;

      const isSelected =
        formatDate(selectedDate) === key;

      const today = formatDate(new Date()) === key;

      html += `
        <button
          type="button"
          class="calendar-day ${isSelected ? "selected" : ""} ${today ? "today" : ""}"
          data-date="${key}"
        >
          <span>${day}</span>
          ${seconds > 0
            ? `<small>${formatTime(seconds)}</small>`
            : ""}
        </button>
      `;
    }

    html += `</div>`;

    calendar.innerHTML = html;

    renderDayDetails();
  }

  function renderDayDetails() {
    if (!dayDetails) return;

    const daily = getDailyTotals();
    const key = formatDate(selectedDate);
    const info = daily[key];

    if (!info || info.total <= 0) {
      dayDetails.textContent =
        `${key}에는 공부 기록이 없습니다.`;
      return;
    }

    const subjects = Object.entries(info.subjects)
      .sort((a, b) => b[1] - a[1]);

    dayDetails.innerHTML = `
      <h3>${key} 공부 기록</h3>
      <p>총 공부 시간: <strong>${formatTime(info.total)}</strong></p>
      ${subjects.map(([subject, seconds]) => `
        <div class="day-subject">
          <span>${escapeHTML(subject)}</span>
          <strong>${formatTime(seconds)}</strong>
        </div>
      `).join("")}
    `;
  }

  // ==========================================
  // 8. 화면 전체 갱신
  // ==========================================

  function renderAll() {
    updateTimer();
    renderStats();
    renderCalendar();
    updateButtons();
  }

  // ==========================================
  // 9. 타이머 업데이트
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
  // 10. 공부 시작
  // ==========================================

  async function startTimer() {
    const subject = getSubject();

    if (!subject) {
      showMessage("과목을 먼저 선택해 주세요.", true);
      return;
    }

    if (activeSession || busy) return;

    setBusy(true);
    showMessage("공부 기록을 저장하고 있습니다.");

    try {
      const startedAt = new Date();

      const { data, error } = await db
        .from("study_sessions")
        .insert({
          user_id: currentUser.id,
          subject,
          started_at: startedAt.toISOString(),
          ended_at: null,
          duration_seconds: 0
        })
        .select()
        .single();

      if (error) throw error;

      activeSession = data;
      records.push(data);

      startTicker();
      renderAll();

      showMessage(`${subject} 공부를 시작했습니다.`);
    } catch (error) {
      console.error(error);
      showMessage(
        "공부 시작에 실패했습니다: " + error.message,
        true
      );
    } finally {
      setBusy(false);
      renderAll();
    }
  }

  // ==========================================
  // 11. 공부 일시정지
  // ==========================================

  async function pauseTimer() {
    if (!activeSession || busy) return;

    const session = activeSession;
    const endedAt = new Date();

    const durationSeconds = Math.max(
      0,
      (endedAt.getTime() -
        new Date(session.started_at).getTime()) / 1000
    );

    setBusy(true);

    // 화면에서는 먼저 멈춘 것처럼 처리
    stopTicker();
    activeSession = null;

    const localRecord = records.find(
      (record) => record.id === session.id
    );

    if (localRecord) {
      localRecord.ended_at = endedAt.toISOString();
      localRecord.duration_seconds =
        Math.round(durationSeconds * 10) / 10;
    }

    renderAll();

    try {
      const { error } = await db
        .from("study_sessions")
        .update({
          ended_at: endedAt.toISOString(),
          duration_seconds:
            Math.round(durationSeconds * 10) / 10
        })
        .eq("id", session.id)
        .eq("user_id", currentUser.id);

      if (error) throw error;

      showMessage("공부가 일시정지되었습니다.");
    } catch (error) {
      console.error(error);

      // 저장 실패 시 다시 공부 중 상태로 복구
      activeSession = session;

      if (localRecord) {
        localRecord.ended_at = null;
        localRecord.duration_seconds = 0;
      }

      startTicker();

      showMessage(
        "일시정지 저장에 실패했습니다: " + error.message,
        true
      );
    } finally {
      setBusy(false);
      renderAll();
    }
  }

  // ==========================================
  // 12. 선택 과목 타이머 초기화
  // ==========================================

  async function resetTimer() {
    const subject = getSubject();

    if (!subject || busy) return;

    const confirmed = window.confirm(
      `${subject} 타이머를 초기화할까요?\n\n` +
      "타이머 표시만 0초로 돌아갑니다.\n" +
      "기존 공부 기록과 달력 기록은 삭제되지 않습니다."
    );

    if (!confirmed) return;

    setBusy(true);

    try {
      // 현재 선택 과목을 공부 중이라면 먼저 일시정지
      if (
        activeSession &&
        activeSession.subject === subject
      ) {
        const session = activeSession;
        const endedAt = new Date();

        const durationSeconds = Math.max(
          0,
          (endedAt.getTime() -
            new Date(session.started_at).getTime()) / 1000
        );

        const { error } = await db
          .from("study_sessions")
          .update({
            ended_at: endedAt.toISOString(),
            duration_seconds:
              Math.round(durationSeconds * 10) / 10
          })
          .eq("id", session.id)
          .eq("user_id", currentUser.id);

        if (error) throw error;

        const localRecord = records.find(
          (record) => record.id === session.id
        );

        if (localRecord) {
          localRecord.ended_at = endedAt.toISOString();
          localRecord.duration_seconds =
            Math.round(durationSeconds * 10) / 10;
        }

        activeSession = null;
        stopTicker();
      }

      // 초기화 시각만 저장
      const resetAt = new Date().toISOString();

      const { error: resetError } = await db
        .from("study_timer_resets")
        .upsert(
          {
            user_id: currentUser.id,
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
        `${subject} 타이머가 초기화되었습니다. 기존 공부 기록은 보존됩니다.`
      );

    } catch (error) {
      console.error(error);

      showMessage(
        "초기화에 실패했습니다: " + error.message,
        true
      );
    } finally {
      setBusy(false);
      renderAll();
    }
  }

  // ==========================================
  // 13. Supabase 데이터 불러오기
  // ==========================================

  async function loadRecords() {
    const { data, error } = await db
      .from("study_sessions")
      .select("*")
      .eq("user_id", currentUser.id)
      .order("started_at", { ascending: true });

    if (error) throw error;

    records = data || [];
  }

  async function loadActiveSession() {
    const { data, error } = await db
      .from("study_sessions")
      .select("*")
      .eq("user_id", currentUser.id)
      .is("ended_at", null)
      .maybeSingle();

    if (error) throw error;

    activeSession = data || null;
  }

  async function loadResetTimes() {
    const { data, error } = await db
      .from("study_timer_resets")
      .select("subject, reset_at")
      .eq("user_id", currentUser.id);

    if (error) throw error;

    resetTimes = {};

    for (const row of data || []) {
      resetTimes[row.subject] = row.reset_at;
    }
  }

  // ==========================================
  // 14. 이벤트 연결
  // ==========================================

  function setupEvents() {
    startButton?.addEventListener("click", startTimer);
    pauseButton?.addEventListener("click", pauseTimer);
    resetButton?.addEventListener("click", resetTimer);

    subjectInput?.addEventListener("input", () => {
      updateTimer();
      updateButtons();
    });

    document.querySelectorAll(".subject-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        if (activeSession || busy) return;

        const subject = chip.dataset.subject;

        if (!subject) return;

        subjectInput.value = subject;

        renderAll();
      });
    });

    prevMonthButton?.addEventListener("click", () => {
      displayedMonth.setMonth(
        displayedMonth.getMonth() - 1
      );

      renderCalendar();
    });

    nextMonthButton?.addEventListener("click", () => {
      displayedMonth.setMonth(
        displayedMonth.getMonth() + 1
      );

      renderCalendar();
    });

    calendar?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-date]");

      if (!button) return;

      const parts = button.dataset.date.split("-").map(Number);

      selectedDate = new Date(
        parts[0],
        parts[1] - 1,
        parts[2]
      );

      renderCalendar();
    });
  }

  // ==========================================
  // 15. Supabase 라이브러리 불러오기
  // ==========================================

  function loadSupabaseLibrary() {
    return new Promise((resolve, reject) => {
      if (window.supabase?.createClient) {
        resolve();
        return;
      }

      const script = document.createElement("script");

      script.src =
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";

      script.onload = resolve;

      script.onerror = () => {
        reject(
          new Error("Supabase 라이브러리를 불러오지 못했습니다.")
        );
      };

      document.head.appendChild(script);
    });
  }

  // ==========================================
  // 16. 앱 시작
  // ==========================================

  async function init() {
    try {
      showMessage("데이터를 불러오는 중입니다.");

      await loadSupabaseLibrary();

      db = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_KEY
      );

      const { data, error } = await db.auth.getUser();

      if (error) throw error;

      currentUser = data.user;

      if (!currentUser) {
        showMessage(
          "로그인이 필요합니다. 먼저 로그인해 주세요.",
          true
        );

        updateButtons();
        return;
      }

      await Promise.all([
        loadRecords(),
        loadActiveSession(),
        loadResetTimes()
      ]);

      setupEvents();

      if (activeSession) {
        if (
          !records.some(
            (record) => record.id === activeSession.id
          )
        ) {
          records.push(activeSession);
        }

        subjectInput.value = activeSession.subject;
        startTicker();

        showMessage("진행 중인 공부 기록을 불러왔습니다.");
      } else {
        showMessage("공부할 과목을 선택해 주세요.");
      }

      renderAll();

    } catch (error) {
      console.error(error);

      showMessage(
        "초기화 중 오류가 발생했습니다: " + error.message,
        true
      );
    }
  }

  init();
})();
