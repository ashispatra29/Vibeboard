import { mountCanvas, playMagnetSnap } from "./canvas.js";
import {
  buildMonthlyMilestones,
  CARD_TYPES,
  createDefaultCard,
  formatGoalAmount,
  getInclusiveMonthCount,
  sumCheckedMonthlyAmounts,
  updateCountdownTimers,
} from "./cards.js";
import {
  createLocalStorageKeys,
  createMediaStorageAdapter,
  createStorageAdapter,
  initializeFirebaseClient,
  SESSION_STORAGE_KEY,
} from "./firebase.js";

const elements = {
  authGate: document.querySelector("#auth-gate"),
  authPanel: document.querySelector("#auth-panel"),
  authDialog: document.querySelector("#auth-dialog"),
  authDialogContent: document.querySelector("#auth-dialog-content"),
  authButton: document.querySelector("#auth-button"),
  authIdentity: document.querySelector("#auth-identity"),
  authAvatar: document.querySelector("#auth-avatar"),
  signoutButton: document.querySelector("#signout-button"),
  profileGreeting: document.querySelector("#profile-greeting"),
  authError: document.querySelector("#auth-error"),
  authForm: document.querySelector("#auth-form"),
  authSubmit: document.querySelector("#auth-submit"),
  googleSignin: document.querySelector("#google-signin"),
  continueLocal: document.querySelector("#continue-local"),
  profileDialog: document.querySelector("#profile-dialog"),
  profileForm: document.querySelector("#profile-form"),
  profileName: document.querySelector("#profile-name"),
  profileBirthday: document.querySelector("#profile-birthday"),
  profileError: document.querySelector("#profile-error"),
  guestImportDialog: document.querySelector("#guest-import-dialog"),
  importGuestButton: document.querySelector("#import-guest-button"),
  skipGuestImportButton: document.querySelector("#skip-guest-import"),
  wall: document.querySelector("#magnetic-wall"),
  boardSwitcher: document.querySelector("#board-switcher"),
  boardTitle: document.querySelector("#board-title"),
  status: document.querySelector("#status-message"),
  canvas: document.querySelector("#board-canvas"),
  noteTabs: document.querySelector("#note-tabs"),
  noteTitle: document.querySelector("#notepad-title"),
  noteBody: document.querySelector("#notepad-body"),
  noteUpdated: document.querySelector("#notepad-updated"),
  noteWordCount: document.querySelector("#note-word-count"),
  noteLineCount: document.querySelector("#note-line-count"),
  noteNewButton: document.querySelector("#note-new-button"),
  noteDeleteButton: document.querySelector("#note-delete-button"),
  necessityForm: document.querySelector("#necessity-form"),
  necessityInput: document.querySelector("#necessity-input"),
  necessitiesList: document.querySelector("#necessities-list"),
  necessitiesEmpty: document.querySelector("#necessities-empty"),
  addCardButton: document.querySelector("#add-card-button"),
  addCardMenu: document.querySelector("#add-card-menu"),
  gridSnapButton: document.querySelector("#grid-snap-button"),
  wallFitButton: document.querySelector("#wall-fit-button"),
  wallExpandButton: document.querySelector("#wall-expand-button"),
  wallShrinkButton: document.querySelector("#wall-shrink-button"),
  soundToggle: document.querySelector("#sound-toggle"),
  soundIcon: document.querySelector("#sound-icon"),
  themeToggle: document.querySelector("#theme-toggle"),
  themeIcon: document.querySelector("#theme-icon"),
  themeLabel: document.querySelector("#theme-label"),
  editModeButton: document.querySelector("#edit-mode-button"),
  focusModeButton: document.querySelector("#focus-mode-button"),
  cardDialog: document.querySelector("#card-dialog"),
  cardForm: document.querySelector("#card-form"),
  cardFormFields: document.querySelector("#card-form-fields"),
  goalPlanSummary: document.querySelector("#goal-plan-summary"),
  cardDialogTitle: document.querySelector("#card-dialog-title"),
  cardFormError: document.querySelector("#card-form-error"),
  boardDialog: document.querySelector("#board-dialog"),
  boardDialogTitle: document.querySelector("#board-dialog-title"),
  boardForm: document.querySelector("#board-form"),
  boardNameInput: document.querySelector("#board-name-input"),
  boardFormError: document.querySelector("#board-form-error"),
  confirmDialog: document.querySelector("#confirm-dialog"),
  confirmMessage: document.querySelector("#confirm-message"),
  confirmDeleteButton: document.querySelector("#confirm-delete-button"),
  exportButton: document.querySelector("#export-button"),
  exportMenu: document.querySelector("#export-menu"),
  mentorCorkboard: document.querySelector("#mentor-corkboard"),
  mentorPolaroids: document.querySelector("#mentor-polaroids"),
  addPolaroidButton: document.querySelector("#add-polaroid-button"),
  mentorDialog: document.querySelector("#mentor-dialog"),
  mentorForm: document.querySelector("#mentor-form"),
  mentorDialogTitle: document.querySelector("#mentor-dialog-title"),
  mentorQuoteInput: document.querySelector("#mentor-quote-input"),
  mentorAuthorInput: document.querySelector("#mentor-author-input"),
  mentorPhotoUrlInput: document.querySelector("#mentor-photo-url-input"),
  mentorPhotoFileInput: document.querySelector("#mentor-photo-file-input"),
  mentorPhotoPreviewFrame: document.querySelector("#mentor-photo-preview-frame"),
  mentorFormError: document.querySelector("#mentor-form-error"),
};

let boards = [];
let storage = null;
let mediaStorage = null;
let mediaNamespace = null;
const mediaObjectUrls = new Map();
let currentBoard = null;
let notePages = [];
let activeNoteId = null;
let necessities = [];
let wallExtraHeight = 0;
let draftCard = null;
let pendingBoardAction = "create";
let mode = "edit";
let gridSnap = true;
let theme = "dark";
let soundEnabled = true;
let firebaseClient = null;
let currentUser = null;
let pendingProfile = null;
let localNamespace = "my_vibeboard_guest";
let storageKeys = createLocalStorageKeys(localNamespace);
let authTabMode = "sign-in";
let activeWorkspaceNamespace = null;
let authInitialCallback = true;
let workspaceGeneration = 0;
let activatingUid = null;
let activationPromise = null;
let resolveProfileOnboarding = null;
let resolveGuestImport = null;
let countdownTimer = null;
let selectedCardId = null;
const undoHistory = [];
const redoHistory = [];
let mentorPolaroids = [];
let editingMentorId = null;
let mentorPhotoManualUrl = false;
let mentorLookupTimer = null;
const mentorPhotoCache = new Map();

function makeId(prefix) {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function makeNotePage() {
  const now = new Date().toISOString();
  return { id: makeId("note"), title: "", body: "", createdAt: now, updatedAt: now };
}

function makeSeedMentors() {
  const seeds = [
    ["Michael Phelps", "You don't lose on race day, you lose on the mornings you don't show up. Keep showing up even on the boring days", "michael-phelps"],
    ["Emmanuel Macron", "You don't have to get it right the first time or even the eighth. Keep trying most people never make it to the ninth", "emmanuel-macron"],
    ["Sunita Williams", "Even after walking in space nine times she still feels insecure. Stop waiting for self-doubt to disappear do it anyway", "sunita-williams"],
    ["Chris Williamson", "Confidence doesn't come before you start it comes with practice. Stop waiting to feel ready just get started", "chris-williamson"],
    ["Andrew Huberman", "Your life won't change until you start taking it seriously. Your sleep, habits and time deserve your attention", "andrew-huberman"],
    ["Smriti Mandhana", "One bad day doesn't define you what you do next does. Learn from it, let it go and show up again", "smriti-mandhana"],
    ["Robert Greene", "You don't have to be the most impressive person in the room. Be the most curious one", "robert-greene"],
    ["Simon Sinek", "The walls you build to protect yourself can also keep good people away. Let people in some risks are worth taking", "simon-sinek"],
    ["Adam Grant", "How you treat people who have nothing to offer you says a lot about you. Be kind even when nobody is watching", "adam-grant"],
    ["Scott Galloway", "More will never feel like enough if you keep moving the finish line. Be grateful for what you have while working for what you want", "scott-galloway"],
  ];
  return seeds.map(([author, quote, slug], index) => ({
    id: makeId("mentor"),
    author,
    quote,
    photoUrl: "",
    assetPath: `./assets/quotes/${slug}.jpg`,
    photoData: "",
    tilt: [-2, 1.5, -1, 2, -1.5, 1, -2, 1.5, -1, 2][index],
  }));
}

function upgradeThumbWidth(url) {
  return url.replace(/\/thumb\/(.*)\/\d+px-/i, "/thumb/$1/1000px-");
}

async function fetchMentorLookup(url) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 1800);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(timeout);
  }
}

async function resolveHighResMentorPhoto(name) {
  const normalized = String(name || "").trim().toLowerCase();
  if (!normalized) return "";
  if (mentorPhotoCache.has(normalized)) return mentorPhotoCache.get(normalized);

  try {
    const directSummaryUrl =
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.trim().replace(/ /g, "_"))}`;
    const directSummaryResponse = await fetchMentorLookup(directSummaryUrl);
    if (directSummaryResponse.ok) {
      const directSummary = await directSummaryResponse.json();
      if (directSummary.type !== "disambiguation") {
        let resolved = directSummary?.originalimage?.source || directSummary?.thumbnail?.source || "";
        if (resolved.includes("/thumb/")) resolved = upgradeThumbWidth(resolved);
        if (resolved) {
          mentorPhotoCache.set(normalized, resolved);
          return resolved;
        }
      }
    }
  } catch (error) {
    console.warn("Direct Wikipedia portrait lookup failed.", error);
  }

  try {
    const searchUrl =
      `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(name)}&limit=1&namespace=0&format=json&origin=*`;
    const searchResponse = await fetchMentorLookup(searchUrl);
    if (searchResponse.ok) {
      const searchData = await searchResponse.json();
      const matchedTitle = searchData?.[1]?.[0];
      if (matchedTitle) {
        const summaryUrl =
          `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(matchedTitle.replace(/ /g, "_"))}`;
        const summaryResponse = await fetchMentorLookup(summaryUrl);
        if (summaryResponse.ok) {
          const summary = await summaryResponse.json();
          if (summary.type !== "disambiguation") {
            let resolved = summary?.originalimage?.source || "";
            if (!resolved) {
              resolved = summary?.thumbnail?.source || "";
              if (resolved.includes("/thumb/")) resolved = upgradeThumbWidth(resolved);
            }
            if (resolved) {
              mentorPhotoCache.set(normalized, resolved);
              return resolved;
            }
          }
        }
      }
    }
  } catch (error) {
    console.warn("Wikipedia portrait lookup failed.", error);
  }

  try {
    const commonsUrl =
      `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(name)}&gsrnamespace=6&gsrlimit=5&prop=imageinfo&iiprop=url|size&iiurlwidth=1000&format=json&origin=*`;
    const response = await fetchMentorLookup(commonsUrl);
    if (response.ok) {
      const data = await response.json();
      for (const page of Object.values(data?.query?.pages || {})) {
        const title = String(page?.title || "");
        if (!/\.(jpg|jpeg|png|webp)$/i.test(title)) continue;
        const image = page?.imageinfo?.[0];
        const width = Number(image?.thumbwidth || image?.width || 0);
        if (width > 0 && width < 300) continue;
        const resolved = image?.thumburl || image?.url || "";
        if (resolved) {
          mentorPhotoCache.set(normalized, resolved);
          return resolved;
        }
      }
    }
  } catch (error) {
    console.warn("Commons portrait lookup failed.", error);
  }

  mentorPhotoCache.set(normalized, "");
  return "";
}

function monogram(author) {
  return (author || "Mentor")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

async function persistMentors() {
  try {
    if (storage?.backend === "firestore") {
      await storage.saveMentorPolaroids(mentorPolaroids);
    } else {
      localStorage.setItem(storageKeys.mentors, JSON.stringify(mentorPolaroids));
    }
  } catch (error) {
    announce(`Couldn't save mentors: ${error.message}`, true);
  }
}

async function loadMentors() {
  let saved = null;
  try {
    if (typeof storage?.getMentorPolaroids === "function") {
      saved = await storage.getMentorPolaroids();
    }
  } catch (error) {
    announce(`Couldn't load your mentors: ${error.message}`, true);
  }
  if (!Array.isArray(saved)) {
    mentorPolaroids = makeSeedMentors();
    await persistMentors();
  } else {
    mentorPolaroids = saved;
  }
  let changed = false;
  await Promise.all(mentorPolaroids.map(async (polaroid) => {
    if (!polaroid.photoData && !polaroid.photoUrl) {
      const resolved = await resolveHighResMentorPhoto(polaroid.author);
      if (resolved) {
        polaroid.photoUrl = resolved;
        changed = true;
      }
    }
  }));
  if (changed) await persistMentors();
  renderMentors();
}

function makeInlineMentorEditor(polaroid, field, element) {
  if (element.dataset.editing === "true") return;
  element.dataset.editing = "true";
  const input = document.createElement(field === "quote" ? "textarea" : "input");
  input.className = field === "quote" ? "mentor-inline-quote-input" : "mentor-inline-author-input";
  input.value = polaroid[field];
  input.dataset.testid = `mentor-${field}-edit-${polaroid.id}`;
  element.replaceChildren();
  element.append(input);
  input.focus();
  input.select?.();

  let finished = false;
  const finish = (commit) => {
    if (finished) return;
    finished = true;
    if (commit) {
      polaroid[field] = input.value.trim();
      if (!polaroid[field]) polaroid[field] = field === "quote" ? "Keep showing up." : "Mentor";
      if (field === "author" && !polaroid.photoData && !polaroid.photoUrl) {
        resolveHighResMentorPhoto(polaroid.author).then((resolved) => {
          polaroid.photoUrl = resolved;
          persistMentors();
          renderMentors();
        });
      } else {
        persistMentors();
      }
    }
    renderMentors();
  };
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      finish(false);
    } else if (event.key === "Enter" && field === "author") {
      event.preventDefault();
      finish(true);
    }
  });
  input.addEventListener("blur", () => finish(true));
}

function renderMentors() {
  elements.mentorPolaroids.replaceChildren();
  for (const polaroid of mentorPolaroids) {
    const card = document.createElement("article");
    card.className = "mentor-polaroid";
    card.dataset.mentorId = polaroid.id;
    card.dataset.testid = `mentor-polaroid-${polaroid.id}`;
    const tilt = Number(polaroid.tilt) || 0;
    card.style.setProperty("--mentor-tilt", `${tilt}deg`);

    const pin = document.createElement("span");
    pin.className = "mentor-pushpin";
    pin.setAttribute("aria-hidden", "true");
    const pinTilt = Math.max(-12, Math.min(12, tilt * 5));
    card.style.setProperty("--pin-tilt", `${pinTilt}deg`);
    pin.innerHTML = `
      <svg viewBox="0 0 64 64" width="34" height="34" role="presentation">
        <defs>
          <radialGradient id="pinDome-${polaroid.id}" cx="32%" cy="24%" r="70%">
            <stop offset="0" stop-color="#ffb0a8"/>
            <stop offset="0.22" stop-color="#ff4d4d"/>
            <stop offset="0.68" stop-color="#b91c1c"/>
            <stop offset="1" stop-color="#5c0b0b"/>
          </radialGradient>
          <linearGradient id="pinMetal-${polaroid.id}" x1="0" x2="1">
            <stop stop-color="#4f555a"/><stop offset=".45" stop-color="#f7fafb"/><stop offset=".7" stop-color="#7d858a"/><stop offset="1" stop-color="#292d30"/>
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="54" rx="13" ry="4" fill="rgba(0,0,0,.28)"/>
        <path d="M29 38h6l3 21c-1.5 2-10.5 2-12 0z" fill="url(#pinMetal-${polaroid.id})"/>
        <path d="M31 41l2 17" fill="none" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round" opacity=".72"/>
        <ellipse cx="32" cy="36" rx="12" ry="5" fill="#697075"/>
        <ellipse cx="32" cy="31" rx="18" ry="15" fill="url(#pinDome-${polaroid.id})"/>
        <ellipse cx="25" cy="24" rx="6" ry="4" fill="#fff" opacity=".48"/>
      </svg>`;

    const controls = document.createElement("div");
    controls.className = "mentor-controls";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "mentor-control-button";
    edit.dataset.testid = `mentor-edit-${polaroid.id}`;
    edit.setAttribute("aria-label", `Edit ${polaroid.author}`);
    edit.textContent = "✎";
    edit.addEventListener("click", () => openMentorDialog(polaroid.id));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "mentor-control-button mentor-delete";
    remove.dataset.testid = `mentor-delete-${polaroid.id}`;
    remove.setAttribute("aria-label", `Delete ${polaroid.author}`);
    remove.textContent = "×";
    remove.addEventListener("click", () => deleteMentor(polaroid.id));
    controls.append(edit, remove);

    const portrait = document.createElement("div");
    portrait.className = "mentor-portrait";
    const portraitSource = polaroid.photoData || polaroid.photoUrl || "";
    if (portraitSource) {
      const image = document.createElement("img");
      image.src = portraitSource;
      image.alt = `Portrait of ${polaroid.author}`;
      image.loading = "lazy";
      image.decoding = "async";
      image.width = 360;
      image.height = 280;
      image.addEventListener("error", () => {
        image.remove();
        portrait.replaceChildren(makeMentorMonogram(polaroid.author));
        if (!polaroid.photoData) {
          polaroid.photoUrl = "";
          resolveHighResMentorPhoto(polaroid.author).then((resolved) => {
            if (!resolved) return;
            polaroid.photoUrl = resolved;
            persistMentors();
            const replacement = document.createElement("img");
            replacement.src = resolved;
            replacement.alt = `Portrait of ${polaroid.author}`;
            replacement.loading = "lazy";
            replacement.decoding = "async";
            replacement.width = 360;
            replacement.height = 280;
            portrait.replaceChildren(replacement);
          });
        }
      }, { once: true });
      portrait.append(image);
    } else {
      portrait.append(makeMentorMonogram(polaroid.author));
    }

    const quote = document.createElement("blockquote");
    quote.className = "mentor-quote";
    quote.dataset.testid = `mentor-quote-${polaroid.id}`;
    quote.textContent = `“${polaroid.quote}”`;
    quote.addEventListener("click", () => makeInlineMentorEditor(polaroid, "quote", quote));

    const author = document.createElement("p");
    author.className = "mentor-author";
    author.dataset.testid = `mentor-author-${polaroid.id}`;
    author.textContent = `— ${polaroid.author}`;
    author.addEventListener("click", () => makeInlineMentorEditor(polaroid, "author", author));

    card.append(pin, controls, portrait, quote, author);
    elements.mentorPolaroids.append(card);
  }
}

function makeMentorMonogram(author) {
  const monogram = document.createElement("div");
  monogram.className = "mentor-monogram";
  monogram.textContent = monogramLetters(author);
  monogram.setAttribute("aria-label", `${author} portrait`);
  return monogram;
}

function monogramLetters(author) {
  return (author || "Mentor")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");
}

async function compressMentorPortrait(file) {
  let bitmap;
  let sourceWidth;
  let sourceHeight;
  try {
    bitmap = await createImageBitmap(file);
    sourceWidth = bitmap.width;
    sourceHeight = bitmap.height;
  } catch {
    bitmap = await new Promise((resolve, reject) => {
      const image = new Image();
      const objectUrl = URL.createObjectURL(file);
      image.onload = () => resolve({ image, objectUrl });
      image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error("Unable to read portrait image."));
      };
      image.src = objectUrl;
    });
    sourceWidth = bitmap.image.naturalWidth;
    sourceHeight = bitmap.image.naturalHeight;
  }
  const side = Math.min(sourceWidth, sourceHeight);
  const sx = (sourceWidth - side) / 2;
  const sy = (sourceHeight - side) / 2;
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 480;
  const context = canvas.getContext("2d");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, 480, 480);
  if (bitmap.image) {
    context.drawImage(bitmap.image, sx, sy, side, side, 0, 0, 480, 480);
    URL.revokeObjectURL(bitmap.objectUrl);
  } else {
    context.drawImage(bitmap, sx, sy, side, side, 0, 0, 480, 480);
  }
  for (const quality of [0.88, 0.82, 0.76]) {
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length < 250000) return dataUrl;
  }
  return canvas.toDataURL("image/jpeg", 0.7);
}

function showMentorPhotoPreview(source) {
  elements.mentorPhotoPreviewFrame.replaceChildren();
  if (!source) return;
  const image = document.createElement("img");
  image.src = source;
  image.alt = "Mentor portrait preview";
  image.addEventListener("error", () => {
    elements.mentorPhotoPreviewFrame.replaceChildren(makeMentorMonogram(elements.mentorAuthorInput.value.trim()));
  }, { once: true });
  elements.mentorPhotoPreviewFrame.append(image);
}

function scheduleMentorPhotoLookup() {
  if (mentorPhotoManualUrl || elements.mentorPhotoFileInput.files?.length) return;
  if (mentorLookupTimer) window.clearTimeout(mentorLookupTimer);
  mentorLookupTimer = window.setTimeout(async () => {
    const name = elements.mentorAuthorInput.value.trim();
    if (!name) return;
    let resolved = "";
    try {
      const directUrl =
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.replace(/ /g, "_"))}`;
      const directResponse = await fetchMentorLookup(directUrl);
      if (directResponse.ok) {
        const summary = await directResponse.json();
        resolved = summary?.originalimage?.source || summary?.thumbnail?.source || "";
        if (resolved.includes("/thumb/")) resolved = upgradeThumbWidth(resolved);
      }
    } catch (error) {
      console.warn("Mentor portrait preview lookup failed.", error);
    }
    if (!resolved) resolved = await resolveHighResMentorPhoto(name);
    if (!mentorPhotoManualUrl && !elements.mentorPhotoFileInput.files?.length) {
      elements.mentorPhotoUrlInput.value = resolved;
      showMentorPhotoPreview(resolved);
    }
  }, 500);
}

function openMentorDialog(mentorId = null) {
  editingMentorId = mentorId;
  mentorPhotoManualUrl = false;
  const mentor = mentorId ? mentorPolaroids.find((item) => item.id === mentorId) : null;
  elements.mentorDialogTitle.textContent = mentor ? "Edit Polaroid" : "Add Polaroid";
  elements.mentorQuoteInput.value = mentor?.quote || "";
  elements.mentorAuthorInput.value = mentor?.author || "";
  elements.mentorPhotoUrlInput.value = mentor?.photoData ? "" : mentor?.photoUrl || "";
  elements.mentorPhotoFileInput.value = "";
  elements.mentorFormError.textContent = "";
  elements.mentorPhotoPreviewFrame.replaceChildren();
  const existingSource = mentor?.photoData || mentor?.photoUrl || "";
  if (existingSource) showMentorPhotoPreview(existingSource);
  elements.mentorDialog.showModal();
  elements.mentorQuoteInput.focus();
}

async function saveMentorForm(event) {
  event.preventDefault();
  elements.mentorFormError.textContent = "";
  if (!elements.mentorForm.reportValidity()) return;
  const quote = elements.mentorQuoteInput.value.trim();
  const author = elements.mentorAuthorInput.value.trim();
  const photoUrl = elements.mentorPhotoUrlInput.value.trim();
  const file = elements.mentorPhotoFileInput.files?.[0];
  if (!quote || !author) {
    elements.mentorFormError.textContent = "Quote and author are required.";
    return;
  }
  const saveButton = elements.mentorForm.querySelector('[data-testid="mentor-save-button"]');
  const originalSaveText = saveButton.textContent;
  try {
    let photoData = "";
    if (file) photoData = await compressMentorPortrait(file);
    let resolvedPhotoUrl = photoUrl;
    const isEditing = Boolean(editingMentorId);
    if (editingMentorId) {
      const mentor = mentorPolaroids.find((item) => item.id === editingMentorId);
      if (mentor) {
        mentor.quote = quote;
        mentor.author = author;
        if (photoData) {
          mentor.photoData = photoData;
          mentor.photoUrl = "";
        } else if (resolvedPhotoUrl) {
          mentor.photoData = "";
          mentor.photoUrl = resolvedPhotoUrl;
        } else if (mentor.photoData) {
          // Preserve an existing local photo when no replacement was selected.
        } else {
          mentor.photoData = "";
          mentor.photoUrl = "";
        }
      }
    } else {
      mentorPolaroids.push({
        id: makeId("mentor"),
        author,
        quote,
        photoUrl: resolvedPhotoUrl,
        photoData,
        tilt: [-2, 1.5, -1, 2, -1.5, 1, -2, 1.5, -1, 2][mentorPolaroids.length % 10],
      });
    }
    await persistMentors();
    renderMentors();
    elements.mentorDialog.close();
    editingMentorId = null;
    announce(isEditing ? "Polaroid updated." : "Polaroid added.");
  } catch (error) {
    elements.mentorFormError.textContent = `Couldn't save the polaroid: ${error.message}`;
  } finally {
    saveButton.textContent = originalSaveText;
    saveButton.disabled = false;
  }
}

async function deleteMentor(mentorId) {
  const mentor = mentorPolaroids.find((item) => item.id === mentorId);
  if (!mentor) return;
  if (!window.confirm(`Delete the Polaroid for ${mentor.author}?`)) return;
  mentorPolaroids = mentorPolaroids.filter((item) => item.id !== mentorId);
  await persistMentors();
  renderMentors();
  announce("Polaroid deleted.");
}
function activeNotePage() {
  return notePages.find((page) => page.id === activeNoteId) || notePages[0] || null;
}

function workstationSnapshot() {
  return { activeNoteId, pages: notePages, necessities };
}

function cacheWorkstationNotesLocally(snapshot = workstationSnapshot()) {
  try {
    localStorage.setItem(storageKeys.notepad, JSON.stringify({
      activeNoteId: snapshot.activeNoteId,
      pages: snapshot.pages,
    }));
    localStorage.setItem(storageKeys.necessities, JSON.stringify(snapshot.necessities));
  } catch (error) {
    announce(`Couldn't save workstation data locally: ${error.message}`, true);
  }
}

function persistWorkstationNotes() {
  const snapshot = workstationSnapshot();
  cacheWorkstationNotesLocally(snapshot);
  if (storage?.backend === "firestore") {
    storage.saveWorkstationNotes(snapshot).catch((error) => {
      announce(`Couldn't sync workstation notes to your account: ${error.message}`, true);
    });
  }
}

function renderNoteTabs() {
  elements.noteTabs.replaceChildren();
  for (const page of notePages) {
    const tab = document.createElement("button");
    tab.type = "button";
    tab.className = "note-tab";
    tab.role = "tab";
    tab.dataset.noteId = page.id;
    tab.dataset.testid = `note-tab-${page.id}`;
    tab.setAttribute("aria-selected", String(page.id === activeNoteId));
    tab.textContent = page.title.trim() || "Untitled note";
    elements.noteTabs.append(tab);
  }
}

function updateNoteMetadata(page = activeNotePage()) {
  if (!page) return;
  const body = elements.noteBody.value;
  const trimmedBody = body.trim();
  elements.noteWordCount.textContent = trimmedBody ? String(trimmedBody.split(/\s+/).length) : "0";
  elements.noteLineCount.textContent = body ? String(body.split(/\r\n|\r|\n/).length) : "0";
  const updatedAt = new Date(page.updatedAt);
  elements.noteUpdated.textContent = Number.isNaN(updatedAt.getTime())
    ? "Not saved yet"
    : `Saved ${updatedAt.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}`;
}

function saveNotepad() {
  persistWorkstationNotes();
  updateNoteMetadata();
}

function renderNotepad() {
  const page = activeNotePage();
  renderNoteTabs();
  elements.noteTitle.value = page ? page.title : "";
  elements.noteBody.value = page ? page.body : "";
  updateNoteMetadata(page);
}

function loadNotepad() {
  try {
    const raw = localStorage.getItem(storageKeys.notepad);
    if (raw) {
      const saved = JSON.parse(raw);
      if (!saved || !Array.isArray(saved.pages)) throw new Error("Saved note pages are not valid.");
      notePages = saved.pages.filter((page) =>
        page && typeof page.id === "string" && typeof page.title === "string" && typeof page.body === "string",
      );
      activeNoteId = saved.activeNoteId;
    } else {
      const page = makeNotePage();
      page.body = localStorage.getItem(storageKeys.scratchpad) || "";
      notePages = [page];
      activeNoteId = page.id;
    }
    if (notePages.length === 0) notePages.push(makeNotePage());
    if (!notePages.some((page) => page.id === activeNoteId)) activeNoteId = notePages[0].id;
    renderNotepad();
    cacheWorkstationNotesLocally();
  } catch (error) {
    notePages = [makeNotePage()];
    activeNoteId = notePages[0].id;
    renderNotepad();
    announce(`Couldn't load notepad pages: ${error.message}`, true);
  }
}

function createNotepadPage() {
  const page = makeNotePage();
  notePages.push(page);
  activeNoteId = page.id;
  saveNotepad();
  renderNotepad();
  elements.noteTitle.focus();
}

function deleteActiveNotepadPage() {
  const page = activeNotePage();
  if (!page) return;
  if (notePages.length === 1) {
    notePages = [makeNotePage()];
  } else {
    notePages = notePages.filter((entry) => entry.id !== page.id);
  }
  activeNoteId = notePages[0].id;
  saveNotepad();
  renderNotepad();
  announce("Notepad page deleted.");
}

function saveNecessities() {
  persistWorkstationNotes();
}

function renderNecessities() {
  elements.necessitiesList.replaceChildren();
  elements.necessitiesEmpty.hidden = necessities.length > 0;
  for (const item of necessities) {
    const row = document.createElement("li");
    row.className = "necessity-item";
    const label = document.createElement("label");
    label.className = "necessity-label";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(item.checked);
    checkbox.setAttribute("aria-label", `Mark ${item.text} complete`);
    checkbox.dataset.necessityToggle = item.id;
    checkbox.dataset.testid = `necessity-check-${item.id}`;
    const text = document.createElement("span");
    text.className = item.checked ? "necessity-text is-checked" : "necessity-text";
    text.textContent = item.text;
    label.append(checkbox, text);

    const actions = document.createElement("div");
    actions.className = "necessity-actions";
    const pinButton = document.createElement("button");
    pinButton.type = "button";
    pinButton.className = "necessity-pin-button";
    pinButton.dataset.pinNecessity = item.id;
    pinButton.dataset.testid = `necessity-pin-${item.id}`;
    pinButton.textContent = "Stick to Wall →";
    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "necessity-delete-button";
    deleteButton.dataset.deleteNecessity = item.id;
    deleteButton.dataset.testid = `necessity-delete-${item.id}`;
    deleteButton.setAttribute("aria-label", `Delete ${item.text}`);
    deleteButton.textContent = "×";
    actions.append(pinButton, deleteButton);
    row.append(label, actions);
    elements.necessitiesList.append(row);
  }
}

function loadNecessities() {
  try {
    const raw = localStorage.getItem(storageKeys.necessities);
    const saved = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(saved)) throw new Error("Saved necessities are not a list.");
    necessities = saved.filter((item) =>
      item && typeof item.id === "string" && typeof item.text === "string",
    );
  } catch (error) {
    necessities = [];
    announce(`Couldn't load necessities: ${error.message}`, true);
  }
  renderNecessities();
}

function applyWallHeight() {
  const height = wallExtraHeight
    ? `calc(100vh - var(--wall-header-height) + ${wallExtraHeight}px)`
    : "calc(100vh - var(--wall-header-height))";
  elements.wall.style.setProperty("--wall-canvas-height", height);
  elements.wallShrinkButton.disabled = wallExtraHeight === 0;
}

function loadWallHeight() {
  try {
    const raw = localStorage.getItem(storageKeys.wallHeight);
    const saved = raw === null ? 0 : Number(raw);
    if (!Number.isFinite(saved) || saved < 0) throw new Error("Saved wall height is invalid.");
    wallExtraHeight = saved;
  } catch (error) {
    wallExtraHeight = 0;
    announce(`Couldn't load wall height: ${error.message}`, true);
  }
  applyWallHeight();
}

function setWallExtraHeight(height) {
  wallExtraHeight = Math.max(0, height);
  applyWallHeight();
  try {
    localStorage.setItem(storageKeys.wallHeight, String(wallExtraHeight));
  } catch (error) {
    announce(`Couldn't save wall height: ${error.message}`, true);
    return;
  }
  announce(wallExtraHeight ? "Wall expanded." : "Wall fitted to screen.");
}

async function resolveImageUrl(imageId) {
  if (mediaObjectUrls.has(imageId)) return mediaObjectUrls.get(imageId);
  const blob = await mediaStorage.getImage(imageId);
  if (!blob) return null;
  const objectUrl = URL.createObjectURL(blob);
  mediaObjectUrls.set(imageId, objectUrl);
  return objectUrl;
}

function setMediaNamespace(namespace) {
  if (mediaNamespace === namespace && mediaStorage) return;
  for (const objectUrl of mediaObjectUrls.values()) URL.revokeObjectURL(objectUrl);
  mediaObjectUrls.clear();
  mediaStorage = createMediaStorageAdapter({ namespace });
  mediaNamespace = namespace;
}

async function removeStoredImage(imageId) {
  if (!imageId) return;
  const objectUrl = mediaObjectUrls.get(imageId);
  if (objectUrl) URL.revokeObjectURL(objectUrl);
  mediaObjectUrls.delete(imageId);
  await mediaStorage.deleteImage(imageId);
}

function makeSeedBoard() {
  const compactLayout = window.innerWidth < 1120;
  const board = {
    id: makeId("board"),
    name: "Vision 2027",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    cards: [],
  };
  const goal = createDefaultCard("goal", 0);
  Object.assign(goal, {
    x: 40,
    y: 34,
    title: "Build my safety net",
    currentAmount: 425,
    targetAmount: 1500,
    currency: "INR",
    dueDate: "2027-12-31",
    checklist: [
      { id: makeId("task"), text: "Set a monthly savings goal", checked: true },
      { id: makeId("task"), text: "Automate a weekly transfer", checked: false },
    ],
  });
  const countdown = createDefaultCard("countdown", 1);
  Object.assign(countdown, {
    x: 370,
    y: 34,
    title: "A fresh year, full of possibility",
    targetDate: "2027-01-01T00:00:00.000Z",
  });
  const image = createDefaultCard("image", 2);
  Object.assign(image, {
    x: compactLayout ? 40 : 670,
    y: compactLayout ? 330 : 34,
    caption: "Make space for the places that make you feel alive.",
  });
  const note = createDefaultCard("note", 3);
  Object.assign(note, {
    x: 370,
    y: 276,
    text: "I don't have to do it all at once. I just have to begin.",
    color: "#f5d7c8",
  });
  board.cards = [goal, countdown, image, note];
  return board;
}

function announce(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("is-error", isError);
}

function applyTheme() {
  document.documentElement.dataset.theme = theme;
  elements.themeToggle.setAttribute("aria-pressed", String(theme === "light"));
  elements.themeToggle.setAttribute("aria-label", `Switch to ${theme === "dark" ? "light" : "dark"} mode`);
  elements.themeLabel.textContent = theme === "dark" ? "Dark" : "Light";
  elements.themeIcon.textContent = theme === "dark" ? "☼" : "☾";
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#211430" : "#3A2452";
}

function applySoundPreference() {
  elements.soundToggle.setAttribute("aria-pressed", String(soundEnabled));
  elements.soundToggle.setAttribute("aria-label", soundEnabled ? "Mute magnet sound" : "Enable magnet sound");
  elements.soundToggle.title = soundEnabled ? "Mute magnet sound" : "Enable magnet sound";
  elements.soundIcon.textContent = soundEnabled ? "♫" : "×";
}

function loadPreferences() {
  try {
    const raw = localStorage.getItem(storageKeys.preferences);
    if (raw) {
      const preferences = JSON.parse(raw);
      if (preferences.theme === "dark" || preferences.theme === "light") theme = preferences.theme;
      if (typeof preferences.gridSnap === "boolean") gridSnap = preferences.gridSnap;
      if (preferences.mode === "edit" || preferences.mode === "focus") mode = preferences.mode;
      if (typeof preferences.soundEnabled === "boolean") soundEnabled = preferences.soundEnabled;
    }
  } catch (error) {
    announce(`Couldn't load saved preferences: ${error.message}`, true);
  }
  applyTheme();
  applySoundPreference();
  elements.gridSnapButton.setAttribute("aria-pressed", String(gridSnap));
  elements.gridSnapButton.classList.toggle("is-active", gridSnap);
  setMode(mode);
}

function savePreferences() {
  try {
    localStorage.setItem(storageKeys.preferences, JSON.stringify({ theme, gridSnap, mode, soundEnabled }));
  } catch (error) {
    announce(`Couldn't save preferences: ${error.message}`, true);
  }
}

function updateBoardHeading() {
  const title = currentBoard && currentBoard.name === "2027 Vision" ? "Vision 2027" : currentBoard?.name;
  elements.boardTitle.textContent = title || "Vision 2027";
  document.title = `my-VibeBoard — ${title || "Vision 2027"}`;
}

function renderBoardSwitcher() {
  elements.boardSwitcher.replaceChildren();
  for (const board of boards) {
    const option = document.createElement("option");
    option.value = board.id;
    option.textContent = board.name;
    option.selected = Boolean(currentBoard && board.id === currentBoard.id);
    elements.boardSwitcher.append(option);
  }
}

function snapshotBoard(board = currentBoard) {
  if (!board) return null;
  return structuredClone(board);
}

function pushBoardHistory() {
  const snapshot = snapshotBoard();
  if (!snapshot) return;
  undoHistory.push(snapshot);
  if (undoHistory.length > 50) undoHistory.shift();
  redoHistory.length = 0;
}

function restoreBoardSnapshot(snapshot) {
  if (!snapshot) return;
  const boardIndex = boards.findIndex((board) => board.id === snapshot.id);
  if (boardIndex === -1) boards.push(snapshot);
  else boards[boardIndex] = snapshot;
  currentBoard = snapshot;
  persistBoard(snapshot, true).catch(() => {});
  canvasController.render();
  announce("Board change restored.");
}

function undoBoard() {
  if (!undoHistory.length) return;
  redoHistory.push(snapshotBoard());
  restoreBoardSnapshot(undoHistory.pop());
}

function redoBoard() {
  if (!redoHistory.length) return;
  undoHistory.push(snapshotBoard());
  restoreBoardSnapshot(redoHistory.pop());
}

function persistBoard(board = currentBoard, rerender = false) {
  if (!board) return Promise.resolve();
  board.updatedAt = new Date().toISOString();
  const finishSave = () => {
    const index = boards.findIndex((entry) => entry.id === board.id);
    if (index === -1) boards.push(board);
    else boards[index] = board;
    renderBoardSwitcher();
    updateBoardHeading();
    if (rerender && board === currentBoard) canvasController.render();
  };
  const reportFailure = (error) => {
    announce(`Couldn't save your changes: ${error.message}`, true);
    throw error;
  };

  try {
    if (typeof storage.saveBoardSync === "function") {
      storage.saveBoardSync(board);
      finishSave();
      return Promise.resolve();
    }
    return storage.saveBoard(board).then(() => {
      finishSave();
    }).catch(reportFailure);
  } catch (error) {
    announce(`Couldn't save your changes: ${error.message}`, true);
    return Promise.reject(error);
  }
}

function refreshGoalCard(card) {
  const cardElement = elements.canvas.querySelector(`[data-card-id="${CSS.escape(card.id)}"]`);
  if (!cardElement) return;
  const currentAmount = Math.max(0, Number(card.currentAmount) || 0);
  const targetAmount = Math.max(0, Number(card.targetAmount) || 0);
  for (const [field, value] of [["currentAmount", currentAmount], ["targetAmount", targetAmount]]) {
    const trigger = cardElement.querySelector(`[data-goal-amount-field="${field}"]`);
    if (trigger && trigger.tagName !== "INPUT") {
      trigger.textContent = formatGoalAmount(value, card.currency);
    }
  }
  const slider = cardElement.querySelector(".progress-slider");
  if (slider) {
    slider.max = String(Math.max(1, targetAmount));
    slider.value = String(Math.min(currentAmount, Number(slider.max)));
  }
  const percent = cardElement.querySelector("[data-progress-percent]");
  if (percent) {
    const progress = targetAmount > 0
      ? Math.min(100, Math.round((currentAmount / targetAmount) * 100))
      : currentAmount > 0 ? 100 : 0;
    percent.textContent = `${progress}%`;
  }
}

function commitGoalAmount(cardId, field, value) {
  const card = currentBoard && currentBoard.cards.find((entry) => entry.id === cardId);
  if (!card || card.type !== "goal" || !["currentAmount", "targetAmount"].includes(field)) return;
  pushBoardHistory();
  card[field] = value;
  if (field === "targetAmount") {
    card.targetAmountManuallySet = true;
  } else if (card.monthlyMilestones?.length) {
    card.monthlyOffset = value - sumCheckedMonthlyAmounts(card);
  }
  persistBoard().catch(() => {});
  refreshGoalCard(card);
  if (soundEnabled) playMagnetSnap();
  announce(field === "currentAmount" ? "Saved amount updated." : "Target amount updated.");
}

function toggleGoalMilestone(cardId, month, checked) {
  const card = currentBoard && currentBoard.cards.find((entry) => entry.id === cardId);
  const milestone = card?.monthlyMilestones?.find((entry) => entry.month === month);
  if (!card || !milestone || milestone.checked === checked) return;
  pushBoardHistory();
  const previousCheckedTotal = sumCheckedMonthlyAmounts(card);
  if (!Number.isFinite(card.monthlyOffset)) {
    card.monthlyOffset = Number(card.currentAmount) - previousCheckedTotal;
  }
  milestone.checked = checked;
  card.currentAmount = Math.max(0, card.monthlyOffset + sumCheckedMonthlyAmounts(card));
  const cardElement = elements.canvas.querySelector(`[data-card-id="${CSS.escape(card.id)}"]`);
  const checkbox = cardElement?.querySelector(`[data-monthly-month="${CSS.escape(month)}"]`);
  if (checkbox) checkbox.checked = checked;
  const label = cardElement?.querySelector(`[data-monthly-label="${CSS.escape(month)}"]`);
  if (label) label.classList.toggle("is-checked", checked);
  persistBoard().catch(() => {});
  refreshGoalCard(card);
  if (soundEnabled) playMagnetSnap();
  announce(`${month} milestone ${checked ? "completed" : "unchecked"}.`);
}

function flushLocalState() {
  const page = activeNotePage();
  if (page) {
    page.title = elements.noteTitle.value;
    page.body = elements.noteBody.value;
    page.updatedAt = new Date().toISOString();
  }
  const flushes = [
    ["board", () => {
      if (currentBoard && storage && typeof storage.saveBoardSync === "function") {
        storage.saveBoardSync(currentBoard);
      }
    }],
    ["notepad", () => localStorage.setItem(storageKeys.notepad, JSON.stringify({ activeNoteId, pages: notePages }))],
    ["necessities", () => localStorage.setItem(storageKeys.necessities, JSON.stringify(necessities))],
    ["preferences", () => localStorage.setItem(storageKeys.preferences, JSON.stringify({ theme, gridSnap, mode, soundEnabled }))],
    ["wall height", () => localStorage.setItem(storageKeys.wallHeight, String(wallExtraHeight))],
  ];
  for (const [label, flush] of flushes) {
    try {
      flush();
    } catch (error) {
      console.error(`Couldn't flush ${label} before closing.`, error);
    }
  }
}

function requestPersistentStorage() {
  const request = navigator.storage?.persist?.();
  if (!request) return;
  request.then((granted) => {
    if (!granted) {
      announce(storage?.backend === "firestore" ? "Cloud sync active" : "Local storage ready");
    }
  }).catch((error) => {
    console.warn("Persistent storage status unavailable.", error);
  });
}

window.addEventListener("beforeunload", flushLocalState);

const canvasController = mountCanvas({
  canvas: elements.canvas,
  getBoard: () => currentBoard,
  getMode: () => mode,
  getGridSnap: () => gridSnap,
  getSoundEnabled: () => soundEnabled,
  resolveImageUrl,
  onGoalAmountChange: commitGoalAmount,
  onMonthlyMilestoneToggle: toggleGoalMilestone,
  onBoardChange: () => persistBoard().catch(() => {}),
  onEditCard: (cardId) => openCardEditor(cardId),
  onDeleteCard: (cardId) => deleteCard(cardId),
  onImageDrop: addDroppedImages,
  onBeforeBoardChange: pushBoardHistory,
  onSelectCard: (cardId) => {
    selectedCardId = cardId;
    elements.canvas.querySelectorAll(".board-card").forEach((element) => {
      element.classList.toggle("is-selected", element.dataset.cardId === cardId);
    });
  },
  onChecklistAdd: addCardChecklistItem,
  onChecklistDelete: deleteCardChecklistItem,
});

function closeAddCardMenu() {
  elements.addCardMenu.hidden = true;
  elements.addCardButton.setAttribute("aria-expanded", "false");
}

function findOpenCardPosition(card) {
  const columns = window.innerWidth < 1120 ? 2 : 3;
  const gap = 24;
  for (let row = 0; row < 100; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = 40 + column * 330;
      const y = 40 + row * 300;
      const overlaps = currentBoard.cards.some((existing) =>
        x < existing.x + existing.width + gap &&
        x + card.width + gap > existing.x &&
        y < existing.y + existing.height + gap &&
        y + card.height + gap > existing.y,
      );
      if (!overlaps) return { x, y };
    }
  }
  return { x: 40, y: 40 + currentBoard.cards.length * 300 };
}

function openCardEditor(cardId = null, type = null) {
  const existing = cardId && currentBoard.cards.find((card) => card.id === cardId);
  draftCard = existing ? structuredClone(existing) : createDefaultCard(type, currentBoard.cards.length);
  if (!existing) Object.assign(draftCard, findOpenCardPosition(draftCard));
  elements.cardDialogTitle.textContent = existing ? `Edit ${existing.type} magnet` : `Stick a ${type} magnet`;
  elements.cardFormError.textContent = "";
  renderCardForm(draftCard);
  elements.cardDialog.showModal();
  const firstInput = elements.cardFormFields.querySelector("input, textarea");
  if (firstInput) firstInput.focus();
}

function addField({ label, name, value, type = "text", required = false, min, max, step, placeholder, testId }) {
  const wrapper = document.createElement("div");
  wrapper.className = "form-field";
  const inputId = `card-field-${name}`;
  const labelElement = document.createElement("label");
  labelElement.className = "field-label";
  labelElement.htmlFor = inputId;
  labelElement.textContent = label;
  const input = document.createElement(type === "textarea" ? "textarea" : "input");
  input.id = inputId;
  input.name = name;
  input.dataset.testid = testId || `card-${name}-input`;
  if (type === "textarea") {
    input.rows = 4;
    input.value = value || "";
  } else {
    input.type = type;
    input.value = value == null ? "" : value;
  }
  if (required) input.required = true;
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  if (step !== undefined) input.step = String(step);
  if (placeholder) input.placeholder = placeholder;
  wrapper.append(labelElement, input);
  elements.cardFormFields.append(wrapper);
  return input;
}

function addImageUploadField() {
  const wrapper = document.createElement("div");
  wrapper.className = "form-field";
  const label = document.createElement("label");
  label.className = "field-label";
  label.htmlFor = "image-file-input";
  label.textContent = "Or choose an original image file";
  const input = document.createElement("input");
  input.id = "image-file-input";
  input.name = "imageFile";
  input.type = "file";
  input.accept = "image/*";
  input.dataset.testid = "image-file-input";
  wrapper.append(label, input);
  elements.cardFormFields.append(wrapper);
  return input;
}

function dateToLocalInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function renderCardForm(card) {
  elements.cardFormFields.replaceChildren();
  elements.goalPlanSummary.hidden = card.type !== "goal";
  if (card.type === "goal") {
    addField({ label: "Goal title", name: "title", value: card.title, required: true, placeholder: "What are you working toward?" });
    addField({ label: "Current amount", name: "currentAmount", value: card.currentAmount, type: "number", min: 0, step: "any", required: true });
    const targetInput = addField({ label: "Target amount", name: "targetAmount", value: card.targetAmount, type: "number", min: 0, step: "any", required: true });
    targetInput.dataset.manuallyOverridden = String(Boolean(card.targetAmountManuallySet));
    addField({ label: "Currency", name: "currency", value: card.currency, required: true, placeholder: "INR" });
    const startMonthInput = addField({
      label: "Start Month",
      name: "startMonth",
      value: card.startMonth || "",
      type: "month",
      testId: "goal-start-month-input",
    });
    const endMonthInput = addField({
      label: "End Month",
      name: "endMonth",
      value: card.endMonth || "",
      type: "month",
      testId: "goal-end-month-input",
    });
    const monthlyTargetInput = addField({
      label: "Monthly Target (₹)",
      name: "monthlyTarget",
      value: card.monthlyTarget == null ? "" : card.monthlyTarget,
      type: "number",
      min: 0,
      step: "1",
      placeholder: "8000",
      testId: "goal-monthly-target-input",
    });
    addField({ label: "Due date (optional)", name: "dueDate", value: card.dueDate || "", type: "date" });
    addField({
      label: "Checklist (one item per line)",
      name: "checklist",
      value: (card.checklist || []).map((item) => item.text).join("\n"),
      type: "textarea",
      placeholder: "Break this goal into small steps",
    });
    const updatePlanSummary = () => {
      const startMonth = startMonthInput.value;
      const endMonth = endMonthInput.value;
      if ((startMonth || endMonth) && !monthlyTargetInput.value) monthlyTargetInput.value = "8000";
      const monthlyTarget = Number(monthlyTargetInput.value);
      const months = getInclusiveMonthCount(startMonth, endMonth);
      const anyPlanField = Boolean(startMonth || endMonth || monthlyTargetInput.value);
      if (months > 0 && monthlyTarget > 0 && monthlyTargetInput.value !== "") {
        const total = months * monthlyTarget;
        if (targetInput.dataset.manuallyOverridden !== "true") targetInput.value = String(total);
        elements.goalPlanSummary.textContent =
          `${months} months · ${formatGoalAmount(monthlyTarget, "INR")}/month · Plan total ${formatGoalAmount(total, "INR")}` +
          (targetInput.dataset.manuallyOverridden === "true" ? " · Target manually set" : "");
      } else {
        elements.goalPlanSummary.textContent = anyPlanField
          ? "Complete a valid start month, end month, and positive monthly target to generate milestones."
          : "Optional: set a month range and monthly target to build a checkable savings plan.";
      }
    };
    for (const input of [startMonthInput, endMonthInput, monthlyTargetInput]) {
      input.addEventListener("input", updatePlanSummary);
    }
    targetInput.addEventListener("input", () => {
      targetInput.dataset.manuallyOverridden = "true";
      updatePlanSummary();
    });
    updatePlanSummary();
  } else if (card.type === "countdown") {
    addField({ label: "Countdown title", name: "title", value: card.title, required: true, placeholder: "What are you looking forward to?" });
    addField({ label: "Target date and time", name: "targetDate", value: dateToLocalInput(card.targetDate), type: "datetime-local", required: true });
  } else if (card.type === "image") {
    addField({ label: "Image URL", name: "src", value: card.src, placeholder: "https://…" });
    addImageUploadField();
    addField({ label: "Alternative text", name: "alt", value: card.alt, required: true, placeholder: "Describe the image" });
    addField({ label: "Caption", name: "caption", value: card.caption, placeholder: "A few words to remember" });
  } else {
    addField({ label: "Note", name: "text", value: card.text, type: "textarea", required: true, placeholder: "Write a reminder to your future self" });
    addField({ label: "Note color", name: "color", value: card.color || "#fff2a8", type: "color", required: true });
  }
  if (card.type !== "goal") {
    addField({
      label: "Milestone checklist (one item per line)",
      name: "checklist",
      value: (card.checklist || []).map((item) => item.text).join("\n"),
      type: "textarea",
      placeholder: "Pack essentials\nSend the invite",
    });
  }
}

function readCardForm() {
  const data = new FormData(elements.cardForm);
  const updated = { ...draftCard };
  if (updated.type === "goal") {
    updated.title = String(data.get("title")).trim();
    updated.currentAmount = Number(data.get("currentAmount"));
    updated.targetAmount = Number(data.get("targetAmount"));
    const targetInput = elements.cardFormFields.querySelector('[name="targetAmount"]');
    updated.targetAmountManuallySet =
      Boolean(draftCard.targetAmountManuallySet) || targetInput.dataset.manuallyOverridden === "true";
    updated.currency = String(data.get("currency")).trim().toUpperCase();
    updated.dueDate = data.get("dueDate") || null;
    updated.startMonth = String(data.get("startMonth") || "");
    updated.endMonth = String(data.get("endMonth") || "");
    const monthlyTargetValue = String(data.get("monthlyTarget") || "");
    const hasAnyPlanField = Boolean(updated.startMonth || updated.endMonth || monthlyTargetValue);
    const hasCompletePlan = Boolean(updated.startMonth && updated.endMonth && monthlyTargetValue);
    const previousItems = new Map((draftCard.checklist || []).map((item) => [item.text, item]));
    updated.checklist = String(data.get("checklist") || "")
      .split(/\r?\n/)
      .map((text) => text.trim())
      .filter(Boolean)
      .map((text) => previousItems.get(text) || { id: makeId("task"), text, checked: false });
    if (!Number.isFinite(updated.currentAmount) || updated.currentAmount < 0) throw new Error("Current amount must be zero or more.");
    if (hasAnyPlanField && !hasCompletePlan) {
      throw new Error("Complete all three monthly plan fields or leave them blank.");
    }
    if (hasCompletePlan) {
      const monthCount = getInclusiveMonthCount(updated.startMonth, updated.endMonth);
      const monthlyTarget = Number(monthlyTargetValue);
      if (!monthCount) throw new Error("End Month must be the same as or later than Start Month.");
      if (!Number.isInteger(monthlyTarget) || monthlyTarget <= 0) {
        throw new Error("Monthly Target must be a positive whole number.");
      }
      updated.monthlyTarget = monthlyTarget;
      if (!updated.targetAmountManuallySet) updated.targetAmount = monthCount * monthlyTarget;
      updated.monthlyMilestones = buildMonthlyMilestones(
        updated.startMonth,
        updated.endMonth,
        monthlyTarget,
        draftCard.monthlyMilestones || [],
      );
      const checkedTotal = sumCheckedMonthlyAmounts(updated);
      const currentAmountChanged = updated.currentAmount !== Number(draftCard.currentAmount);
      updated.monthlyOffset = Number.isFinite(draftCard.monthlyOffset) && !currentAmountChanged
        ? draftCard.monthlyOffset
        : updated.currentAmount - checkedTotal;
      updated.currentAmount = Math.max(0, updated.monthlyOffset + checkedTotal);
    } else {
      updated.startMonth = null;
      updated.endMonth = null;
      updated.monthlyTarget = null;
      updated.monthlyMilestones = [];
      updated.monthlyOffset = null;
    }
    if (!Number.isFinite(updated.targetAmount) || updated.targetAmount < 0) {
      throw new Error("Target amount must be zero or more.");
    }
    if (!updated.currency) throw new Error("Enter a currency code.");
  } else if (updated.type === "countdown") {
    updated.title = String(data.get("title")).trim();
    const target = new Date(String(data.get("targetDate")));
    if (!updated.title) throw new Error("Enter a countdown title.");
    if (Number.isNaN(target.getTime())) throw new Error("Choose a valid countdown date.");
    updated.targetDate = target.toISOString();
  } else if (updated.type === "image") {
    updated.alt = String(data.get("alt")).trim();
    updated.caption = String(data.get("caption") || "").trim();
    const selectedFile = data.get("imageFile");
    const imageFile = selectedFile instanceof File && selectedFile.size > 0 ? selectedFile : null;
    if (!updated.alt) throw new Error("Alternative text is required.");
    if (imageFile) {
      if (!imageFile.type.startsWith("image/")) throw new Error("Choose a valid image file.");
      updated.mediaId = makeId("image");
      updated.src = "";
      updated.imageFile = imageFile;
    } else {
      updated.src = String(data.get("src") || "").trim();
      if (updated.src) {
        try {
          const parsed = new URL(updated.src, window.location.href);
          if (!["http:", "https:", "data:"].includes(parsed.protocol)) throw new Error();
        } catch {
          throw new Error("Enter a valid image URL.");
        }
        delete updated.mediaId;
      } else if (!updated.mediaId) {
        throw new Error("Choose an image file or enter an image URL.");
      }
    }
  } else {
    updated.text = String(data.get("text")).trim();
    updated.color = String(data.get("color"));
    if (!updated.text) throw new Error("Enter a note.");
  }
  if (updated.type !== "goal") {
    const previousItems = new Map((draftCard.checklist || []).map((item) => [item.text, item]));
    updated.checklist = String(data.get("checklist") || "")
      .split(/\r?\n/)
      .map((text) => text.trim())
      .filter(Boolean)
      .map((text) => previousItems.get(text) || { id: makeId("task"), text, checked: false });
  }
  return updated;
}

async function compressImageFile(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0, width, height);
  for (const quality of [0.75, 0.65, 0.55]) {
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length < 850000) return dataUrl;
  }
  return canvas.toDataURL("image/jpeg", 0.45);
}

async function saveCardForm(event) {
  event.preventDefault();
  elements.cardFormError.textContent = "";
  if (!elements.cardForm.reportValidity()) return;
  try {
    const formCard = readCardForm();
    pushBoardHistory();
    const imageFile = formCard.imageFile;
    delete formCard.imageFile;
    const card = formCard;
    const index = currentBoard.cards.findIndex((entry) => entry.id === card.id);
    const previousCard = index === -1 ? null : currentBoard.cards[index];
    let storedImageId = null;
    if (imageFile) {
      card.imageData = await compressImageFile(imageFile);
      delete card.mediaId;
      delete card.src;
    }
    const previousCards = currentBoard.cards;
    currentBoard.cards = [...previousCards];
    if (index === -1) currentBoard.cards.push(card);
    else currentBoard.cards[index] = card;
    try {
      await persistBoard(currentBoard, true);
    } catch (error) {
      currentBoard.cards = previousCards;
      if (storedImageId) {
        await removeStoredImage(storedImageId).catch((cleanupError) => {
          announce(`The board could not be saved and uploaded media could not be cleaned up: ${cleanupError.message}`, true);
        });
      }
      throw error;
    }
    if (previousCard?.mediaId && previousCard.mediaId !== card.mediaId) {
      await removeStoredImage(previousCard.mediaId).catch((error) => {
        announce(`The magnet was saved, but old image data could not be removed: ${error.message}`, true);
      });
    }
    if (index === -1 && soundEnabled) playMagnetSnap();
    elements.cardDialog.close();
    draftCard = null;
    announce(`${card.type[0].toUpperCase()}${card.type.slice(1)} magnet saved.`);
  } catch (error) {
    elements.cardFormError.textContent = error.message;
  }
}

function addCardChecklistItem(cardId, text) {
  const card = currentBoard?.cards.find((entry) => entry.id === cardId);
  if (!card) return;
  pushBoardHistory();
  card.checklist = Array.isArray(card.checklist) ? card.checklist : [];
  card.checklist.push({ id: makeId("task"), text, checked: false });
  persistBoard(currentBoard, true).catch(() => {});
  canvasController.render();
  announce("Checklist item added.");
}

function deleteCardChecklistItem(cardId, itemId) {
  const card = currentBoard?.cards.find((entry) => entry.id === cardId);
  if (!card || !Array.isArray(card.checklist)) return;
  pushBoardHistory();
  card.checklist = card.checklist.filter((item) => item.id !== itemId);
  persistBoard(currentBoard, true).catch(() => {});
  canvasController.render();
  announce("Checklist item deleted.");
}

async function deleteCard(cardId) {
  const card = currentBoard && currentBoard.cards.find((entry) => entry.id === cardId);
  if (!card) return;
  pushBoardHistory();
  const previousCards = currentBoard.cards;
  const imageId = card.mediaId;
  currentBoard.cards = currentBoard.cards.filter((entry) => entry.id !== cardId);
  try {
    await persistBoard(currentBoard, true);
  } catch {
    currentBoard.cards = previousCards;
    canvasController.render();
    return;
  }
  if (imageId) {
    try {
      await removeStoredImage(imageId);
    } catch (error) {
      announce(`Card deleted, but its original image could not be removed: ${error.message}`, true);
      return;
    }
  }
  announce("Card deleted.");
}

async function addDroppedImages(files, clientX, clientY) {
  if (!currentBoard) return;
  pushBoardHistory();
  const imageFiles = files.filter((file) => file.type.startsWith("image/"));
  if (!imageFiles.length) return;
  const bounds = elements.canvas.getBoundingClientRect();
  const additions = [];
  const storedImageIds = [];
  try {
    for (const [index, file] of imageFiles.entries()) {
      const card = createDefaultCard("image", currentBoard.cards.length + index);
      card.imageData = await compressImageFile(file);
      card.src = "";
      card.alt = file.name || "Uploaded image";
      card.caption = "";
      card.x = Math.max(0, Math.round((clientX - bounds.left - card.width / 2 + index * 24) / 20) * 20);
      card.y = Math.max(0, Math.round((clientY - bounds.top - card.height / 2 + index * 24) / 20) * 20);
      card.zIndex = currentBoard.cards.length + index + 1;
      additions.push(card);
    }
    const previousCards = currentBoard.cards;
    currentBoard.cards = [...previousCards, ...additions];
    try {
      await persistBoard(currentBoard, true);
    } catch (error) {
      currentBoard.cards = previousCards;
      throw error;
    }
    if (soundEnabled) additions.forEach(() => playMagnetSnap());
    announce(`${additions.length} image ${additions.length === 1 ? "magnet added" : "magnets added"}.`);
  } catch (error) {
    for (const imageId of storedImageIds) {
      await removeStoredImage(imageId).catch((cleanupError) => {
        announce(`Image upload failed and media cleanup failed: ${cleanupError.message}`, true);
      });
    }
    announce(`Couldn't add dropped image${imageFiles.length === 1 ? "" : "s"}: ${error.message}`, true);
  }
}

function updateActiveNote(event) {
  const page = activeNotePage();
  if (!page) return;
  if (event.target === elements.noteTitle) page.title = elements.noteTitle.value;
  else page.body = elements.noteBody.value;
  page.updatedAt = new Date().toISOString();
  renderNoteTabs();
  saveNotepad();
}

function addNecessity(event) {
  event.preventDefault();
  const text = elements.necessityInput.value.trim();
  if (!text) return;
  necessities.unshift({ id: makeId("necessity"), text, checked: false, createdAt: new Date().toISOString() });
  elements.necessityInput.value = "";
  saveNecessities();
  renderNecessities();
}

function toggleNecessity(event) {
  const checkbox = event.target.closest("[data-necessity-toggle]");
  if (!checkbox) return;
  const item = necessities.find((entry) => entry.id === checkbox.dataset.necessityToggle);
  if (!item) return;
  item.checked = checkbox.checked;
  saveNecessities();
  renderNecessities();
}

async function pinNecessity(itemId) {
  const item = necessities.find((entry) => entry.id === itemId);
  if (!item || !currentBoard) return;
  const card = createDefaultCard("note", currentBoard.cards.length);
  card.text = item.text;
  Object.assign(card, findOpenCardPosition(card));
  card.zIndex = Math.max(0, ...currentBoard.cards.map((entry) => Number(entry.zIndex) || 0)) + 1;
  const previousCards = currentBoard.cards;
  currentBoard.cards = [...previousCards, card];
  try {
    await persistBoard(currentBoard, true);
  } catch {
    currentBoard.cards = previousCards;
    canvasController.render();
    return;
  }
  if (soundEnabled) playMagnetSnap();
  announce("Necessity stuck to the wall.");
}

function deleteNecessity(itemId) {
  const previousCount = necessities.length;
  necessities = necessities.filter((entry) => entry.id !== itemId);
  if (necessities.length === previousCount) return;
  saveNecessities();
  renderNecessities();
}

function openBoardDialog(action) {
  pendingBoardAction = action;
  elements.boardDialogTitle.textContent = action === "create" ? "New board" : "Rename board";
  elements.boardForm.querySelector('[type="submit"]').textContent = action === "create" ? "Create board" : "Save name";
  elements.boardNameInput.value = action === "create" ? "" : currentBoard.name;
  elements.boardFormError.textContent = "";
  elements.boardDialog.showModal();
  elements.boardNameInput.focus();
}

async function saveBoardForm(event) {
  event.preventDefault();
  if (!elements.boardForm.reportValidity()) return;
  const name = elements.boardNameInput.value.trim();
  if (!name) {
    elements.boardFormError.textContent = "Enter a board name.";
    return;
  }
  const previousBoard = currentBoard;
  const previousName = currentBoard && currentBoard.name;
  if (pendingBoardAction === "create") {
    currentBoard = { id: makeId("board"), name, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), cards: [] };
  } else {
    currentBoard.name = name;
  }
  try {
    await persistBoard(currentBoard, true);
  } catch (error) {
    if (pendingBoardAction === "create") currentBoard = previousBoard;
    else currentBoard.name = previousName;
    elements.boardFormError.textContent = error.message;
    return;
  }
  renderBoardSwitcher();
  updateBoardHeading();
  elements.boardDialog.close();
  announce(pendingBoardAction === "create" ? "Board created." : "Board renamed.");
}

function openDeleteBoardDialog() {
  if (!currentBoard) return;
  elements.confirmMessage.textContent = `“${currentBoard.name}” and its cards will be permanently deleted from this browser.`;
  elements.confirmDialog.showModal();
}

async function deleteCurrentBoard() {
  if (!currentBoard) return;
  const deletedBoard = currentBoard;
  const deletedId = currentBoard.id;
  await storage.deleteBoard(deletedId).catch((error) => {
    announce(`Couldn't delete this board: ${error.message}`, true);
    throw error;
  });
  const mediaCleanupErrors = [];
  for (const card of deletedBoard.cards) {
    if (card.mediaId) {
      await removeStoredImage(card.mediaId).catch((error) => mediaCleanupErrors.push(error));
    }
  }
  boards = boards.filter((board) => board.id !== deletedId);
  if (boards.length === 0) {
    currentBoard = makeSeedBoard();
    boards = [currentBoard];
    await storage.saveBoard(currentBoard);
  } else {
    currentBoard = boards[0];
  }
  renderBoardSwitcher();
  updateBoardHeading();
  canvasController.render();
  elements.confirmDialog.close();
  announce(mediaCleanupErrors.length
    ? `Board deleted, but ${mediaCleanupErrors.length} image${mediaCleanupErrors.length === 1 ? "" : "s"} could not be removed from local storage.`
    : "Board deleted.", Boolean(mediaCleanupErrors.length));
}

function setMode(nextMode) {
  mode = nextMode;
  elements.editModeButton.setAttribute("aria-pressed", String(mode === "edit"));
  elements.focusModeButton.setAttribute("aria-pressed", String(mode === "focus"));
  elements.addCardButton.disabled = mode === "focus";
  if (mode === "focus") closeAddCardMenu();
  canvasController.refreshMode();
}

function setSessionActive(active, sessionValue = null) {
  try {
    if (sessionValue) localStorage.setItem(SESSION_STORAGE_KEY, sessionValue);
    else localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch (error) {
    announce(`Couldn't save your session preference: ${error.message}`, true);
  }
  if (active) document.documentElement.dataset.sessionActive = "true";
  else delete document.documentElement.dataset.sessionActive;
}

function showAuthGate() {
  workspaceGeneration += 1;
  currentUser = null;
  activeWorkspaceNamespace = null;
  currentBoard = null;
  boards = [];
  document.querySelector("#app-shell").classList.remove("is-switching-account");
  setSessionActive(false);
  canvasController.render();
  renderBoardSwitcher();
  updateBoardHeading();
  updateAuthAccount(null, null);
}

function updateAuthAccount(profile = null, user = currentUser) {
  const name = profile?.name || user?.displayName || "";
  const email = user?.email || "";
  elements.profileGreeting.textContent = name ? `Hi, ${name.trim().split(/\s+/)[0]}` : "";
  elements.profileGreeting.hidden = !name;
  elements.authIdentity.textContent = email || name || (user ? "Your account" : "Sign in");
  elements.authAvatar.textContent = (name || email || "?").trim().charAt(0).toUpperCase();
  elements.signoutButton.hidden = !document.documentElement.dataset.sessionActive;
}

function setAuthTab(nextMode) {
  authTabMode = nextMode === "create" ? "create" : "sign-in";
  for (const tab of document.querySelectorAll("[data-auth-tab]")) {
    const active = tab.dataset.authTab === authTabMode;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-selected", String(active));
  }
  for (const field of document.querySelectorAll("[data-auth-field]")) {
    const visible = authTabMode === "create";
    field.hidden = !visible;
    const input = field.querySelector("input");
    if (input) input.required = visible;
  }
  elements.authSubmit.textContent = authTabMode === "create" ? "Create Account" : "Sign In";
  elements.authError.textContent = "";
}

function openAuthDialog() {
  if (elements.authDialog.open) return;
  elements.authDialogContent.append(elements.authPanel);
  elements.authDialog.showModal();
  setAuthTab("sign-in");
  document.querySelector("#auth-email").focus();
}

function readCachedProfile(userId) {
  try {
    const raw = localStorage.getItem(`my_vibeboard_profile_${userId}`);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    announce(`Couldn't read your saved profile: ${error.message}`, true);
    return null;
  }
}

function isProfileComplete(profile) {
  return profile?.profileCompleted === true &&
    typeof profile.name === "string" && Boolean(profile.name.trim()) &&
    typeof profile.birthday === "string" && Boolean(profile.birthday);
}

function saveCachedProfile(userId, profile) {
  try {
    localStorage.setItem(`my_vibeboard_profile_${userId}`, JSON.stringify({
      name: profile.name,
      birthday: profile.birthday,
      profileCompleted: true,
    }));
  } catch (error) {
    announce(`Profile saved to your account but not this device: ${error.message}`, true);
  }
}

function requestProfileOnboarding(user) {
  elements.profileName.value = user.displayName || "";
  elements.profileBirthday.value = "";
  elements.profileError.textContent = "";
  elements.profileDialog.showModal();
  elements.profileName.focus();
  return new Promise((resolve) => {
    resolveProfileOnboarding = resolve;
  });
}

async function importGuestWorkspace(userId, accountStorage) {
  const marker = `my_vibeboard_guest_imported_${userId}`;
  if (localStorage.getItem(marker) === "true") return;
  const guestStorage = createStorageAdapter({ backend: "local", namespace: "my_vibeboard_guest" });
  const guestBoards = await guestStorage.listBoards();
  if (!guestBoards.length) {
    localStorage.setItem(marker, "true");
    return;
  }
  const accepted = await requestGuestImport();
  if (accepted) {
    const guestMediaStorage = createMediaStorageAdapter({ namespace: "my_vibeboard_guest" });
    for (const board of guestBoards) {
      for (const card of board.cards || []) {
        if (!card.mediaId) continue;
        const blob = await guestMediaStorage.getImage(card.mediaId);
        if (blob) await mediaStorage.putImage(card.mediaId, blob);
      }
    }
    for (const board of guestBoards) await accountStorage.saveBoard(board);
    const guestNotes = await guestStorage.getWorkstationNotes();
    if (guestNotes.pages.length || guestNotes.necessities.length) {
      await accountStorage.saveWorkstationNotes(guestNotes);
    }
  }
  localStorage.setItem(marker, "true");
}

function requestGuestImport() {
  elements.guestImportDialog.showModal();
  return new Promise((resolve) => {
    resolveGuestImport = resolve;
  });
}

function finishGuestImport(accepted) {
  elements.guestImportDialog.close();
  if (resolveGuestImport) resolveGuestImport(accepted);
  resolveGuestImport = null;
}

async function startWorkspace(nextStorage, namespace) {
  setMediaNamespace(namespace);
  if (activeWorkspaceNamespace === namespace && currentBoard) return;
  const generation = ++workspaceGeneration;
  if (countdownTimer !== null) window.clearInterval(countdownTimer);
  storage = nextStorage;
  localNamespace = namespace;
  storageKeys = createLocalStorageKeys(namespace);
  activeWorkspaceNamespace = namespace;
  document.querySelector("#app-shell").classList.add("is-switching-account");
  currentBoard = null;
  boards = [];
  canvasController.render();
  loadPreferences();
  loadWallHeight();
  loadNecessities();
  loadNotepad();
  await loadMentors();
  requestPersistentStorage();

  if (storage.backend === "firestore") {
    try {
      const savedNotes = await storage.getWorkstationNotes();
      if (savedNotes && Array.isArray(savedNotes.pages) && Array.isArray(savedNotes.necessities)) {
        notePages = savedNotes.pages.filter((page) =>
          page && typeof page.id === "string" && typeof page.title === "string" && typeof page.body === "string",
        );
        if (!notePages.length) notePages = [makeNotePage()];
        activeNoteId = notePages.some((page) => page.id === savedNotes.activeNoteId)
          ? savedNotes.activeNoteId
          : notePages[0].id;
        necessities = savedNotes.necessities.filter((item) =>
          item && typeof item.id === "string" && typeof item.text === "string",
        );
        renderNotepad();
        renderNecessities();
        cacheWorkstationNotesLocally();
      }
    } catch (error) {
      announce(`Couldn't sync your notes; showing this account's local copy: ${error.message}`, true);
    }
  }
  if (generation !== workspaceGeneration) return;

  try {
    boards = await storage.listBoards();
  } catch (error) {
    if (storage.backend !== "firestore") throw error;
    announce(`Cloud boards are unavailable; using this account's local copy: ${error.message}`, true);
    storage = createStorageAdapter({ backend: "local", namespace });
    boards = await storage.listBoards();
  }
  if (generation !== workspaceGeneration) return;
  if (!boards.length) {
    currentBoard = makeSeedBoard();
    boards = [currentBoard];
    try {
      await storage.saveBoard(currentBoard);
    } catch (error) {
      if (storage.backend !== "firestore") throw error;
      announce(`Cloud storage is unavailable; saving this board locally: ${error.message}`, true);
      storage = createStorageAdapter({ backend: "local", namespace });
      await storage.saveBoard(currentBoard);
    }
  } else {
    currentBoard = boards[0];
  }
  renderBoardSwitcher();
  updateBoardHeading();
  canvasController.render();
  updateCountdownTimers(elements.canvas);
  countdownTimer = window.setInterval(() => updateCountdownTimers(elements.canvas), 1000);
  document.querySelector("#app-shell").classList.remove("is-switching-account");
}

async function activateAuthenticatedUser(user) {
  if (!user?.uid) return;
  if (activatingUid === user.uid && activationPromise) return activationPromise;
  const namespace = `my_vibeboard_${user.uid}`;
  if (currentUser?.uid === user.uid && activeWorkspaceNamespace === namespace && currentBoard) return;
  activatingUid = user.uid;
  activationPromise = (async () => {
    document.querySelector("#app-shell").classList.add("is-switching-account");
    currentBoard = null;
    boards = [];
    notePages = [];
    activeNoteId = null;
    necessities = [];
    canvasController.render();
    renderBoardSwitcher();
    renderNotepad();
    renderNecessities();
    currentUser = user;
    setSessionActive(true, user.uid);
    activeWorkspaceNamespace = null;
    const accountStorage = createStorageAdapter({
      backend: "firestore",
      database: firebaseClient.database,
      firestoreModule: firebaseClient.firestoreModule,
      userId: user.uid,
      namespace,
    });
    storage = accountStorage;
    localNamespace = namespace;
    storageKeys = createLocalStorageKeys(namespace);
    setMediaNamespace(namespace);
    let profile = null;
    try {
      profile = await accountStorage.getProfile();
    } catch (error) {
      announce(`Couldn't load your account profile: ${error.message}`, true);
      profile = readCachedProfile(user.uid);
    }
    const cachedProfile = readCachedProfile(user.uid);
    if (pendingProfile) {
      profile = pendingProfile;
      pendingProfile = null;
      await accountStorage.saveProfile(profile);
      saveCachedProfile(user.uid, profile);
    } else if (!isProfileComplete(profile) && isProfileComplete(cachedProfile)) {
      profile = cachedProfile;
      try {
        await accountStorage.saveProfile(profile);
      } catch (error) {
        announce(`Profile is available locally but couldn't sync: ${error.message}`, true);
      }
    } else if (!isProfileComplete(profile)) {
      profile = await requestProfileOnboarding(user);
    }
    if (isProfileComplete(profile)) saveCachedProfile(user.uid, profile);
    updateAuthAccount(profile, user);
    if (elements.authDialog.open) elements.authDialog.close();
    try {
      await importGuestWorkspace(user.uid, accountStorage);
    } catch (error) {
      announce(`Guest import couldn't finish; you can retry after reconnecting: ${error.message}`, true);
    }
    await startWorkspace(accountStorage, namespace);
  })().catch((error) => {
    announce(`Couldn't open your private workspace: ${error.message}`, true);
    document.querySelector("#app-shell").classList.remove("is-switching-account");
  }).finally(() => {
    if (activatingUid === user.uid) {
      activatingUid = null;
      activationPromise = null;
    }
  });
  return activationPromise;
}

async function useLocalMode() {
  setSessionActive(true, "guest");
  currentUser = null;
  activeWorkspaceNamespace = null;
  updateAuthAccount(null, null);
  if (firebaseClient?.auth?.currentUser) {
    firebaseClient.authModule.signOut(firebaseClient.auth).catch((error) => {
      announce(`Local mode is active, but Firebase sign-out failed: ${error.message}`, true);
    });
  }
  await startWorkspace(
    createStorageAdapter({ backend: "local", namespace: "my_vibeboard_guest" }),
    "my_vibeboard_guest",
  );
}

async function handleAuthSubmit(event) {
  event.preventDefault();
  elements.authError.textContent = "";
  if (!firebaseClient?.available) {
    elements.authError.textContent = firebaseClient?.reason || "Firebase sign-in is unavailable. Continue in Local Mode.";
    return;
  }
  const data = new FormData(elements.authForm);
  const email = String(data.get("email") || "").trim();
  const password = String(data.get("password") || "");
  try {
    if (authTabMode === "create") {
      pendingProfile = {
        name: String(data.get("name") || "").trim(),
        birthday: String(data.get("birthday") || ""),
      };
      if (!pendingProfile.name || !pendingProfile.birthday) {
        elements.authError.textContent = "Enter your full name and birthday.";
        pendingProfile = null;
        return;
      }
      const credential = await firebaseClient.authModule.createUserWithEmailAndPassword(
        firebaseClient.auth,
        email,
        password,
      );
      setSessionActive(true, credential.user.uid);
      await activateAuthenticatedUser(credential.user);
    } else {
      const credential = await firebaseClient.authModule.signInWithEmailAndPassword(
        firebaseClient.auth,
        email,
        password,
      );
      setSessionActive(true, credential.user.uid);
      await activateAuthenticatedUser(credential.user);
    }
  } catch (error) {
    pendingProfile = null;
    elements.authError.textContent = error.message;
  }
}

async function handleGoogleSignIn() {
  elements.authError.textContent = "";
  if (!firebaseClient?.available) {
    elements.authError.textContent = firebaseClient?.reason || "Google Sign-In is unavailable. Continue in Local Mode.";
    return;
  }
  try {
    const provider = new firebaseClient.authModule.GoogleAuthProvider();
    const credential = await firebaseClient.authModule.signInWithPopup(firebaseClient.auth, provider);
    setSessionActive(true, credential.user.uid);
    await activateAuthenticatedUser(credential.user);
  } catch (error) {
    elements.authError.textContent = error.message;
  }
}

async function saveProfileOnboarding(event) {
  event.preventDefault();
  elements.profileError.textContent = "";
  if (!elements.profileForm.reportValidity() || !currentUser || storage?.backend !== "firestore") return;
  const profile = {
    name: elements.profileName.value.trim(),
    birthday: elements.profileBirthday.value,
  };
  if (!profile.name || !profile.birthday) return;
  try {
    await storage.saveProfile(profile);
    saveCachedProfile(currentUser.uid, profile);
    updateAuthAccount(profile, currentUser);
    elements.profileDialog.close();
    if (resolveProfileOnboarding) resolveProfileOnboarding(profile);
    resolveProfileOnboarding = null;
  } catch (error) {
    elements.profileError.textContent = `Couldn't save your profile: ${error.message}`;
  }
}

async function handleAuthState(user) {
  if (authInitialCallback) {
    authInitialCallback = false;
    const session = localStorage.getItem(SESSION_STORAGE_KEY);
    if (session === "guest") {
      if (user) firebaseClient.authModule.signOut(firebaseClient.auth).catch((error) => {
        announce(`Couldn't clear the previous account session: ${error.message}`, true);
      });
      await useLocalMode();
      return;
    }
  }
  if (user) {
    await activateAuthenticatedUser(user);
    return;
  }
  if (localStorage.getItem(SESSION_STORAGE_KEY) === "guest") {
    await useLocalMode();
    return;
  }
  showAuthGate();
}

async function signOutCurrentUser() {
  try {
    if (firebaseClient?.available && firebaseClient.auth.currentUser) {
      await firebaseClient.authModule.signOut(firebaseClient.auth);
    }
    workspaceGeneration += 1;
    showAuthGate();
    canvasController.render();
    elements.authGate.focus?.();
  } catch (error) {
    announce(`Couldn't sign out: ${error.message}`, true);
  }
}

function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function exportJsonBackup() {
  if (!currentBoard) return;
  const snapshot = { exportedAt: new Date().toISOString(), boards };
  downloadBlob("my-vibeboard-backup.json", new Blob([JSON.stringify(snapshot, null, 2)], { type: "application/json" }));
  announce("JSON backup downloaded.");
}

function exportPngSnapshot() {
  if (!currentBoard) return;
  const width = Math.max(1280, elements.canvas.clientWidth);
  const height = Math.max(720, elements.canvas.clientHeight);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  const dark = document.documentElement.dataset.theme !== "light";
  context.fillStyle = dark ? "#211430" : "#3A2452";
  context.fillRect(0, 0, width, height);
  context.fillStyle = dark ? "#0E0E12" : "#FFFFFF";
  context.strokeStyle = dark ? "#3A2452" : "#0A0A0D";
  context.lineWidth = dark ? 2 : 3;
  for (const card of currentBoard.cards) {
    const x = card.x;
    const y = card.y;
    context.fillRect(x, y, card.width, card.height);
    context.strokeRect(x, y, card.width, card.height);
    context.fillStyle = dark ? "#FFFFFF" : "#0A0A0D";
    context.font = "700 16px Arial";
    context.fillText(card.title || card.text || card.caption || card.type, x + 18, y + 32, card.width - 36);
    context.fillStyle = dark ? "#0E0E12" : "#FFFFFF";
  }
  canvas.toBlob((blob) => {
    if (!blob) return;
    downloadBlob("my-vibeboard-snapshot.png", blob);
    announce("PNG snapshot downloaded.");
  }, "image/png");
}

function closeExportMenu() {
  if (!elements.exportMenu) return;
  elements.exportMenu.hidden = true;
  elements.exportButton.setAttribute("aria-expanded", "false");
}

function bindEvents() {
  elements.addPolaroidButton.addEventListener("click", () => openMentorDialog());
  elements.mentorForm.addEventListener("submit", saveMentorForm);
  elements.mentorAuthorInput.addEventListener("input", scheduleMentorPhotoLookup);
  elements.mentorAuthorInput.addEventListener("blur", scheduleMentorPhotoLookup);
  elements.mentorPhotoUrlInput.addEventListener("input", () => {
    mentorPhotoManualUrl = true;
    showMentorPhotoPreview(elements.mentorPhotoUrlInput.value.trim());
  });
  elements.mentorPhotoFileInput.addEventListener("change", () => {
    const file = elements.mentorPhotoFileInput.files?.[0];
    if (!file) return;
    compressMentorPortrait(file).then(showMentorPhotoPreview).catch(() => {
      elements.mentorPhotoPreviewFrame.replaceChildren(makeMentorMonogram(elements.mentorAuthorInput.value.trim()));
    });
  });
  for (const closeButton of elements.mentorDialog.querySelectorAll("[data-mentor-close]")) {
    closeButton.addEventListener("click", () => {
      editingMentorId = null;
      elements.mentorDialog.close();
    });
  }
  elements.mentorDialog.addEventListener("click", (event) => {
    if (event.target === elements.mentorDialog) {
      editingMentorId = null;
      elements.mentorDialog.close();
    }
  });
  elements.exportButton.addEventListener("click", () => {
    const open = !elements.exportMenu.hidden;
    elements.exportMenu.hidden = open;
    elements.exportButton.setAttribute("aria-expanded", String(!open));
  });
  elements.exportMenu.addEventListener("click", (event) => {
    const action = event.target.closest("[data-export-action]")?.dataset.exportAction;
    if (action === "json") exportJsonBackup();
    if (action === "png") exportPngSnapshot();
    closeExportMenu();
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".export-wrap")) closeExportMenu();
  });
  document.addEventListener("keydown", (event) => {
    const typing = event.target.matches("input, textarea, [contenteditable='true']");
    if (event.key === "Escape") {
      selectedCardId = null;
      elements.canvas.querySelectorAll(".board-card").forEach((card) => card.classList.remove("is-selected"));
      for (const dialog of [elements.cardDialog, elements.boardDialog, elements.confirmDialog, elements.mentorDialog]) {
        if (dialog.open) dialog.close();
      }
      closeExportMenu();
      closeAddCardMenu();
    }
    if (typing) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redoBoard();
      else undoBoard();
    } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
      event.preventDefault();
      redoBoard();
    } else if ((event.key === "Delete" || event.key === "Backspace") && mode === "edit" && selectedCardId) {
      event.preventDefault();
      deleteCard(selectedCardId).catch(() => {});
    }
  });
  elements.authButton.addEventListener("click", openAuthDialog);
  elements.signoutButton.addEventListener("click", () => signOutCurrentUser());
  document.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-auth-tab]");
    if (tab) setAuthTab(tab.dataset.authTab);
  });
  elements.authForm.addEventListener("submit", handleAuthSubmit);
  elements.googleSignin.addEventListener("click", handleGoogleSignIn);
  elements.continueLocal.addEventListener("click", (event) => {
    event.preventDefault();
    if (elements.authDialog.open) elements.authDialog.close();
    useLocalMode().catch((error) => {
      elements.authError.textContent = `Couldn't open Local Mode: ${error.message}`;
    });
  });
  elements.authDialog.addEventListener("close", () => {
    elements.authGate.append(elements.authPanel);
  });
  elements.authDialog.addEventListener("click", (event) => {
    if (event.target === elements.authDialog) elements.authDialog.close();
  });
  elements.profileForm.addEventListener("submit", saveProfileOnboarding);
  elements.profileDialog.addEventListener("cancel", (event) => event.preventDefault());
  elements.importGuestButton.addEventListener("click", () => finishGuestImport(true));
  elements.skipGuestImportButton.addEventListener("click", () => finishGuestImport(false));
  elements.guestImportDialog.addEventListener("cancel", (event) => event.preventDefault());

  elements.boardSwitcher.addEventListener("change", async () => {
    const selected = await storage.getBoard(elements.boardSwitcher.value);
    if (!selected) {
      announce("That board could not be found.", true);
      return;
    }
    currentBoard = selected;
    renderBoardSwitcher();
    updateBoardHeading();
    canvasController.render();
    announce(`Opened ${currentBoard.name}.`);
  });

  document.querySelector("#new-board-button").addEventListener("click", () => openBoardDialog("create"));
  document.querySelector("#rename-board-button").addEventListener("click", () => openBoardDialog("rename"));
  document.querySelector("#delete-board-button").addEventListener("click", openDeleteBoardDialog);
  elements.addCardButton.addEventListener("click", () => {
    const isOpen = !elements.addCardMenu.hidden;
    elements.addCardMenu.hidden = isOpen;
    elements.addCardButton.setAttribute("aria-expanded", String(!isOpen));
  });
  elements.addCardMenu.addEventListener("click", (event) => {
    const item = event.target.closest("[data-card-type]");
    if (!item || !CARD_TYPES.includes(item.dataset.cardType)) return;
    closeAddCardMenu();
    openCardEditor(null, item.dataset.cardType);
  });
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".add-card-wrap")) closeAddCardMenu();
  });
  elements.gridSnapButton.addEventListener("click", () => {
    gridSnap = !gridSnap;
    elements.gridSnapButton.setAttribute("aria-pressed", String(gridSnap));
    elements.gridSnapButton.classList.toggle("is-active", gridSnap);
    savePreferences();
    announce(`Grid snap ${gridSnap ? "on" : "off"}.`);
  });
  elements.editModeButton.addEventListener("click", () => {
    setMode("edit");
    savePreferences();
  });
  elements.focusModeButton.addEventListener("click", () => {
    setMode("focus");
    savePreferences();
  });
  elements.themeToggle.addEventListener("click", () => {
    theme = theme === "dark" ? "light" : "dark";
    applyTheme();
    savePreferences();
  });
  elements.soundToggle.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    applySoundPreference();
    savePreferences();
  });
  elements.wallFitButton.addEventListener("click", () => setWallExtraHeight(0));
  elements.wallExpandButton.addEventListener("click", () => setWallExtraHeight(wallExtraHeight + 400));
  elements.wallShrinkButton.addEventListener("click", () => setWallExtraHeight(wallExtraHeight - 400));
  elements.noteNewButton.addEventListener("click", createNotepadPage);
  elements.noteDeleteButton.addEventListener("click", deleteActiveNotepadPage);
  elements.noteTabs.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-note-id]");
    if (!tab || !notePages.some((page) => page.id === tab.dataset.noteId)) return;
    activeNoteId = tab.dataset.noteId;
    saveNotepad();
    renderNotepad();
  });
  elements.noteTitle.addEventListener("input", updateActiveNote);
  elements.noteBody.addEventListener("input", updateActiveNote);
  elements.necessityForm.addEventListener("submit", addNecessity);
  elements.necessitiesList.addEventListener("change", toggleNecessity);
  elements.necessitiesList.addEventListener("click", (event) => {
    const pinButton = event.target.closest("[data-pin-necessity]");
    const deleteButton = event.target.closest("[data-delete-necessity]");
    if (pinButton) pinNecessity(pinButton.dataset.pinNecessity).catch((error) => {
      announce(`Couldn't stick this necessity to the wall: ${error.message}`, true);
    });
    if (deleteButton) deleteNecessity(deleteButton.dataset.deleteNecessity);
  });
  elements.cardForm.addEventListener("submit", saveCardForm);
  document.querySelector('[data-testid="card-cancel-button"]').addEventListener("click", () => elements.cardDialog.close());
  document.querySelector('[data-testid="card-dialog-close"]').addEventListener("click", () => elements.cardDialog.close());
  elements.cardDialog.addEventListener("close", () => {
    draftCard = null;
    elements.cardForm.reset();
    elements.cardFormFields.replaceChildren();
  });
  elements.boardForm.addEventListener("submit", saveBoardForm);
  document.querySelector('[data-testid="board-cancel-button"]').addEventListener("click", () => elements.boardDialog.close());
  document.querySelector('[data-testid="board-dialog-close"]').addEventListener("click", () => elements.boardDialog.close());
  document.querySelector('[data-testid="confirm-cancel-button"]').addEventListener("click", () => elements.confirmDialog.close());
  document.querySelector('[data-testid="confirm-dialog-close"]').addEventListener("click", () => elements.confirmDialog.close());
  elements.confirmDeleteButton.addEventListener("click", () => deleteCurrentBoard().catch(() => {}));
  for (const dialog of [elements.cardDialog, elements.boardDialog, elements.confirmDialog]) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  }
}

async function initialize() {
  try {
    bindEvents();
    setAuthTab("sign-in");
    const savedSession = localStorage.getItem(SESSION_STORAGE_KEY);
    if (savedSession) {
      updateAuthAccount(
        savedSession === "guest" ? null : readCachedProfile(savedSession),
        savedSession === "guest" ? null : { uid: savedSession },
      );
    }
    firebaseClient = await initializeFirebaseClient();
    if (!firebaseClient.available) {
      if (savedSession === "guest") {
        await useLocalMode();
      } else if (savedSession) {
        const namespace = `my_vibeboard_${savedSession}`;
        setSessionActive(true, savedSession);
        updateAuthAccount(readCachedProfile(savedSession), null);
        announce(`${firebaseClient.reason} Showing this account's local copy.`, true);
        await startWorkspace(createStorageAdapter({ backend: "local", namespace }), namespace);
      } else {
        setSessionActive(false);
        elements.authError.textContent = firebaseClient.reason;
      }
      return;
    }

    firebaseClient.authModule.onAuthStateChanged(
      firebaseClient.auth,
      (user) => {
        handleAuthState(user).catch((error) => {
          announce(`Couldn't restore your account session: ${error.message}`, true);
          showAuthGate();
        });
      },
      (error) => {
        announce(`Firebase session could not be restored: ${error.message}`, true);
        const session = localStorage.getItem(SESSION_STORAGE_KEY);
        if (session === "guest") {
          useLocalMode().catch((fallbackError) => announce(`Local mode failed: ${fallbackError.message}`, true));
        } else if (session) {
          const namespace = `my_vibeboard_${session}`;
          setSessionActive(true, session);
          updateAuthAccount(readCachedProfile(session), { uid: session });
          startWorkspace(createStorageAdapter({ backend: "local", namespace }), namespace)
            .catch((fallbackError) => announce(`Couldn't load the local account copy: ${fallbackError.message}`, true));
        } else {
          showAuthGate();
        }
      },
    );
  } catch (error) {
    announce(`my-VibeBoard couldn't start: ${error.message}`, true);
    elements.authError.textContent = error.message;
  }
}

initialize();