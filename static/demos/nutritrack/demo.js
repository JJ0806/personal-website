const find = selector => document.querySelector(selector);
const form = find("form");
const foods = ["Vegetables", "Fruits", "Seafood", "Fish", "Grains", "Nuts/Seeds", "Red Meat", "Poultry", "Eggs"];
foods.forEach((name, i) => {
  const label = document.createElement("label");
  const input = document.createElement("input");
  input.type = "checkbox";
  input.defaultChecked = [0, 1, 4, 5, 8].includes(i);
  label.append(input, name);
  find("fieldset").append(label);
});

// Imported scores are independent of the questionnaire, just as in Room.
const scores = [
  ["Discretionary", 5], ["Vegetables", 8], ["Fruit", 9], ["Grains & cereals", 6],
  ["Wholegrains", 5], ["Meat & alternatives", 8], ["Dairy & alternatives", 6],
  ["Sodium", 5], ["Alcohol", 5, 5], ["Water", 4, 5], ["Sugar", 7], ["Unsaturated fat", 8]
];
for (const [name, value, max = 10] of scores) {
  const row = document.createElement("label");
  row.innerHTML = name + '<progress value="' + value + '" max="' + max + '"></progress> ' + value + '/' + max;
  find("#scores").append(row);
}

const fruitSamples = {
  Apple: [52, 13.8, 10.4, 0.3],
  Banana: [89, 22.8, 12.2, 1.1],
  Orange: [47, 11.8, 9.4, 0.9]
};
function showFruit() {
  const [kcal, carbs, sugar, protein] = fruitSamples[find("#fruit").value];
  find("#calories").textContent = kcal + " kcal";
  find("#nutrients").innerHTML = "<dt>Carbohydrates</dt><dd>" + carbs + " g</dd>" +
    "<dt>Sugars</dt><dd>" + sugar + " g</dd><dt>Protein</dt><dd>" + protein + " g</dd>";
}
find("#fruit").addEventListener("change", showFruit);
showFruit();

function updateProfile() {
  find("#profile").textContent = form.elements.persona.value + " · Biggest meal at " + form.elements.meal.value;
}
updateProfile();

function show(page) {
  form.reset();
  find("#status").textContent = "";
  for (const section of document.querySelectorAll("section")) section.hidden = section.id !== page;
  for (const button of document.querySelectorAll("nav button")) {
    button.setAttribute("aria-current", button.dataset.page === page ? "page" : "false");
  }
  find(".screens").scrollTop = 0;
  const heading = find("#" + page + " h2");
  heading.tabIndex = -1;
  heading.focus({preventScroll:true});
}
for (const button of document.querySelectorAll("[data-page]")) {
  button.addEventListener("click", () => show(button.dataset.page));
}
form.addEventListener("submit", event => {
  event.preventDefault();
  for (const input of form.querySelectorAll("input")) {
    if (input.type === "checkbox") input.defaultChecked = input.checked;
    else input.defaultValue = input.value;
  }
  for (const option of form.elements.persona.options) option.defaultSelected = option.selected;
  show("home");
  updateProfile();
  find("#status").textContent = "Saved for this demo. The imported score stays the same.";
});
