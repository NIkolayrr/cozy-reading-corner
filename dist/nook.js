const scenes = {
  starlit: {
    name: "The Starlit Court",
    icon: "☾",
    description: "A candlelit library with a velvet sofa and an arched window overlooking a moonlit mountain city."
  },
  woodland: {
    name: "The Enchanted Wood",
    icon: "✧",
    description: "A candlelit library with a velvet sofa and an arched window overlooking a golden stream in a lush woodland."
  },
  rain: {
    name: "The Rainy Academy",
    icon: "☂",
    description: "A candlelit library with a velvet sofa and an arched window overlooking a rainy town with slate roofs and stone spires."
  }
};

const storageKey = "cozy-reading-corner/current-read";
const room = document.querySelector("#room");
const roomArt = document.querySelector("#room-art");
const pictures = document.querySelectorAll("[data-picture]");
const moodButtons = document.querySelectorAll(".mood-card");
const sceneName = document.querySelector("#scene-name");
const sceneIcon = document.querySelector("#scene-icon");
const sceneBook = document.querySelector("#scene-book");
const status = document.querySelector("#nook-status");
const bookDialog = document.querySelector("#book-dialog");
const bookForm = document.querySelector("#book-form");
const bookTitle = document.querySelector("#book-title");
const bookGenre = document.querySelector("#book-genre");

let currentRead = loadCurrentRead();
let activeMood = currentRead.mood;

function loadCurrentRead() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved && Object.hasOwn(scenes, saved.mood) && typeof saved.title === "string") {
      return { title: saved.title.slice(0, 160), mood: saved.mood };
    }
  } catch {
    // The preview still works when browser storage is unavailable.
  }
  return { title: "", mood: "starlit" };
}

function updateRoom(mood) {
  activeMood = mood;
  const scene = scenes[mood];
  const title = mood === currentRead.mood ? currentRead.title : "";
  document.documentElement.dataset.mood = mood;
  roomArt.setAttribute("aria-label", scene.description);
  sceneName.textContent = scene.name;
  sceneIcon.textContent = scene.icon;
  sceneBook.textContent = title ? `Reading ${title}` : "";
  sceneBook.hidden = !title;

  for (const picture of pictures) {
    picture.classList.toggle("is-visible", picture.dataset.picture === mood);
  }
  for (const button of moodButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.mood === mood));
  }
}

function showRoom() {
  room.focus({ preventScroll: true });
  const visibleRoom = room.getBoundingClientRect();
  if (visibleRoom.top < 0 || visibleRoom.bottom > window.innerHeight) {
    room.scrollIntoView({ block: "center" });
  }
}

for (const button of moodButtons) {
  button.addEventListener("click", () => {
    updateRoom(button.dataset.mood);
    status.textContent = `Outside your window, ${scenes[activeMood].name}.`;
    showRoom();
  });
}

for (const button of document.querySelectorAll("[data-open-book]")) {
  button.addEventListener("click", () => {
    bookTitle.value = currentRead.title;
    bookGenre.value = currentRead.title ? currentRead.mood : activeMood;
    bookDialog.showModal();
  });
}

document.querySelector("#close-dialog").addEventListener("click", () => bookDialog.close());

bookForm.addEventListener("submit", (event) => {
  event.preventDefault();
  currentRead = { title: bookTitle.value.trim(), mood: bookGenre.value };
  try {
    localStorage.setItem(storageKey, JSON.stringify(currentRead));
  } catch {
    // Keep the new setting for this visit when the browser blocks storage.
  }
  bookDialog.close();
  updateRoom(currentRead.mood);
  status.textContent = `Your nook now overlooks ${scenes[activeMood].name}.`;
  showRoom();
});

updateRoom(activeMood);

