const state = {
  recipes: [],
  selectedId: "",
  query: "",
};

const els = {
  submitLink: document.getElementById("submit-link"),
  status: document.getElementById("recipe-status"),
  search: document.getElementById("search"),
  list: document.getElementById("recipe-list"),
  detail: document.getElementById("recipe-detail"),
  credit: document.getElementById("recipe-credit"),
  title: document.getElementById("recipe-title"),
  ingredients: document.getElementById("recipe-ingredients"),
  steps: document.getElementById("recipe-steps"),
};

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];

    if (quoted) {
      if (char === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }

  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

function lines(value) {
  return String(value || "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*[-*]\s*/, "").trim())
    .filter(Boolean);
}

function recipesFromCsv(text) {
  const rows = parseCsv(text);
  if (!rows.length) return [];
  const headers = rows[0].map((header) => header.trim());
  const index = {
    id: headers.indexOf("Published ID"),
    title: headers.indexOf("Title"),
    ingredients: headers.indexOf("Ingredients"),
    steps: headers.indexOf("Steps"),
    credit: headers.indexOf("Credit"),
  };

  return rows
    .slice(1)
    .map((row) => ({
      id: String(row[index.id] || "").trim(),
      title: String(row[index.title] || "").trim(),
      ingredients: lines(row[index.ingredients]),
      steps: lines(row[index.steps]),
      credit: String(row[index.credit] || "").trim(),
    }))
    .filter((recipe) => recipe.id && recipe.title);
}

function matches(recipe, query) {
  if (!query) return true;
  const haystack = [recipe.title, recipe.credit, recipe.ingredients.join(" "), recipe.steps.join(" ")]
    .join(" ")
    .toLowerCase();
  return haystack.includes(query);
}

function visibleRecipes() {
  const query = state.query.trim().toLowerCase();
  return state.recipes.filter((recipe) => matches(recipe, query));
}

function renderList() {
  const recipes = visibleRecipes();
  els.list.replaceChildren();

  if (!state.recipes.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "No recipes have been approved yet.";
    els.list.append(empty);
    els.detail.hidden = true;
    els.status.textContent = "No approved recipes yet.";
    return;
  }

  if (!recipes.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "No recipes match that search.";
    els.list.append(empty);
    els.detail.hidden = true;
    els.status.textContent = "No matching recipes.";
    return;
  }

  if (!recipes.some((recipe) => recipe.id === state.selectedId)) {
    state.selectedId = recipes[0].id;
  }

  recipes.forEach((recipe) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "recipe-card";
    button.setAttribute("role", "listitem");
    button.dataset.id = recipe.id;
    if (recipe.id === state.selectedId) button.setAttribute("aria-current", "true");

    const title = document.createElement("strong");
    title.textContent = recipe.title;
    button.append(title);

    if (recipe.credit) {
      const credit = document.createElement("span");
      credit.textContent = recipe.credit;
      button.append(credit);
    }

    button.addEventListener("click", () => {
      state.selectedId = recipe.id;
      render();
    });
    els.list.append(button);
  });

  els.status.textContent =
    recipes.length === 1 ? "1 recipe" : recipes.length + " recipes";
}

function renderDetail() {
  const recipe = visibleRecipes().find((item) => item.id === state.selectedId);
  if (!recipe) {
    els.detail.hidden = true;
    return;
  }

  els.detail.hidden = false;
  els.title.textContent = recipe.title;
  if (recipe.credit) {
    els.credit.hidden = false;
    els.credit.textContent = recipe.credit;
  } else {
    els.credit.hidden = true;
    els.credit.textContent = "";
  }

  els.ingredients.replaceChildren();
  recipe.ingredients.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    els.ingredients.append(li);
  });

  els.steps.replaceChildren();
  recipe.steps.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    els.steps.append(li);
  });
}

function render() {
  renderList();
  renderDetail();
}

function readQueryFromUrl() {
  const query = (new URLSearchParams(window.location.search).get("q") || "").trim();
  els.search.value = query;
  state.query = query;
  return Boolean(query);
}

async function loadRecipes() {
  const config = window.RECIPE_CONFIG || {};
  if (config.submitUrl) {
    els.submitLink.href = config.submitUrl;
  } else {
    els.submitLink.hidden = true;
  }

  if (!config.publishedCsvUrl) {
    els.status.textContent = "Recipes are not connected yet.";
    return;
  }

  try {
    const response = await fetch(config.publishedCsvUrl, { cache: "no-store" });
    if (!response.ok) throw new Error("Could not load recipes");
    state.recipes = recipesFromCsv(await response.text());
    render();
  } catch (error) {
    els.status.textContent = "Recipes could not be loaded right now.";
    els.list.replaceChildren();
    els.detail.hidden = true;
  }
}

const openedWithQuery = readQueryFromUrl();

els.search.addEventListener("input", () => {
  state.query = els.search.value;
  render();
});

loadRecipes().then(() => {
  if (openedWithQuery) {
    document.getElementById("recipes")?.scrollIntoView({ block: "start" });
  }
});
