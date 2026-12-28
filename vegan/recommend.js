(() => {
  const SECRET = "haleigh";
  const RECIPIENT = "dodgees2+website@gmail.com";

  const dialog = document.getElementById("recommend");
  const form = document.getElementById("recommend-form");
  const closeButton = document.getElementById("recommend-close");
  const existingField = document.getElementById("recommend-existing-field");
  const existing = document.getElementById("recommend-existing");
  const newField = document.getElementById("recommend-new-field");
  const newName = document.getElementById("recommend-new");
  const whereField = document.getElementById("recommend-where-field");
  const where = document.getElementById("recommend-where");
  const detailsLabel = document.getElementById("recommend-details-label");
  const details = document.getElementById("recommend-details");
  const submitter = document.getElementById("recommend-name");
  const fallback = document.getElementById("recommend-fallback");
  const fallbackLink = document.getElementById("recommend-link");
  const copyButton = document.getElementById("recommend-copy");
  const search = document.getElementById("search");

  document.getElementById("recommend-address").textContent = RECIPIENT;

  let typed = "";
  let lastMessage = "";

  function kind() {
    return form.elements.kind.value;
  }

  function syncKind() {
    const isFix = kind() === "fix";
    existingField.hidden = !isFix;
    existing.disabled = !isFix;
    newField.hidden = isFix;
    whereField.hidden = isFix;
    newName.disabled = isFix;
    newName.required = !isFix;
    detailsLabel.textContent = isFix ? "What should change?" : "What's good there for vegans?";
    details.placeholder = isFix
      ? "Hours, menu changes, a closure…"
      : "Dishes to try and anything to watch out for";
    fallback.hidden = true;
  }

  function fillPlaces() {
    if (existing.options.length || !state.data) return;
    existing.append(new Option("Choose a place", ""));
    [...state.data.spots]
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((spot) => existing.append(new Option(spot.name, spot.name)));
    existing.append(new Option("The page in general", "The page in general"));
  }

  function openDialog() {
    if (dialog.open) return;
    typed = "";
    if (search.value.toLowerCase().includes(SECRET.slice(0, -1))) {
      search.value = "";
      search.dispatchEvent(new Event("input"));
    }
    fillPlaces();
    if (!existing.options.length) {
      form.elements.kind.value = "new";
      syncKind();
    }
    dialog.showModal();
  }

  document.addEventListener("keydown", (event) => {
    if (dialog.open || event.ctrlKey || event.metaKey || event.altKey) return;
    if (!event.key || event.key.length !== 1) return;
    typed = (typed + event.key.toLowerCase()).slice(-SECRET.length);
    if (typed === SECRET) {
      event.preventDefault();
      openDialog();
    }
  });

  // Mobile keyboards often omit key values, so also watch the search box.
  search.addEventListener("input", () => {
    if (search.value.toLowerCase().includes(SECRET)) openDialog();
  });

  form.addEventListener("change", (event) => {
    if (event.target.name === "kind") syncKind();
  });

  closeButton.addEventListener("click", () => dialog.close());

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const isFix = kind() === "fix";
    const place = (isFix ? existing.value : newName.value).trim();
    const subject = `Vegan Omaha: ${isFix ? "fix for" : "new place"} ${place}`;
    const lines = [`Type: ${isFix ? "Fix" : "New place"}`, `Place: ${place}`];
    if (!isFix && where.value.trim()) lines.push(`Address or website: ${where.value.trim()}`);
    lines.push("", details.value.trim());
    if (submitter.value.trim()) lines.push("", `From: ${submitter.value.trim()}`);
    const body = lines.join("\r\n");

    const recipient = RECIPIENT.replaceAll("+", "%2B");
    const href = `mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    lastMessage = `${subject}\n\n${body}`;
    fallbackLink.href = href;
    copyButton.textContent = "Copy message";
    fallback.hidden = false;
    window.location.href = href;
  });

  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(lastMessage);
      copyButton.textContent = "Copied";
    } catch {
      copyButton.textContent = "Copy failed";
    }
  });
})();
