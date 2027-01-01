const CARD_DEFAULTS = {
  goal: { width: 300, height: 282 },
  countdown: { width: 270, height: 205 },
  image: { width: 310, height: 248 },
  note: { width: 290, height: 205 },
};

const SAMPLE_IMAGE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 640 400'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' x2='1' y1='0' y2='1'%3E%3Cstop stop-color='%23b3d8c2'/%3E%3Cstop offset='1' stop-color='%23f4cba5'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='640' height='400' fill='url(%23g)'/%3E%3Ccircle cx='490' cy='95' r='46' fill='%23fff2c2'/%3E%3Cpath d='M0 300 150 160l115 120 90-95 285 215H0z' fill='%2382a98f'/%3E%3Cpath d='m160 400 180-215 200 215z' fill='%235b8069'/%3E%3C/svg%3E";

export const CARD_TYPES = ["goal", "countdown", "image", "note"];

export function formatGoalAmount(amount, currency) {
  const formatted = Number(amount).toLocaleString(currency === "INR" ? "en-IN" : undefined, {
    maximumFractionDigits: 2,
  });
  return currency === "INR" ? `₹${formatted}` : `${formatted} ${currency}`;
}

export function getInclusiveMonthCount(startMonth, endMonth) {
  const start = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(startMonth || "");
  const end = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(endMonth || "");
  if (!start || !end) return 0;
  const first = Number(start[1]) * 12 + Number(start[2]) - 1;
  const last = Number(end[1]) * 12 + Number(end[2]) - 1;
  return last >= first ? last - first + 1 : 0;
}

export function buildMonthlyMilestones(startMonth, endMonth, monthlyTarget, existing = []) {
  const count = getInclusiveMonthCount(startMonth, endMonth);
  if (!count) return [];
  const [year, firstMonth] = startMonth.split("-").map(Number);
  const oldMilestones = new Map(existing.map((milestone) => [milestone.month, milestone]));
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, firstMonth - 1 + index, 1));
    const month = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    return {
      month,
      amount: Number(monthlyTarget),
      checked: Boolean(oldMilestones.get(month)?.checked),
    };
  });
}

export function sumCheckedMonthlyAmounts(card) {
  return (Array.isArray(card.monthlyMilestones) ? card.monthlyMilestones : [])
    .reduce((sum, milestone) => sum + (milestone.checked ? Number(milestone.amount) || 0 : 0), 0);
}

function makeId(prefix = "card") {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function createDefaultCard(type, index = 0) {
  if (!CARD_TYPES.includes(type)) throw new Error(`Unknown card type: ${type}`);
  const defaults = CARD_DEFAULTS[type];
  const columns = typeof window !== "undefined" && window.innerWidth < 1120 ? 2 : 3;
  const column = index % columns;
  const row = Math.floor(index / columns);
  const card = {
    id: makeId(),
    type,
    x: 40 + column * 330,
    y: 40 + row * 300,
    width: defaults.width,
    height: defaults.height,
    zIndex: index + 1,
  };

  if (type === "goal") {
    return {
      ...card,
      title: "New goal",
      currentAmount: 0,
      targetAmount: 1000,
      currency: "INR",
      dueDate: null,
      startMonth: null,
      endMonth: null,
      monthlyTarget: null,
      monthlyMilestones: [],
      monthlyOffset: null,
      targetAmountManuallySet: false,
      checklist: [
        { id: makeId("task"), text: "Choose your next step", checked: false },
        { id: makeId("task"), text: "Make time for it", checked: false },
      ],
    };
  }
  if (type === "countdown") {
    return {
      ...card,
      title: "Something to look forward to",
      targetDate: "2027-01-01T00:00:00.000Z",
      checklist: [],
    };
  }
  if (type === "image") {
    return { ...card, src: SAMPLE_IMAGE, alt: "A peaceful mountain landscape", caption: "Keep the vision close.", checklist: [] };
  }
  return { ...card, text: "A small reminder for your future self.", color: "#fff2a8", checklist: [] };
}

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

function makeIconButton(label, action, testId, className = "") {
  const button = makeElement("button", `card-icon-button ${className}`, label);
  button.type = "button";
  button.setAttribute("aria-label", action === "edit" ? "Edit card" : "Delete card");
  button.dataset.action = action;
  button.dataset.testid = testId;
  return button;
}

function renderGoal(card, actions) {
  const body = makeElement("div", "card-body goal-body");
  body.append(makeElement("h3", "card-title", card.title));

  const target = Math.max(0, Number(card.targetAmount) || 0);
  const current = Math.max(0, Number(card.currentAmount) || 0);
  const progressMaximum = Math.max(1, target);
  const progressPercent = target > 0 ? Math.min(100, Math.round((current / target) * 100)) : current > 0 ? 100 : 0;
  const progress = makeElement("div", "goal-progress-copy");
  const amount = createGoalAmountButton(card, "currentAmount", current, actions);
  amount.classList.add("goal-amount");
  amount.dataset.progressAmount = "";
  const targetText = makeElement("span", "goal-target", "of ");
  const targetAmount = createGoalAmountButton(card, "targetAmount", target, actions);
  targetAmount.classList.add("goal-target-amount");
  targetText.append(targetAmount);
  const percent = makeElement("span", "goal-percent", `${progressPercent}%`);
  percent.dataset.progressPercent = "";
  progress.append(amount, targetText, percent);

  const slider = makeElement("input", "progress-slider");
  slider.type = "range";
  slider.min = "0";
  slider.max = String(progressMaximum);
  slider.step = progressMaximum >= 100 ? "1" : "0.01";
  slider.value = String(Math.min(current, progressMaximum));
  slider.setAttribute("aria-label", `Progress for ${card.title}`);
  slider.dataset.testid = `goal-progress-slider-${card.id}`;
  slider.addEventListener("input", () => actions.onProgressChange(card.id, Number(slider.value)));

  body.append(progress, slider);
  const checklist = Array.isArray(card.checklist) ? card.checklist : [];
  if (checklist.length) {
    const list = makeElement("ul", "checklist");
    for (const item of checklist) {
      const row = makeElement("li", "checklist-row");
      const label = makeElement("label", "checklist-label");
      const checkbox = makeElement("input", "checklist-checkbox");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(item.checked);
      checkbox.setAttribute("aria-label", item.text);
      checkbox.dataset.testid = `checklist-toggle-${item.id}`;
      checkbox.addEventListener("change", () => actions.onChecklistToggle(card.id, item.id, checkbox.checked));
      const text = makeElement("span", item.checked ? "checklist-text is-checked" : "checklist-text", item.text);
      label.append(checkbox, text);
      row.append(label);
      list.append(row);
    }
    body.append(list);
  }

  const milestones = Array.isArray(card.monthlyMilestones) ? card.monthlyMilestones : [];
  if (milestones.length) {
    const plan = makeElement("div", "monthly-plan");
    const startLabel = formatMonthLabel(card.startMonth);
    const endLabel = formatMonthLabel(card.endMonth);
    plan.append(makeElement(
      "p",
      "monthly-plan-heading",
      `${milestones.length} months · ${startLabel} – ${endLabel}`,
    ));
    const list = makeElement("ul", "monthly-checklist");
    for (const milestone of milestones) {
      const row = makeElement("li", "monthly-checklist-row");
      const label = makeElement("label", "monthly-checklist-label");
      const checkbox = makeElement("input", "monthly-checklist-checkbox");
      checkbox.type = "checkbox";
      checkbox.checked = Boolean(milestone.checked);
      checkbox.setAttribute("aria-label", `Mark ${formatMonthLabel(milestone.month)} savings milestone`);
      checkbox.dataset.testid = `monthly-milestone-${card.id}-${milestone.month}`;
      checkbox.dataset.monthlyMonth = milestone.month;
      checkbox.addEventListener("change", () =>
        actions.onMonthlyMilestoneToggle(card.id, milestone.month, checkbox.checked),
      );
      const text = makeElement(
        "span",
        milestone.checked ? "monthly-checklist-text is-checked" : "monthly-checklist-text",
        `${formatMonthLabel(milestone.month)} — ${formatGoalAmount(milestone.amount, card.currency)}`,
      );
      text.dataset.monthlyLabel = milestone.month;
      label.append(checkbox, text);
      row.append(label);
      list.append(row);
    }
    plan.append(list);
    body.append(plan);
  }
  return body;
}

function formatMonthLabel(month) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month || "");
  if (!match) return month || "";
  return new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1))
    .toLocaleDateString(undefined, { month: "short", year: "numeric", timeZone: "UTC" });
}

function createGoalAmountButton(card, field, amount, actions) {
  const button = makeElement("button", "goal-amount-trigger", formatGoalAmount(amount, card.currency));
  button.type = "button";
  button.dataset.testid = `goal-${field}-${card.id}`;
  button.dataset.goalAmountField = field;
  button.setAttribute("aria-label", `Edit ${field === "currentAmount" ? "saved amount" : "target amount"}`);
  button.addEventListener("click", () => {
    const input = makeElement("input", `goal-amount-input goal-amount-input-${field}`);
    input.type = "number";
    input.min = "0";
    input.step = "1";
    input.value = String(amount);
    input.dataset.testid = `goal-${field}-input-${card.id}`;
    input.dataset.goalAmountField = field;
    input.setAttribute("aria-label", `Edit ${field === "currentAmount" ? "saved amount" : "target amount"}`);
    button.replaceWith(input);
    input.focus();
    input.select();

    let finished = false;
    const finish = (commit) => {
      if (finished) return;
      finished = true;
      const value = input.valueAsNumber;
      if (commit && Number.isFinite(value) && value >= 0) {
        actions.onGoalAmountChange(card.id, field, value);
        if (input.isConnected) {
          input.replaceWith(createGoalAmountButton(card, field, Number(card[field]), actions));
        }
      } else if (input.isConnected) {
        input.replaceWith(createGoalAmountButton(card, field, amount, actions));
      }
    };
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        finish(true);
      } else if (event.key === "Escape") {
        event.preventDefault();
        finish(false);
      }
    });
    input.addEventListener("blur", () => finish(true));
  });
  return button;
}

function renderCardChecklist(card, actions) {
  const checklist = Array.isArray(card.checklist) ? card.checklist : [];
  const wrapper = makeElement("div", "card-checklist");
  const completed = checklist.filter((item) => item.checked).length;
  const progress = makeElement("div", "card-checklist-progress");
  const counter = makeElement("span", "card-checklist-count", `${completed}/${checklist.length}`);
  const bar = makeElement("div", "card-checklist-bar");
  const fill = makeElement("span", "card-checklist-fill");
  const percentage = checklist.length ? (completed / checklist.length) * 100 : 0;
  fill.style.width = `${percentage}%`;
  bar.append(fill);
  progress.append(counter, bar);
  if (checklist.length && completed === checklist.length) {
    progress.append(makeElement("span", "achieved-badge", "Achieved"));
  }

  const list = makeElement("ul", "card-checklist-list");
  for (const item of checklist) {
    const row = makeElement("li", "card-checklist-item");
    const label = makeElement("label", "card-checklist-label");
    const checkbox = makeElement("input", "card-checklist-checkbox");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(item.checked);
    checkbox.dataset.testid = `card-checklist-toggle-${card.id}-${item.id}`;
    checkbox.addEventListener("change", () =>
      actions.onChecklistToggle(card.id, item.id, checkbox.checked),
    );
    const text = makeElement("span", item.checked ? "card-checklist-text is-checked" : "card-checklist-text", item.text);
    label.append(checkbox, text);
    const remove = makeElement("button", "card-checklist-remove", "×");
    remove.type = "button";
    remove.dataset.testid = `card-checklist-delete-${card.id}-${item.id}`;
    remove.setAttribute("aria-label", `Delete ${item.text}`);
    remove.addEventListener("click", () => actions.onChecklistDelete(card.id, item.id));
    row.append(label, remove);
    list.append(row);
  }
  wrapper.append(progress, list);
  if (actions.onChecklistAdd) {
    const form = makeElement("form", "card-checklist-add");
    const input = makeElement("input", "card-checklist-input");
    input.type = "text";
    input.placeholder = "Add checklist item";
    input.dataset.testid = `card-checklist-add-input-${card.id}`;
    const submit = makeElement("button", "card-checklist-add-button", "+");
    submit.type = "submit";
    submit.dataset.testid = `card-checklist-add-button-${card.id}`;
    form.append(input, submit);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (text) actions.onChecklistAdd(card.id, text);
    });
    wrapper.append(form);
  }
  return wrapper;
}

function renderCountdown(card) {
  const body = makeElement("div", "card-body countdown-body");
  body.append(makeElement("h3", "card-title", card.title));
  const timer = makeElement("p", "countdown-value", "");
  timer.dataset.countdownTarget = card.targetDate;
  timer.dataset.countdownValue = "";
  timer.setAttribute("aria-live", "off");
  const date = makeElement("p", "countdown-date", "");
  const parsedDate = new Date(card.targetDate);
  date.textContent = Number.isNaN(parsedDate.getTime())
    ? "Choose a date in card settings"
    : parsedDate.toLocaleDateString(undefined, { month: "long", day: "numeric", year: "numeric" });
  body.append(timer, date);
  return body;
}

function renderImage(card, actions) {
  const body = makeElement("div", "card-body image-body");
  const image = makeElement("img", "vision-image");
  image.draggable = false;
  image.alt = card.alt;
  image.loading = card.mediaId ? "eager" : "lazy";
  image.decoding = "async";
  const showFallback = () => {
    image.hidden = true;
    if (!body.querySelector(".image-fallback")) {
      body.prepend(makeElement("div", "image-fallback", "Your image could not be loaded"));
    }
  };
  image.addEventListener("error", showFallback, { once: true });
  if (card.imageData) {
    image.src = card.imageData;
  } else if (card.mediaId && actions.resolveImageUrl) {
    actions.resolveImageUrl(card.mediaId)
      .then((url) => {
        if (!image.isConnected) return;
        if (url) image.src = url;
        else showFallback();
      })
      .catch(showFallback);
  } else if (card.src) {
    image.src = card.src;
  } else {
    showFallback();
  }
  body.append(image);
  if (card.caption) body.append(makeElement("p", "image-caption", card.caption));
  return body;
}

function renderNote(card) {
  const body = makeElement("div", "card-body note-body");
  body.style.setProperty("--note-color", card.color || "#fff2a8");
  body.append(makeElement("p", "note-text", card.text));
  return body;
}

export function createCardElement(card, actions) {
  const typeNames = { goal: "Goal", countdown: "Countdown", image: "Image", note: "Note" };
  const cardElement = makeElement("article", `board-card card-${card.type}`);
  cardElement.dataset.cardId = card.id;
  cardElement.dataset.cardType = card.type;
  cardElement.dataset.testid = `card-${card.id}`;
  cardElement.setAttribute("aria-label", `${typeNames[card.type] || "Card"} card`);
  cardElement.style.left = `${card.x}px`;
  cardElement.style.top = `${card.y}px`;
  cardElement.style.width = `${card.width}px`;
  cardElement.style.height = `${card.height}px`;
  cardElement.style.zIndex = String(card.zIndex || 1);
  if (card.type === "note") {
    cardElement.style.setProperty("--note-color", card.color || "#fff2a8");
  }

  const header = makeElement("div", "card-header");
  const badge = makeElement("span", `card-type-badge badge-${card.type}`, typeNames[card.type] || "Card");
  const controls = makeElement("div", "card-controls");
  controls.append(
    makeIconButton("···", "edit", `edit-card-${card.id}`),
    makeIconButton("×", "delete", `delete-card-${card.id}`, "delete-card-button"),
  );
  header.append(badge, controls);
  cardElement.append(header);

  if (card.type === "goal") cardElement.append(renderGoal(card, actions));
  else if (card.type === "countdown") cardElement.append(renderCountdown(card));
  else if (card.type === "image") cardElement.append(renderImage(card, actions));
  else cardElement.append(renderNote(card));
  if (card.type !== "goal" && (Array.isArray(card.checklist) || actions.onChecklistAdd)) {
    cardElement.append(renderCardChecklist(card, actions));
  }

  const resizeHandle = makeElement("span", "resize-handle");
  resizeHandle.dataset.resizeHandle = "";
  resizeHandle.dataset.testid = `resize-handle-${card.id}`;
  resizeHandle.setAttribute("aria-label", "Resize card");
  const clasps = ["top-left", "top-right", "bottom-left", "bottom-right"].map((corner) => {
    const clasp = makeElement("span", `metal-clasp clasp-${corner}`);
    clasp.setAttribute("aria-hidden", "true");
    return clasp;
  });
  cardElement.append(...clasps, resizeHandle);
  return cardElement;
}

export function updateCountdownTimers(root, now = Date.now()) {
  for (const timer of root.querySelectorAll("[data-countdown-value]")) {
    const target = new Date(timer.dataset.countdownTarget).getTime();
    if (!Number.isFinite(target)) {
      timer.textContent = "Set a date";
      continue;
    }
    const remaining = target - now;
    if (remaining <= 0) {
      timer.textContent = "It's time!";
      continue;
    }
    const totalSeconds = Math.floor(remaining / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    timer.textContent = `${days}d ${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
  }
}