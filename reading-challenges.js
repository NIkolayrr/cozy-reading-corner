(() => {
  const challenges = [
    { id: "holiday", title: "Holiday read", prompt: "Pick a book set during a holiday or celebration." },
    { id: "romance", title: "A little romance", prompt: "Let your next read be a romance or a story with a love story at its heart." },
    { id: "second-chance", title: "A second chance", prompt: "Pick a book you started but put down and still want to finish." },
    { id: "short", title: "Small but mighty", prompt: "Choose a book under 250 pages." },
    { id: "cover", title: "By its cover", prompt: "Pick the book whose cover draws your eye first." },
    { id: "oldest", title: "The long wait", prompt: "Choose the unread book that has been on your shelf the longest." },
    { id: "new-author", title: "A new voice", prompt: "Pick a book by an author you’ve never read before." },
    { id: "genre", title: "Out of habit", prompt: "Choose a book in a genre you rarely reach for." },
    { id: "reread", title: "An old friend", prompt: "Reread a book you loved the first time around." },
    { id: "series", title: "The first chapter", prompt: "Start the first book in a series you’ve been meaning to try." },
    { id: "faraway", title: "Someplace new", prompt: "Pick a story set somewhere you’ve never been." },
    { id: "opening-line", title: "First line wins", prompt: "Read the opening line of two unread books. Start the one that makes you want another sentence." },
  ];

  const storageKey = "cozy-reading-corner-challenge";
  const drawButton = document.querySelector("#draw-reading-challenge");
  const dialog = document.querySelector("#reading-challenge-dialog");
  const card = document.querySelector("#challenge-card");
  const title = document.querySelector("#reading-challenge-title");
  const prompt = document.querySelector("#reading-challenge-prompt");
  const kept = document.querySelector("#kept-challenge");
  const keptTitle = document.querySelector("#kept-challenge-title");
  const keptPrompt = document.querySelector("#kept-challenge-prompt");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  let remaining = [...challenges];
  let current;
  let flip;

  function draw() {
    if (!remaining.length) remaining = challenges.filter((challenge) => challenge !== current);
    const index = Math.floor(Math.random() * remaining.length);
    [current] = remaining.splice(index, 1);
    title.textContent = current.title;
    prompt.textContent = current.prompt;

    flip?.cancel();
    if (!reducedMotion.matches) {
      flip = card.animate(
        [{ transform: "rotateY(-180deg) scale(0.94)" }, { transform: "rotateY(0deg) scale(1)" }],
        { duration: 540, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
      );
    }
  }

  function readKeptChallenge() {
    try {
      const savedId = localStorage.getItem(storageKey);
      return challenges.find((challenge) => challenge.id === savedId);
    } catch {
      return undefined;
    }
  }

  function renderKept(challenge) {
    kept.hidden = !challenge;
    keptTitle.textContent = challenge?.title ?? "";
    keptPrompt.textContent = challenge?.prompt ?? "";
  }

  function keep(challenge) {
    renderKept(challenge);
    try {
      if (challenge) localStorage.setItem(storageKey, challenge.id);
      else localStorage.removeItem(storageKey);
    } catch {
      // The selected challenge is still available for the current visit.
    }
  }

  drawButton.addEventListener("click", () => {
    dialog.showModal();
    draw();
  });
  document.querySelector("#draw-another-challenge").addEventListener("click", draw);
  document.querySelector("#close-reading-challenge").addEventListener("click", () => dialog.close());
  document.querySelector("#keep-reading-challenge").addEventListener("click", () => {
    keep(current);
    dialog.close();
  });
  document.querySelector("#clear-reading-challenge").addEventListener("click", () => {
    keep(undefined);
    drawButton.focus();
  });
  dialog.addEventListener("close", () => flip?.cancel());
  window.addEventListener("storage", (event) => {
    if (event.key === storageKey || event.key === null) renderKept(readKeptChallenge());
  });

  renderKept(readKeptChallenge());
})();
