
const SUPABASE_URL = "https://qhlrfjngxxqkiaywdyco.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_hEE2tteHoPQc6WPxTigT2A_Y1tmeS0h";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
);

const $ = (id) => document.getElementById(id);

let user = null;
let activeSession = null;
let ticker = null;
let records = [];
let selectedDate = dateKey(new Date());
let calendarMonth = new Date();
let busy = false;

// 날짜를 YYYY-MM-DD 형식으로 변환
function dateKey(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");

    return `${y}-${m}-${d}`;
}

// 초를 시:분:초.소수점 형식으로 표시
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

// 시작 시각과 종료 시각으로 실제 경과 시간 계산
function elapsedSeconds(session) {
    if (!session) return 0;

    const start = new Date(session.started_at).getTime();

    const end = session.ended_at
        ? new Date(session.ended_at).getTime()
        : Date.now();

    return Math.max(0, (end - start) / 1000);
}

function showMessage(message) {
    $("message").textContent = message;
}

function setButtons(running) {
    $("start").disabled = running || busy;
    $("pause").disabled = !running || busy;
    $("reset").disabled = !running || busy;
    $("subject").disabled = running || busy;
}

// 타이머 화면 갱신
function updateTimer() {
    if (activeSession) {
        $("timer").textContent =
            formatTime(elapsedSeconds(activeSession));

        $("timerStatus").textContent =
            `${activeSession.subject} 공부 중`;
    } else {
        $("timer").textContent = "00:00:00.0";
        $("timerStatus").textContent =
            "과목을 입력하고 시작해 보세요.";
    }
}

// 0.1초마다 화면 갱신
function startTicker() {
    clearInterval(ticker);

    ticker = setInterval(() => {
        updateTimer();
        renderStats();
        renderCalendar();
    }, 100);
}

// 데이터베이스 기록 불러오기
async function loadRecords() {
    const { data, error } = await db
        .from("study_sessions")
        .select("id, subject, started_at, ended_at, duration_seconds")
        .eq("user_id", user.id)
        .order("started_at", { ascending: false });

    if (error) throw error;

    records = data || [];
}

// 진행 중인 타이머 불러오기
async function loadActiveSession() {
    const { data, error } = await db
        .from("study_sessions")
        .select("*")
        .eq("user_id", user.id)
        .is("ended_at", null)
        .maybeSingle();

    if (error) throw error;

    activeSession = data;

    setButtons(Boolean(activeSession));
    updateTimer();

    if (activeSession) {
        startTicker();
    }
}

// 기록 새로고침
async function refreshData() {
    await loadRecords();

    renderStats();
    renderCalendar();
}

// 타이머 시작
async function startTimer() {
    if (busy || activeSession) return;

    if (!user) {
        showMessage("먼저 메인 페이지에서 로그인해 주세요.");
        return;
    }

    const subject = $("subject").value.trim();

    if (!subject) {
        showMessage("먼저 공부할 과목을 입력해 주세요.");
        $("subject").focus();
        return;
    }

    busy = true;
    setButtons(false);

    showMessage("타이머를 시작하는 중...");

    const start = new Date();

    const { data, error } = await db
        .from("study_sessions")
        .insert({
            user_id: user.id,
            subject: subject,
            started_at: start.toISOString(),
            duration_seconds: 0
        })
        .select()
        .single();

    busy = false;

    if (error) {
        setButtons(false);
        showMessage("시작 실패: " + error.message);
        return;
    }

    activeSession = data;

    setButtons(true);
    startTicker();
    updateTimer();

    showMessage(`${subject} 공부를 시작했어요!`);

    try {
        await refreshData();
    } catch (error) {
        showMessage("타이머는 시작됐지만 기록 새로고침에 실패했어요.");
    }
}

// 타이머 일시정지
async function pauseTimer() {
    if (!activeSession || busy) return;

    // 버튼을 누른 바로 그 순간의 시각을 기록
    const session = activeSession;
    const end = new Date();

    const start = new Date(session.started_at);

    const duration = Math.max(
        0,
        (end.getTime() - start.getTime()) / 1000
    );

    const pausedRecord = {
        ...session,
        ended_at: end.toISOString(),
        duration_seconds: Math.round(duration * 10) / 10
    };

    // 화면부터 즉시 정지
    clearInterval(ticker);
    ticker = null;

    activeSession = null;

    // 화면의 누적 기록도 즉시 갱신
    const existingIndex = records.findIndex(
        record => record.id === session.id
    );

    if (existingIndex >= 0) {
        records[existingIndex] = pausedRecord;
    } else {
        records.push(pausedRecord);
    }

    busy = true;

    setButtons(false);
    updateTimer();
    renderStats();
    renderCalendar();

    showMessage("일시정지 완료! 공부 기록을 저장하고 있어요.");

    // 서버에 기록 저장
    const { error } = await db
        .from("study_sessions")
        .update({
            ended_at: pausedRecord.ended_at,
            duration_seconds: pausedRecord.duration_seconds
        })
        .eq("id", session.id)
        .eq("user_id", user.id);

    busy = false;

    setButtons(false);

    if (error) {
        // 저장 실패 시 진행 중이던 타이머 복구
        records = records.filter(
            record => record.id !== session.id
        );

        activeSession = session;

        startTicker();
        updateTimer();
        renderStats();
        renderCalendar();

        setButtons(true);

        showMessage("저장 실패: " + error.message);
        return;
    }

    showMessage("공부 시간이 정확하게 저장됐어요!");

    try {
        await refreshData();
    } catch (error) {
        showMessage(
            "저장은 완료됐지만 새로고침에 실패했어요: " +
            error.message
        );
    }
}

// 타이머 초기화 및 진행 중 기록 삭제
async function resetTimer() {
    if (!activeSession || busy) return;

    if (!confirm("현재 진행 중인 타이머 기록을 삭제할까요?")) {
        return;
    }

    busy = true;
    setButtons(true);

    const { error } = await db
        .from("study_sessions")
        .delete()
        .eq("id", activeSession.id)
        .eq("user_id", user.id);

    busy = false;

    if (error) {
        setButtons(true);
        showMessage("삭제 실패: " + error.message);
        return;
    }

    clearInterval(ticker);
    ticker = null;

    activeSession = null;

    setButtons(false);
    updateTimer();

    showMessage("진행 중인 기록을 삭제했어요.");

    await refreshData();
}

// 날짜별 공부 시간 계산
// 자정을 넘어가는 기록은 날짜별로 분리
function getDailyTotals() {
    const totals = {};

    const allRecords = [...records];

    // 진행 중인 세션도 캘린더에 반영
    if (
        activeSession &&
        !allRecords.some(record => record.id === activeSession.id)
    ) {
        allRecords.push(activeSession);
    }

    for (const record of allRecords) {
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

            // 다음 현지 날짜의 자정
            nextDay.setHours(24, 0, 0, 0);

            const segmentEnd =
                nextDay < end ? nextDay : end;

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

// 과목별 및 전체 누적 시간 표시
function renderStats() {
    const subjectTotals = {};

    for (const record of records) {
        const seconds = elapsedSeconds(record);

        subjectTotals[record.subject] =
            (subjectTotals[record.subject] || 0) + seconds;
    }

    if (
        activeSession &&
        !records.some(record => record.id === activeSession.id)
    ) {
        subjectTotals[activeSession.subject] =
            (subjectTotals[activeSession.subject] || 0) +
            elapsedSeconds(activeSession);
    }

    const entries = Object.entries(subjectTotals)
        .sort((a, b) => b[1] - a[1]);

    $("subjectStats").innerHTML = "";

    if (entries.length === 0) {
        $("subjectStats").textContent =
            "아직 공부 기록이 없어요.";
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

// 캘린더 표시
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

    const lastDate = new Date(
        year,
        month + 1,
        0
    ).getDate();

    const dailyTotals = getDailyTotals();

    for (let i = 0; i < firstDay; i++) {
        calendar.appendChild(
            document.createElement("div")
        );
    }

    for (let day = 1; day <= lastDate; day++) {
        const key = dateKey(
            new Date(year, month, day)
        );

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

// 선택한 날짜의 과목별 공부 시간 표시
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

        empty.textContent =
            "이 날짜에는 공부 기록이 없어요.";

        details.appendChild(empty);

        return;
    }

    for (const [subject, seconds] of entries) {
        const line = document.createElement("p");

        line.textContent =
            `${subject}: ${formatTime(seconds)}`;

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

// 페이지 초기화
async function initialize() {
    $("start").addEventListener("click", startTimer);
    $("pause").addEventListener("click", pauseTimer);
    $("reset").addEventListener("click", resetTimer);

    // 과목 빠른 선택
    document.querySelectorAll(".subject-chip").forEach(button => {
        button.addEventListener("click", () => {
            if (!activeSession && !busy) {
                $("subject").value = button.dataset.subject;
            }
        });
    });

    // 이전 달
    $("prevMonth").addEventListener("click", () => {
        calendarMonth.setMonth(
            calendarMonth.getMonth() - 1
        );

        renderCalendar();
    });

    // 다음 달
    $("nextMonth").addEventListener("click", () => {
        calendarMonth.setMonth(
            calendarMonth.getMonth() + 1
        );

        renderCalendar();
    });

    // 로그인 확인
    const { data, error } = await db.auth.getSession();

    if (error) {
        showMessage("로그인 확인 실패: " + error.message);
        return;
    }

    if (!data.session) {
        showMessage(
            "공부 기록을 사용하려면 먼저 메인 페이지에서 로그인해 주세요."
        );

        $("start").disabled = true;
        $("pause").disabled = true;
        $("reset").disabled = true;

        return;
    }

    user = data.session.user;

    try {
        await loadRecords();
        await loadActiveSession();

        renderStats();
        renderCalendar();

        showMessage("공부 기록을 불러왔어요!");
    } catch (error) {
        showMessage(
            "기록 불러오기 실패: " + error.message
        );
    }
}

initialize();
