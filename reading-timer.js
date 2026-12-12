const timerForm = document.querySelector("#reading-timer");
const startButton = document.querySelector("#start-reading");
const session = document.querySelector("#reading-session");
const sessionMood = document.querySelector("#reading-session-mood");
const sessionTime = document.querySelector("#reading-session-time");
const sessionProgress = document.querySelector("#reading-session-progress");
const sessionStatus = document.querySelector("#reading-session-status");
const pauseButton = document.querySelector("#reading-session-pause");
const endButton = document.querySelector("#reading-session-close");
const doneButton = document.querySelector("#reading-session-done");
const moodArtwork = document.querySelector(".hero-art");
const motionControl = document.querySelector("#pause-motion");
const motionButton = document.querySelector(".motion-button");
const pageTitle = document.title;

let remainingMs = 0;
let deadline = null;
let nextTick;
let chimeAudio;

function prepareChime() {
  if (!window.AudioContext) return;

  try {
    chimeAudio = new AudioContext();
    chimeAudio.resume().catch(() => {});
  } catch {
    chimeAudio = null;
  }
}

async function playCompletionChime() {
  const audio = chimeAudio;
  if (!audio) return;

  if (audio.state !== "running") {
    try {
      await audio.resume();
    } catch {
      return;
    }
  }

  if (audio !== chimeAudio || !session.open) return;

  const start = audio.currentTime + 0.02;
  for (const [frequency, delay] of [[523.25, 0], [659.25, 0.18]]) {
    const note = audio.createOscillator();
    const volume = audio.createGain();
    const noteStart = start + delay;
    const noteEnd = noteStart + 0.58;
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0.001, noteStart);
    volume.gain.linearRampToValueAtTime(0.13, noteStart + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.001, noteEnd);
    note.connect(volume);
    volume.connect(audio.destination);
    note.addEventListener("ended", () => volume.disconnect(), { once: true });
    note.start(noteStart);
    note.stop(noteEnd);
  }
}

function renderTimer() {
  if (!session.open) return;

  if (deadline !== null) remainingMs = Math.max(0, deadline - Date.now());

  const seconds = Math.ceil(remainingMs / 1000);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  if (sessionTime.textContent !== clock) {
    sessionTime.textContent = clock;
  }
  sessionProgress.value = sessionProgress.max - remainingMs;

  if (deadline === null) return;
  if (remainingMs > 0) {
    nextTick = window.setTimeout(renderTimer, remainingMs % 1000 || 1000);
    return;
  }

  deadline = null;
  const moveFocus = document.activeElement === pauseButton || document.activeElement === endButton;
  session.classList.add("is-complete");
  sessionStatus.textContent = "Time’s up!";
  document.title = `Time’s up! | ${pageTitle}`;
  pauseButton.hidden = true;
  endButton.hidden = true;
  doneButton.hidden = false;
  if (moveFocus) doneButton.focus({ preventScroll: true });
  playCompletionChime();
}

function resumeTimer() {
  deadline = Date.now() + remainingMs;
  pauseButton.textContent = "Pause";
  sessionStatus.textContent = "";
  renderTimer();
}

timerForm.addEventListener("submit", (event) => {
  event.preventDefault();
  prepareChime();

  const selectedMood = document.querySelector('input[name="mood"]:checked');
  sessionMood.replaceChildren(...selectedMood.labels[0].cloneNode(true).childNodes);
  remainingMs = timerForm.elements.minutes.valueAsNumber * 60_000;
  sessionProgress.max = remainingMs;
  sessionProgress.value = 0;
  session.classList.remove("is-complete");
  pauseButton.hidden = false;
  endButton.hidden = false;
  doneButton.hidden = true;

  session.prepend(moodArtwork);
  session.append(motionControl, motionButton);
  session.showModal();
  resumeTimer();
});

pauseButton.addEventListener("click", () => {
  if (deadline === null) {
    resumeTimer();
    return;
  }

  window.clearTimeout(nextTick);
  const now = Date.now();
  if (now >= deadline) {
    renderTimer();
    return;
  }

  remainingMs = deadline - now;
  deadline = null;
  pauseButton.textContent = "Resume";
  sessionStatus.textContent = "Paused";
  renderTimer();
});

endButton.addEventListener("click", () => session.close());
doneButton.addEventListener("click", () => session.close());

session.addEventListener("close", () => {
  window.clearTimeout(nextTick);
  deadline = null;
  chimeAudio?.close().catch(() => {});
  chimeAudio = null;
  document.title = pageTitle;
  session.before(moodArtwork, motionControl, motionButton);
  startButton.focus({ preventScroll: true });
});

document.addEventListener("visibilitychange", () => {
  if (!document.hidden && deadline !== null) {
    window.clearTimeout(nextTick);
    renderTimer();
  }
});
