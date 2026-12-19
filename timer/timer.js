
let seconds = 0;
let interval = null;

const timer = document.getElementById("timer");

function updateTimer() {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    timer.textContent =
        String(hours).padStart(2, "0") + ":" +
        String(minutes).padStart(2, "0") + ":" +
        String(secs).padStart(2, "0");
}

document.getElementById("start").onclick = () => {
    if (interval !== null) return;

    interval = setInterval(() => {
        seconds++;
        updateTimer();
    }, 1000);
};

document.getElementById("pause").onclick = () => {
    clearInterval(interval);
    interval = null;
};

document.getElementById("reset").onclick = () => {
    clearInterval(interval);
    interval = null;
    seconds = 0;
    updateTimer();
};

updateTimer();
