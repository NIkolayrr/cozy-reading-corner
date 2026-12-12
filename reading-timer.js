const timerForm = document.querySelector("#reading-timer");
const startButton = document.querySelector("#start-reading");
const session = document.querySelector("#reading-session");
const sessionMood = document.querySelector("#reading-session-mood");
const sessionTimeValue = document.querySelector("#reading-session-time-value");
const sessionDigits = document.querySelector("#reading-session-digits");
const sessionProgress = document.querySelector("#reading-session-progress");
const sessionStatus = document.querySelector("#reading-session-status");
const pauseButton = document.querySelector("#reading-session-pause");
const endButton = document.querySelector("#reading-session-close");
const doneButton = document.querySelector("#reading-session-done");
const readingBookLink = document.querySelector("#reading-book-link");
const sessionBookTitle = document.querySelector("#reading-session-book");
const sessionBookForm = document.querySelector("#session-book-progress");
const sessionBookFeedback = document.querySelector("#session-book-feedback");
const moodArtwork = document.querySelector(".hero-art");
const motionControl = document.querySelector("#pause-motion");
const motionButton = document.querySelector(".motion-button");
const pageTitle = document.title;
const bookForTimer = readingLibrary.getBook(new URLSearchParams(location.search).get("book"));

if (bookForTimer) {
  readingBookLink.href = `bookshelf.html?${new URLSearchParams({ book: bookForTimer.id })}`;
  readingBookLink.textContent = `Reading ${bookForTimer.title}`;
  readingBookLink.hidden = false;
  sessionBookTitle.textContent = bookForTimer.title;
  sessionBookTitle.hidden = false;
}

let remainingMs = 0;
let deadline = null;
let nextTick;
let displayedSeconds = null;
let chimeAudio;
let sessionAnalyticsParameters;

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

function createClockDigit(digit, previous) {
  const element = document.createElement("span");
  element.className = "reading-session-digit";
  element.dataset.digit = digit;
  if (previous !== undefined) element.dataset.previous = previous;
  return element;
}

function renderClock(seconds) {
  if (seconds === displayedSeconds) return;

  const totalMinutes = Math.floor(seconds / 60);
  const showHours = sessionProgress.max >= 3_600_000;
  const hours = showHours ? `${Math.floor(totalMinutes / 60)}:` : "";
  const minutes = String(totalMinutes % 60).padStart(2, "0");
  const clock = `${hours}${minutes}:${String(seconds % 60).padStart(2, "0")}`;
  const previous = sessionTimeValue.textContent;
  const animate = displayedSeconds === seconds + 1;

  displayedSeconds = seconds;
  sessionTimeValue.textContent = clock;

  if (!animate) {
    sessionDigits.replaceChildren(...Array.from(clock, (digit) => createClockDigit(digit)));
    return;
  }

  for (const [index, digit] of Array.from(clock).entries()) {
    if (digit !== previous[index]) {
      sessionDigits.children[index].replaceWith(createClockDigit(digit, previous[index]));
    }
  }
}

function renderTimer() {
  if (!session.open) return;

  if (deadline !== null) remainingMs = Math.max(0, deadline - Date.now());

  renderClock(Math.ceil(remainingMs / 1000));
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

  const book = bookForTimer && readingLibrary.getBook(bookForTimer.id);
  if (book) {
    readingLibrary.preparePageInput(sessionBookForm.elements.page, book);
    sessionBookForm.hidden = false;
  }

  if (moveFocus) doneButton.focus({ preventScroll: true });
  playCompletionChime();
  trackReadingEvent("reading_timer_completed", sessionAnalyticsParameters);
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
  const durationMinutes = timerForm.elements.minutes.valueAsNumber;
  sessionAnalyticsParameters = { mood: selectedMood.value, duration_minutes: durationMinutes };
  remainingMs = durationMinutes * 60_000;
  displayedSeconds = null;
  sessionProgress.max = remainingMs;
  sessionProgress.value = 0;
  session.classList.remove("is-complete");
  pauseButton.hidden = false;
  endButton.hidden = false;
  doneButton.hidden = true;
  sessionBookForm.hidden = true;
  sessionBookFeedback.textContent = "";

  session.prepend(moodArtwork);
  session.append(motionControl, motionButton);
  session.showModal();
  resumeTimer();
  trackReadingEvent("reading_timer_started", sessionAnalyticsParameters);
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

sessionBookForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!bookForTimer) return;

  try {
    const book = readingLibrary.setPage(bookForTimer.id, sessionBookForm.elements.page.valueAsNumber);
    sessionBookFeedback.textContent = `Saved page ${book.page}.`;
  } catch (error) {
    sessionBookFeedback.textContent = error.name === "Error" ? error.message : "Couldn’t save your progress in this browser.";
  }
});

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
