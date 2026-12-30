const DIET_ORDER = ["vegan", "plant", "friendly"];

const els = {
  form: document.getElementById("eat-search"),
  search: document.getElementById("search"),
  recipeForm: document.getElementById("recipe-search"),
  recipeSearch: document.getElementById("recipe-query"),
  dietChips: document.getElementById("diet-chips"),
  categoryChips: document.getElementById("category-chips"),
  areaChips: document.getElementById("area-chips"),
  status: document.getElementById("filter-status"),
};

function recipesUrl() {
  const params = new URLSearchParams();
  const query = els.recipeSearch.value.trim();
  if (query) params.set("q", query);
  const search = params.toString();
  return search ? `/recipes/?${search}` : "/recipes/";
}

function veganUrl(filters) {
  const params = new URLSearchParams();
  const query = els.search.value.trim();
  if (query) params.set("q", query);
  Object.entries(filters).forEach(([key, value]) => {
    if (value && value !== "all") params.set(key, value);
  });
  const search = params.toString();
  return search ? `/vegan/?${search}` : "/vegan/";
}

function chipLink(label, group, value) {
  const link = document.createElement("a");
  link.className = "chip";
  link.href = veganUrl({ [group]: value });
  link.textContent = label;
  link.dataset.group = group;
  link.dataset.value = value;
  return link;
}

function renderChips(metadata) {
  const { dietLabels } = metadata;
  els.dietChips.replaceChildren(
    chipLink("All", "diet", "all"),
    ...DIET_ORDER.map((key) => chipLink(dietLabels[key], "diet", key))
  );
  els.categoryChips.replaceChildren(
    chipLink("All", "category", "all"),
    ...metadata.categories.map((label) => chipLink(label, "category", label))
  );
  els.areaChips.replaceChildren(
    chipLink("All", "area", "all"),
    ...metadata.areas.map((label) => chipLink(label, "area", label))
  );
  els.status.hidden = true;
}

function onChipClick(event) {
  const chip = event.target.closest(".chip");
  if (!chip) return;
  event.preventDefault();
  window.location.href = veganUrl({ [chip.dataset.group]: chip.dataset.value });
}

function refreshChipHrefs() {
  document.querySelectorAll(".chip").forEach((chip) => {
    chip.href = veganUrl({ [chip.dataset.group]: chip.dataset.value });
  });
}

els.dietChips.addEventListener("click", onChipClick);
els.categoryChips.addEventListener("click", onChipClick);
els.areaChips.addEventListener("click", onChipClick);
els.search.addEventListener("input", refreshChipHrefs);
els.form.addEventListener("submit", (event) => {
  event.preventDefault();
  window.location.href = veganUrl({});
});

els.recipeForm.addEventListener("submit", (event) => {
  event.preventDefault();
  window.location.href = recipesUrl();
});

fetch("/vegan/spots.json?v=8")
  .then((response) => {
    if (!response.ok) throw new Error("Could not load filters");
    return response.json();
  })
  .then((data) => renderChips(data.metadata))
  .catch(() => {
    els.status.textContent = "Filters could not be loaded. Search still opens the restaurant list.";
  });
