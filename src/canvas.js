import { createCardElement, formatGoalAmount, sumCheckedMonthlyAmounts } from "./cards.js";

const MIN_WIDTH = 180;
const MIN_HEIGHT = 130;
const GRID_SIZE = 20;

let magnetAudioContext = null;

export function playMagnetSnap() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return;

  const playSound = () => {
    const now = magnetAudioContext.currentTime;
    const bodyOscillator = magnetAudioContext.createOscillator();
    const bodyGain = magnetAudioContext.createGain();
    bodyOscillator.type = "triangle";
    bodyOscillator.frequency.setValueAtTime(145, now);
    bodyOscillator.frequency.exponentialRampToValueAtTime(46, now + 0.075);
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.exponentialRampToValueAtTime(0.32, now + 0.006);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    bodyOscillator.connect(bodyGain);
    bodyGain.connect(magnetAudioContext.destination);
    bodyOscillator.start(now);
    bodyOscillator.stop(now + 0.095);

    const noiseLength = Math.floor(magnetAudioContext.sampleRate * 0.02);
    const noiseBuffer = magnetAudioContext.createBuffer(1, noiseLength, magnetAudioContext.sampleRate);
    const noiseSamples = noiseBuffer.getChannelData(0);
    for (let index = 0; index < noiseSamples.length; index += 1) {
      noiseSamples[index] = Math.random() * 2 - 1;
    }

    const noiseSource = magnetAudioContext.createBufferSource();
    const highPass = magnetAudioContext.createBiquadFilter();
    const noiseGain = magnetAudioContext.createGain();
    noiseSource.buffer = noiseBuffer;
    highPass.type = "highpass";
    highPass.frequency.setValueAtTime(2100, now);
    noiseGain.gain.setValueAtTime(0.16, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
    noiseSource.connect(highPass);
    highPass.connect(noiseGain);
    noiseGain.connect(magnetAudioContext.destination);
    noiseSource.start(now);
    noiseSource.stop(now + 0.022);
  };

  try {
    if (!magnetAudioContext) magnetAudioContext = new AudioContextConstructor();
    if (magnetAudioContext.state === "suspended") {
      magnetAudioContext.resume().then(playSound).catch((error) => {
        console.warn("Magnet snap audio could not start.", error);
      });
    } else {
      playSound();
    }
  } catch (error) {
    console.warn("Magnet snap audio could not play.", error);
  }
}

function snap(value, enabled) {
  return enabled ? Math.round(value / GRID_SIZE) * GRID_SIZE : value;
}

function canvasPoint(event, canvas) {
  const bounds = canvas.getBoundingClientRect();
  const scaleX = bounds.width ? canvas.clientWidth / bounds.width : 1;
  const scaleY = bounds.height ? canvas.clientHeight / bounds.height : 1;
  return {
    x: (event.clientX - bounds.left) * scaleX,
    y: (event.clientY - bounds.top) * scaleY,
  };
}

export function mountCanvas({
  canvas,
  getBoard,
  getMode,
  getGridSnap,
  getSoundEnabled,
  resolveImageUrl,
  onGoalAmountChange = () => {},
  onMonthlyMilestoneToggle = () => {},
  onBoardChange,
  onEditCard,
  onDeleteCard,
  onImageDrop = async () => {},
  onBeforeBoardChange = () => {},
  onSelectCard = () => {},
  onChecklistAdd = () => {},
  onChecklistDelete = () => {},
}) {
  let interaction = null;

  const draw = () => {
    const board = getBoard();
    canvas.replaceChildren();
    if (!board) return;
    const actions = {
      resolveImageUrl,
      onGoalAmountChange,
      onMonthlyMilestoneToggle,
      onProgressChange(cardId, value) {
        const card = board.cards.find((entry) => entry.id === cardId);
        if (!card) return;
        card.currentAmount = value;
        if (card.monthlyMilestones?.length) {
          card.monthlyOffset = value - sumCheckedMonthlyAmounts(card);
        }
        const cardElement = canvas.querySelector(`[data-card-id="${CSS.escape(cardId)}"]`);
        const amount = cardElement && cardElement.querySelector("[data-progress-amount]");
        const percent = cardElement && cardElement.querySelector("[data-progress-percent]");
        const target = Number(card.targetAmount);
        if (amount) amount.textContent = formatGoalAmount(value, card.currency);
        if (percent) {
          const progress = target > 0 ? Math.min(100, Math.round((value / target) * 100)) : value > 0 ? 100 : 0;
          percent.textContent = `${progress}%`;
        }
        onBoardChange();
      },
      onChecklistToggle(cardId, itemId, checked) {
        const card = board.cards.find((entry) => entry.id === cardId);
        const item = card && Array.isArray(card.checklist) && card.checklist.find((entry) => entry.id === itemId);
        if (!item) return;
        onBeforeBoardChange();
        item.checked = checked;
        const input = canvas.querySelector(`[data-testid="checklist-toggle-${CSS.escape(itemId)}"]`);
        const text = input && input.closest(".checklist-label").querySelector(".checklist-text");
        if (text) text.classList.toggle("is-checked", checked);
        onBoardChange();
      },
      onChecklistAdd,
      onChecklistDelete,
    };
    for (const card of board.cards) canvas.append(createCardElement(card, actions));
    setMode();
  };

  const findCard = (cardId) => getBoard()?.cards.find((card) => card.id === cardId);
  const updateCardPosition = (card, x, y, element) => {
    card.x = snap(Math.max(0, x), getGridSnap());
    card.y = snap(Math.max(0, y), getGridSnap());
    element.style.left = `${card.x}px`;
    element.style.top = `${card.y}px`;
  };

  const onPointerDown = (event) => {
    const cardElement = event.target.closest(".board-card");
    if (!cardElement || getMode() !== "edit") return;
    const resizeHandle = event.target.closest("[data-resize-handle]");
    if (!resizeHandle && event.target.closest("button, input, textarea, select, a")) return;
    const card = findCard(cardElement.dataset.cardId);
    if (!card) return;
    onSelectCard(card.id);
    onBeforeBoardChange();

    const maxZIndex = Math.max(0, ...getBoard().cards.map((entry) => Number(entry.zIndex) || 0));
    card.zIndex = maxZIndex + 1;
    cardElement.style.zIndex = String(card.zIndex);
    const point = canvasPoint(event, canvas);
    interaction = {
      cardId: card.id,
      element: cardElement,
      type: resizeHandle ? "resize" : "drag",
      startX: point.x,
      startY: point.y,
      originalX: card.x,
      originalY: card.y,
      originalWidth: card.width,
      originalHeight: card.height,
      pointerOffsetX: point.x - card.x,
      pointerOffsetY: point.y - card.y,
      moved: false,
    };
    canvas.setPointerCapture(event.pointerId);
    cardElement.classList.add(resizeHandle ? "is-resizing" : "is-dragging");
    event.preventDefault();
    onBoardChange();
  };

  const onPointerMove = (event) => {
    if (!interaction) return;
    const card = findCard(interaction.cardId);
    if (!card) return;
    const point = canvasPoint(event, canvas);
    if (Math.abs(point.x - interaction.startX) > 2 || Math.abs(point.y - interaction.startY) > 2) {
      interaction.moved = true;
    }
    if (interaction.type === "drag") {
      updateCardPosition(
        card,
        point.x - interaction.pointerOffsetX,
        point.y - interaction.pointerOffsetY,
        interaction.element,
      );
      return;
    }
    const width = Math.max(MIN_WIDTH, interaction.originalWidth + point.x - interaction.startX);
    const height = Math.max(MIN_HEIGHT, interaction.originalHeight + point.y - interaction.startY);
    card.width = Math.max(MIN_WIDTH, snap(width, getGridSnap()));
    card.height = Math.max(MIN_HEIGHT, snap(height, getGridSnap()));
    interaction.element.style.width = `${card.width}px`;
    interaction.element.style.height = `${card.height}px`;
  };

  const finishInteraction = (event) => {
    if (!interaction) return;
    const completedInteraction = interaction;
    const card = findCard(completedInteraction.cardId);
    const bounds = canvas.getBoundingClientRect();
    const releasedOnCanvas =
      event.clientX >= bounds.left &&
      event.clientX <= bounds.right &&
      event.clientY >= bounds.top &&
      event.clientY <= bounds.bottom;
    if (event.type === "pointerup" && card && completedInteraction.moved) {
      const point = canvasPoint(event, canvas);
      if (completedInteraction.type === "drag") {
        updateCardPosition(
          card,
          point.x - completedInteraction.pointerOffsetX,
          point.y - completedInteraction.pointerOffsetY,
          completedInteraction.element,
        );
      } else {
        card.width = Math.max(
          MIN_WIDTH,
          snap(completedInteraction.originalWidth + point.x - completedInteraction.startX, getGridSnap()),
        );
        card.height = Math.max(
          MIN_HEIGHT,
          snap(completedInteraction.originalHeight + point.y - completedInteraction.startY, getGridSnap()),
        );
        completedInteraction.element.style.width = `${card.width}px`;
        completedInteraction.element.style.height = `${card.height}px`;
      }
    }
    completedInteraction.element.classList.remove("is-dragging", "is-resizing");
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    interaction = null;
    onBoardChange();
    if (
      event.type === "pointerup" &&
      completedInteraction.type === "drag" &&
      completedInteraction.moved &&
      releasedOnCanvas &&
      getSoundEnabled()
    ) {
      playMagnetSnap();
    }
  };

  const onClick = (event) => {
    const actionButton = event.target.closest("[data-action]");
    if (!actionButton) return;
    const cardElement = actionButton.closest(".board-card");
    if (!cardElement) return;
    if (actionButton.dataset.action === "edit") onEditCard(cardElement.dataset.cardId);
    if (actionButton.dataset.action === "delete") onDeleteCard(cardElement.dataset.cardId);
  };

  const onDragOver = (event) => {
    if (!Array.from(event.dataTransfer?.types || []).includes("Files")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    canvas.classList.add("is-drag-over");
  };

  const onDragLeave = (event) => {
    if (!event.relatedTarget || !canvas.contains(event.relatedTarget)) {
      canvas.classList.remove("is-drag-over");
    }
  };

  const onDrop = (event) => {
    const files = Array.from(event.dataTransfer?.files || []).filter((file) =>
      file.type.startsWith("image/"),
    );
    canvas.classList.remove("is-drag-over");
    if (!files.length) return;
    event.preventDefault();
    Promise.resolve(onImageDrop(files, event.clientX, event.clientY)).catch((error) => {
      console.error("Could not add dropped images to the wall.", error);
    });
  };

  const setMode = () => {
    const focusMode = getMode() === "focus";
    canvas.classList.toggle("focus-mode", focusMode);
    for (const input of canvas.querySelectorAll("input")) input.disabled = focusMode;
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", finishInteraction);
  canvas.addEventListener("pointercancel", finishInteraction);
  canvas.addEventListener("click", onClick);
  canvas.addEventListener("dragover", onDragOver);
  canvas.addEventListener("dragleave", onDragLeave);
  canvas.addEventListener("drop", onDrop);
  setMode();

  return {
    render: draw,
    refreshMode: setMode,
    destroy() {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", finishInteraction);
      canvas.removeEventListener("pointercancel", finishInteraction);
      canvas.removeEventListener("click", onClick);
      canvas.removeEventListener("dragover", onDragOver);
      canvas.removeEventListener("dragleave", onDragLeave);
      canvas.removeEventListener("drop", onDrop);
      canvas.replaceChildren();
    },
  };
}