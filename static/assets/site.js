const dropdowns = [...document.querySelectorAll(".primary-nav .dropdown")];

for (const dropdown of dropdowns) {
  dropdown.addEventListener("toggle", () => {
    if (!dropdown.open) return;

    for (const other of dropdowns) {
      if (other !== dropdown) other.open = false;
    }
  });
}

document.addEventListener("click", (event) => {
  for (const dropdown of dropdowns) {
    if (dropdown.open && !dropdown.contains(event.target)) dropdown.open = false;
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;

  const openDropdown = dropdowns.find((dropdown) => dropdown.open);
  if (!openDropdown) return;

  openDropdown.open = false;
  if (openDropdown.contains(document.activeElement)) {
    openDropdown.querySelector("summary").focus();
  }
});

const randomLink = document.querySelector("[data-random-project]");

if (randomLink) {
  const projects = JSON.parse(randomLink.dataset.randomProject);

  randomLink.addEventListener("click", (event) => {
    if (event.defaultPrevented || !projects.length) return;

    const index = Math.floor(Math.random() * projects.length);
    randomLink.href = projects[index];
  });
}

const greeting = document.querySelector(".greeting-art");
if (greeting) {
  function replayWave() {
    const letters = greeting.getAnimations({ subtree: true });
    if (letters.some(animation => animation.playState === "running")) return;
    for (const animation of letters) animation.play();
  }
  greeting.addEventListener("pointerenter", replayWave);
  greeting.addEventListener("click", replayWave);
}
