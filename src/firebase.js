export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyCYFtN3XfUm_eoSZ92rkn2NRUNruWlGRI4",
  authDomain: "my-vibeboard.firebaseapp.com",
  projectId: "my-vibeboard",
  storageBucket: "my-vibeboard.firebasestorage.app",
  messagingSenderId: "437447754111",
  appId: "1:437447754111:web:8dab12f5934284368a5a4a",
  measurementId: "G-GCN0K4R4KX",
};

const LEGACY_BOARDS_KEY = "vibeboard:boards:v1";
const LEGACY_KEYS = {
  preferences: "vibeboard:preferences:v1",
  scratchpad: "vibeboard:scratchpad:v1",
  notepad: "vibeboard:notepad:v1",
  necessities: "vibeboard:necessities:v1",
  wallHeight: "vibeboard:wall-height:v1",
};
const MEDIA_DATABASE_NAME = "vibeboard_media";
const MEDIA_STORE_NAME = "images";

export function createLocalStorageKeys(namespace = "my_vibeboard_guest") {
  const prefix = namespace.replace(/_+$/, "");
  return {
    boards: `${prefix}_boards`,
    preferences: `${prefix}_preferences`,
    scratchpad: `${prefix}_scratchpad`,
    notepad: `${prefix}_notepad`,
    necessities: `${prefix}_necessities`,
    wallHeight: `${prefix}_wall_height`,
    mentors: `${prefix}_mentors`,
  };
}

export const GUEST_STORAGE_KEYS = createLocalStorageKeys();
export const STORAGE_KEY = GUEST_STORAGE_KEYS.boards;
export const PREFERENCES_STORAGE_KEY = GUEST_STORAGE_KEYS.preferences;
export const SCRATCHPAD_STORAGE_KEY = GUEST_STORAGE_KEYS.scratchpad;
export const NOTEPAD_STORAGE_KEY = GUEST_STORAGE_KEYS.notepad;
export const NECESSITIES_STORAGE_KEY = GUEST_STORAGE_KEYS.necessities;
export const WALL_HEIGHT_STORAGE_KEY = GUEST_STORAGE_KEYS.wallHeight;
export const MENTORS_STORAGE_KEY = GUEST_STORAGE_KEYS.mentors;
export const SESSION_STORAGE_KEY = "my_vibeboard_session";

function assertBoardCollection(value) {
  if (!Array.isArray(value)) throw new Error("Saved board data is not a board collection.");
  return value;
}

function createLocalAdapter(storage, namespace) {
  if (storage === undefined) {
    try {
      storage = globalThis.localStorage;
    } catch (error) {
      throw new Error(`localStorage is unavailable: ${error.message}`);
    }
  }
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    throw new Error("localStorage is unavailable.");
  }
  const keys = createLocalStorageKeys(namespace);
  if (namespace === "my_vibeboard_guest") {
    for (const [field, legacyKey] of Object.entries(LEGACY_KEYS)) {
      if (storage.getItem(keys[field]) === null) {
        const legacyValue = storage.getItem(legacyKey);
        if (legacyValue !== null) storage.setItem(keys[field], legacyValue);
      }
    }
  }

  const readBoards = () => {
    let raw = storage.getItem(keys.boards);
    if (raw === null && namespace === "my_vibeboard_guest") {
      raw = storage.getItem(LEGACY_BOARDS_KEY);
      if (raw !== null) storage.setItem(keys.boards, raw);
    }
    if (raw === null) return [];
    try {
      return assertBoardCollection(JSON.parse(raw));
    } catch (error) {
      throw new Error(`Could not read saved boards: ${error.message}`);
    }
  };
  const orderBoards = (boards) =>
    boards.sort((first, second) =>
      String(second.updatedAt || "").localeCompare(String(first.updatedAt || "")),
    );
  const broadcastChange = () => {
    if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
      window.dispatchEvent(new Event(`vibeboard:boards-changed:${namespace}`));
    }
  };
  const saveBoardSync = (board) => {
    if (!board || !board.id) throw new Error("A board with an id is required.");
    const savedBoard = { ...board, updatedAt: new Date().toISOString() };
    const boards = readBoards();
    const index = boards.findIndex((entry) => entry.id === savedBoard.id);
    if (index === -1) boards.push(savedBoard);
    else boards[index] = savedBoard;
    storage.setItem(keys.boards, JSON.stringify(boards));
    Object.assign(board, savedBoard);
    broadcastChange();
    return savedBoard;
  };
  const cacheBoard = (board) => {
    if (!board || !board.id) throw new Error("A board with an id is required.");
    const cachedBoard = { ...board };
    const boards = readBoards();
    const index = boards.findIndex((entry) => entry.id === cachedBoard.id);
    if (index === -1) boards.push(cachedBoard);
    else boards[index] = cachedBoard;
    storage.setItem(keys.boards, JSON.stringify(boards));
    broadcastChange();
    return cachedBoard;
  };
  const readJSON = (key, fallback) => {
    const raw = storage.getItem(key);
    if (raw === null) return fallback;
    const value = JSON.parse(raw);
    return value;
  };
  const saveWorkstationNotes = (notes) => {
    if (!notes || !Array.isArray(notes.pages) || !Array.isArray(notes.necessities)) {
      throw new Error("Valid workstation notes and necessities are required.");
    }
    storage.setItem(keys.notepad, JSON.stringify({
      activeNoteId: notes.activeNoteId,
      pages: notes.pages,
    }));
    storage.setItem(keys.necessities, JSON.stringify(notes.necessities));
  };

  return {
    backend: "local",
    namespace,
    keys,
    cacheBoard,
    async listBoards() {
      return orderBoards(readBoards());
    },
    async getBoard(boardId) {
      return readBoards().find((board) => board.id === boardId) || null;
    },
    saveBoardSync,
    async saveBoard(board) {
      return saveBoardSync(board);
    },
    async deleteBoard(boardId) {
      storage.setItem(keys.boards, JSON.stringify(readBoards().filter((board) => board.id !== boardId)));
      broadcastChange();
    },
    async getWorkstationNotes() {
      const notepad = readJSON(keys.notepad, null);
      const savedNecessities = readJSON(keys.necessities, []);
      return {
        activeNoteId: notepad?.activeNoteId || null,
        pages: Array.isArray(notepad?.pages) ? notepad.pages : [],
        necessities: Array.isArray(savedNecessities) ? savedNecessities : [],
      };
    },
    async saveWorkstationNotes(notes) {
      saveWorkstationNotes(notes);
    },
    async getMentorPolaroids() {
      const raw = storage.getItem(keys.mentors);
      if (!raw) return null;
      try {
        const value = JSON.parse(raw);
        return Array.isArray(value) ? value : null;
      } catch {
        return null;
      }
    },
    async saveMentorPolaroids(polaroids) {
      storage.setItem(keys.mentors, JSON.stringify(polaroids));
    },
    subscribeBoards(onChange, onError = console.error) {
      if (typeof window === "undefined") return () => {};
      let active = true;
      const eventName = `vibeboard:boards-changed:${namespace}`;
      const notify = () => {
        if (active) Promise.resolve().then(() => orderBoards(readBoards())).then(onChange).catch(onError);
      };
      const onStorage = (event) => {
        if (event.key === keys.boards) notify();
      };
      window.addEventListener("storage", onStorage);
      window.addEventListener(eventName, notify);
      return () => {
        active = false;
        window.removeEventListener("storage", onStorage);
        window.removeEventListener(eventName, notify);
      };
    },
  };
}

export async function initializeFirebaseClient(config = FIREBASE_CONFIG) {
  const configured = config &&
    typeof config.apiKey === "string" && config.apiKey.length > 0 &&
    typeof config.projectId === "string" && config.projectId.length > 0 &&
    typeof config.appId === "string" && config.appId.length > 0;
  if (!configured) {
    return { available: false, reason: "Firebase keys are not configured." };
  }

  try {
    const [appModule, authModule, firestoreModule, analyticsModule] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-analytics.js"),
    ]);
    const app = appModule.getApps().length
      ? appModule.getApp()
      : appModule.initializeApp(config);
    const auth = authModule.getAuth(app);
    const database = firestoreModule.getFirestore(app);
    await authModule.setPersistence(auth, authModule.browserLocalPersistence);
    let analytics = null;
    try {
      if (await analyticsModule.isSupported()) {
        analytics = analyticsModule.getAnalytics(app);
      }
    } catch (error) {
      console.warn("Firebase Analytics is unavailable in this browser.", error);
    }
    return {
      available: true,
      app,
      auth,
      database,
      analytics,
      authModule,
      firestoreModule,
    };
  } catch (error) {
    return {
      available: false,
      reason: `Firebase could not initialize: ${error.message}`,
      error,
    };
  }
}

function createFirestoreAdapter({ database, userId, firestoreModule, storage, namespace }) {
  if (!database || !firestoreModule || !userId) {
    throw new Error("Firestore storage requires an initialized database, modules, and userId.");
  }
  const { collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, setDoc } = firestoreModule;
  const boardsCollection = collection(database, "users", userId, "boards");
  const localAdapter = createLocalAdapter(storage, namespace);
  const profileDocument = doc(database, "users", userId, "profile", "info");
  const notesDocument = doc(database, "users", userId, "workstation", "notes");
  const userDocument = doc(database, "users", userId);
  const orderBoards = (boards) =>
    boards.sort((first, second) =>
      String(second.updatedAt || "").localeCompare(String(first.updatedAt || "")),
    );

  return {
    backend: "firestore",
    namespace,
    keys: localAdapter.keys,
    async listBoards() {
      const snapshot = await getDocs(boardsCollection);
      const boards = orderBoards(snapshot.docs.map((entry) => entry.data()));
      for (const board of boards) localAdapter.cacheBoard(board);
      return boards;
    },
    async getBoard(boardId) {
      const snapshot = await getDoc(doc(database, "users", userId, "boards", boardId));
      return snapshot.exists() ? snapshot.data() : null;
    },
    async saveBoard(board) {
      if (!board || !board.id) throw new Error("A board with an id is required.");
      const savedBoard = { ...board, updatedAt: new Date().toISOString() };
      localAdapter.cacheBoard(savedBoard);
      await setDoc(doc(database, "users", userId, "boards", savedBoard.id), savedBoard);
      Object.assign(board, savedBoard);
      return savedBoard;
    },
    async deleteBoard(boardId) {
      await deleteDoc(doc(database, "users", userId, "boards", boardId));
      await localAdapter.deleteBoard(boardId);
    },
    async getProfile() {
      const snapshot = await getDoc(profileDocument);
      return snapshot.exists() ? snapshot.data() : null;
    },
    async saveProfile(profile) {
      await setDoc(profileDocument, {
        name: profile.name,
        birthday: profile.birthday,
        profileCompleted: true,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    },
    async getWorkstationNotes() {
      const snapshot = await getDoc(notesDocument);
      return snapshot.exists() ? snapshot.data() : null;
    },
    async saveWorkstationNotes(notes) {
      await localAdapter.saveWorkstationNotes(notes);
      await setDoc(notesDocument, {
        activeNoteId: notes.activeNoteId,
        pages: notes.pages,
        necessities: notes.necessities,
        updatedAt: new Date().toISOString(),
      }, { merge: true });
    },
    async getMentorPolaroids() {
      const snapshot = await getDoc(userDocument);
      if (!snapshot.exists()) return null;
      const data = snapshot.data();
      return Array.isArray(data.mentorPolaroids) ? data.mentorPolaroids : null;
    },
    async saveMentorPolaroids(polaroids) {
      await localAdapter.saveMentorPolaroids(polaroids);
      await setDoc(userDocument, {
        mentorPolaroids: polaroids,
        mentorPolaroidsUpdatedAt: new Date().toISOString(),
      }, { merge: true });
    },
    subscribeBoards(onChange, onError = console.error) {
      return onSnapshot(boardsCollection, (snapshot) => {
        const boards = orderBoards(snapshot.docs.map((entry) => entry.data()));
        for (const board of boards) localAdapter.cacheBoard(board);
        onChange(boards);
      }, onError);
    },
  };
}

export function createStorageAdapter({
  backend = "local",
  database = null,
  firestoreModule = null,
  userId = null,
  namespace = userId ? `my_vibeboard_${userId}` : "my_vibeboard_guest",
  storage,
} = {}) {
  if (backend === "local") return createLocalAdapter(storage, namespace);
  if (backend === "firestore") {
    return createFirestoreAdapter({ database, userId, firestoreModule, storage, namespace });
  }
  throw new Error(`Unsupported storage backend: ${backend}`);
}

function openMediaDatabase(indexedDBFactory) {
  if (!indexedDBFactory || typeof indexedDBFactory.open !== "function") {
    return Promise.reject(new Error("IndexedDB is unavailable in this browser."));
  }
  return new Promise((resolve, reject) => {
    const request = indexedDBFactory.open(MEDIA_DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(MEDIA_STORE_NAME)) {
        request.result.createObjectStore(MEDIA_STORE_NAME, { keyPath: "imageId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open the image store."));
    request.onblocked = () => reject(new Error("The image store upgrade is blocked by another tab."));
  });
}

export function createMediaStorageAdapter({
  indexedDB: indexedDBFactory = globalThis.indexedDB,
  namespace = "my_vibeboard_guest",
} = {}) {
  let databasePromise;
  const scopedImageId = (imageId) => `${namespace}:${imageId}`;
  const getDatabase = () => {
    if (!databasePromise) databasePromise = openMediaDatabase(indexedDBFactory);
    return databasePromise;
  };

  return {
    async putImage(imageId, blob) {
      if (!imageId || typeof Blob === "undefined" || !(blob instanceof Blob)) {
        throw new Error("An image id and original image Blob are required.");
      }
      const database = await getDatabase();
      await new Promise((resolve, reject) => {
        const transaction = database.transaction(MEDIA_STORE_NAME, "readwrite");
        transaction.objectStore(MEDIA_STORE_NAME).put({ imageId: scopedImageId(imageId), blob });
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error("Could not save the image."));
        transaction.onabort = () => reject(transaction.error || new Error("Image saving was interrupted."));
      });
    },
    async getImage(imageId) {
      if (!imageId) return null;
      const database = await getDatabase();
      return new Promise((resolve, reject) => {
        const transaction = database.transaction(MEDIA_STORE_NAME, "readonly");
        const objectStore = transaction.objectStore(MEDIA_STORE_NAME);
        const request = objectStore.get(scopedImageId(imageId));
        let blob = null;
        request.onsuccess = () => {
          if (request.result) {
            blob = request.result.blob;
          } else if (namespace === "my_vibeboard_guest") {
            const legacyRequest = objectStore.get(imageId);
            legacyRequest.onsuccess = () => {
              blob = legacyRequest.result ? legacyRequest.result.blob : null;
            };
            legacyRequest.onerror = () => reject(legacyRequest.error || new Error("Could not read the image."));
          }
        };
        request.onerror = () => reject(request.error || new Error("Could not read the image."));
        transaction.oncomplete = () => resolve(blob);
        transaction.onerror = () => reject(transaction.error || new Error("Could not read the image."));
        transaction.onabort = () => reject(transaction.error || new Error("Image reading was interrupted."));
      });
    },
    async deleteImage(imageId) {
      if (!imageId) return;
      const database = await getDatabase();
      await new Promise((resolve, reject) => {
        const transaction = database.transaction(MEDIA_STORE_NAME, "readwrite");
        const objectStore = transaction.objectStore(MEDIA_STORE_NAME);
        objectStore.delete(scopedImageId(imageId));
        if (namespace === "my_vibeboard_guest") objectStore.delete(imageId);
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error || new Error("Could not delete the image."));
        transaction.onabort = () => reject(transaction.error || new Error("Image deletion was interrupted."));
      });
    },
  };
}
