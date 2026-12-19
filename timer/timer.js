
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

function showMessage(message) {
    $("message").textContent = message;
}

function setButtons(running) {
    $("start").disabled = running || busy;
    $("pause").disabled = !running || busy;
    $("reset").disabled = !running || busy;
    $("subject").disabled = running || busy;
}

function updateTimer() {
    if (activeSession) {
        $("timer").textContent = formatTime(elapsedSeconds(activeSession));
        $("timerStatus").textContent =
            `${activeSession.subject} 공부 중`;
    } else {
        $("timer").textContent = "00:00:00.0";
        $("timerStatus").textContent =
            "과목을 입력하고 시작해 보세요.";
    }
}

function startTicker() {
    clearInterval(ticker);
    ticker = setInterval(() => {
        updateTimer();
        renderStats();
        renderCalendar();
    }, 100);
}

async function loadRecords() {
    const { data, error } = await db
        .from("study_sessions")
        .select("id, subject, started_at, ended_at, duration_seconds")
        .eq("user_id", user.id)
        .order("started_at", { ascending: false });

    if (error) throw error;
    records = data || [];
}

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

    if (activeSession) startTicker();
}

async function refreshData() {
    await loadRecords();
    renderStats();
    renderCalendar();
}

async function startTimer() {
    if (busy || activeSession) return;

    const subject = $("subject").value.trim();

    if (!subject) {
        showMessage("먼저 공부할 과목을 입력해 주세요.");
        $("subject").focus();
        return;
    }

    busy = true;
    setButtons(false);
    showMessage("타이머를 시작하는 중...");

    const { data, error } = await db
        .from("study_sessions")
        .insert({
            user_id: user.id,
            subject,
            started_at: new Date().toISOString(),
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
    await refreshData();
}

async function pauseTimer() {
    if (!activeSession || busy) return;

    busy = true;
    setButtons(true);

    const end = new Date();
    const duration = elapsedSeconds(activeSession);

    const { error } = await db
        .from("study_sessions")
        .update({
            ended_at: end.toISOString(),
            duration_seconds: Math.round(duration * 10) / 10
        })
        .eq("id", activeSession.id)
        .eq("user_id", user.id);

    busy = false;

    if (error) {
        setButtons(true);
        showMessage("저장 실패: " + error.message);
        return;
    }

    clearInterval(ticker);
    ticker = null;
    activeSession = null;
    setButtons(false);
    updateTimer();
    showMessage("공부 시간이 저장됐어요!");
    await refreshData();
}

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

function getDailyTotals() {
    const totals = {};

    for (const record of records) {
        const start = new Date(record.started_at);
        const end = record.ended_at
            ? new Date(record.ended_at)
            : new Date();

        if (Number.isNaN(start.getTime()) || end <= start) continue;

        let cursor = new Date(start);

        while (cursor < end) {
            const nextDay = new Date(cursor);
            nextDay.setHours(24, 0, 0, 0);

            const segmentEnd = nextDay < end ? nextDay : end;
            const key = dateKey(cursor);
            const seconds = (segmentEnd - cursor) / 1000;

            if (!totals[key]) totals[key] = {};
            totals[key][record.subject] =
                (totals[key][record.subject] || 0) + seconds;

            cursor = segmentEnd;
        }
    }

    return totals;
}

function renderStats() {
    const subjectTotals = {};

    for (const record of records) {
        const seconds = record.ended_at
            ? Number(record.duration_seconds) || 0
            : elapsedSeconds(record);

        subjectTotals[record.subject] =
            (subjectTotals[record.subject] || 0) + seconds;
    }

    if (activeSession && !records.some(r => r.id === activeSession.id)) {
        subjectTotals[activeSession.subject] =
            (subjectTotals[activeSession.subject] || 0) +
            elapsedSeconds(activeSession);
    }

    const entries = Object.entries(subjectTotals)
        .sort((a, b) => b[1] - a[1]);

    $("subjectStats").innerHTML = "";

    if (entries.length === 0) {
        $("subjectStats").textContent = "아직 공부 기록이 없어요.";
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

    const total = entries.reduce((sum, item) => sum + item[1], 0);
    $("totalTime").textContent = formatTime(total);
}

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
        const daySubjects = dailyTotals[key] || {};
        const total = Object.values(daySubjects)
            .reduce((sum, value) => sum + value, 0);

        const cell = document.createElement("button");
        cell.className = "calendar-cell";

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
        empty.textContent = "이 날짜에는 공부 기록이 없어요.";
        details.appendChild(empty);
        return;
    }

    for (const [subject, seconds] of entries) {
        const line = document.createElement("p");
        line.textContent = `${subject}: ${formatTime(seconds)}`;
        details.appendChild(line);
    }

    const total = entries.reduce((sum, item) => sum + item[1], 0);
    const totalLine = document.createElement("strong");
    totalLine.textContent = `총 공부 시간: ${formatTime(total)}`;
    details.appendChild(totalLine);
}

async function initialize() {
    $("start").addEventListener("click", startTimer);
    $("pause").addEventListener("click", pauseTimer);
    $("reset").addEventListener("click", resetTimer);

    document.querySelectorAll(".subject-chip").forEach(button => {
        button.addEventListener("click", () => {
            if (!activeSession) {
                $("subject").value = button.dataset.subject;
            }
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

    const { data, error } = await db.auth.getSession();

    if (error) {
        showMessage("로그인 확인 실패: " + error.message);
        return;
    }

    if (!data.session) {
        showMessage("공부 기록을 사용하려면 먼저 메인 페이지에서 로그인해 주세요.");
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
        showMessage("기록 불러오기 실패: " + error.message);
    }
}

initialize();
