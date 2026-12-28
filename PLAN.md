# VibeBoard Design and Data Blueprint

## Layout and themes

- Build an edge-to-edge laptop workspace with the main wall at `width: 100vw; height: 100vh`. The matte magnetic wall is the first section and uses `#3A2452`.
- Place `#workspace-extensions` directly after the wall. It is a modular, smooth-scrolling area reserved for future personal tools and scratchpads; keep its content independent of the wall/card renderer.
- Define theme tokens in `src/styles.css`: `--wall-bg: #3A2452`, `--card-surface`, `--text-primary`, and `--border-magnet`. The wall token stays purple in both themes.
- Dark mode: `--card-surface: #0E0E12` obsidian tiles on the purple wall; use a high-contrast light `--text-primary` and subdued border token.
- Light mode: `--card-surface: #FFFFFF` porcelain tiles on the same purple wall, with `--text-primary: #0A0A0D` black ink and a subtle light border token.
- Switch themes through a root theme attribute/class; cards and controls consume tokens rather than hard-coded theme colors.

## Toolbar and modals

Keep the board controls available at the top of the wall: board switcher, **+ Add Card** menu (`goal`, `countdown`, `image`, `note`), **Grid Snap** toggle, and **Edit / Focus** switch. In Edit mode, show card controls and enable manipulation; Focus mode hides them and prevents card changes.

Use an accessible modal shell with a title/header, type-specific labeled fields, validation errors, Cancel, Save, and a close control. The Add Card menu opens the appropriate card editor. Board switcher actions support create/rename and a confirmation modal for deletion. Cancel/close discards the draft; Save validates before persisting.

## Magnetic canvas (`src/canvas.js`, `src/styles.css`)

- Use Pointer Events and pointer capture. On grab, add a lifted state with a slight tilt, upward movement, and deep shadow. On release/cancel, remove the lifted state and use a spring-like CSS transition to settle.
- Drag from the original grab offset in canvas coordinates so a card does not jump. Convert client positions using the canvas bounds and scale.
- With Grid Snap on, snap `x`, `y`, `width`, and `height` using `Math.round(value / 20) * 20`; with it off, retain the raw geometry. Clamp resized cards to a minimum size.
- Put a visible bottom-right resize handle on each card. Resize from the starting geometry plus pointer delta.
- On pointer down, bring the card forward with `zIndex = max(cards.zIndex) + 1`; persist final geometry and stacking order after the interaction.

## Board and card JSON Schema (`src/firebase.js`)

Use this Draft 2020-12 schema as the persisted board contract. Board timestamps and countdown targets are ISO date-time strings; goal due dates are ISO date strings or `null`. Card coordinates and dimensions are canvas pixels.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "type": "object",
  "required": ["id", "name", "createdAt", "updatedAt", "cards"],
  "properties": {
    "id": { "type": "string" },
    "name": { "type": "string", "minLength": 1 },
    "createdAt": { "type": "string", "format": "date-time" },
    "updatedAt": { "type": "string", "format": "date-time" },
    "cards": {
      "type": "array",
      "items": {
        "oneOf": [
          { "$ref": "#/$defs/GoalCard" },
          { "$ref": "#/$defs/CountdownCard" },
          { "$ref": "#/$defs/ImageCard" },
          { "$ref": "#/$defs/NoteCard" }
        ]
      }
    }
  },
  "$defs": {
    "PositionedCard": {
      "type": "object",
      "required": ["id", "type", "x", "y", "width", "height", "zIndex"],
      "properties": {
        "id": { "type": "string" },
        "type": { "enum": ["goal", "countdown", "image", "note"] },
        "x": { "type": "number", "minimum": 0 },
        "y": { "type": "number", "minimum": 0 },
        "width": { "type": "number", "exclusiveMinimum": 0 },
        "height": { "type": "number", "exclusiveMinimum": 0 },
        "zIndex": { "type": "integer", "minimum": 0 }
      }
    },
    "GoalCard": {
      "allOf": [
        { "$ref": "#/$defs/PositionedCard" },
        {
          "type": "object",
          "required": ["type", "title", "currentAmount", "targetAmount", "currency", "dueDate", "checklist"],
          "properties": {
            "type": { "const": "goal" },
            "title": { "type": "string" },
            "currentAmount": { "type": "number", "minimum": 0 },
            "targetAmount": { "type": "number", "exclusiveMinimum": 0 },
            "currency": { "type": "string", "minLength": 1 },
            "dueDate": { "type": ["string", "null"], "format": "date" },
            "checklist": {
              "type": "array",
              "items": {
                "type": "object",
                "required": ["id", "text", "checked"],
                "properties": {
                  "id": { "type": "string" },
                  "text": { "type": "string" },
                  "checked": { "type": "boolean" }
                }
              }
            }
          }
        }
      ]
    },
    "CountdownCard": {
      "allOf": [
        { "$ref": "#/$defs/PositionedCard" },
        {
          "type": "object",
          "required": ["type", "title", "targetDate"],
          "properties": {
            "type": { "const": "countdown" },
            "title": { "type": "string" },
            "targetDate": { "type": "string", "format": "date-time" }
          }
        }
      ]
    },
    "ImageCard": {
      "allOf": [
        { "$ref": "#/$defs/PositionedCard" },
        {
          "type": "object",
          "required": ["type", "src", "alt", "caption"],
          "properties": {
            "type": { "const": "image" },
            "src": { "type": "string", "format": "uri" },
            "alt": { "type": "string" },
            "caption": { "type": "string" }
          }
        }
      ]
    },
    "NoteCard": {
      "allOf": [
        { "$ref": "#/$defs/PositionedCard" },
        {
          "type": "object",
          "required": ["type", "text", "color"],
          "properties": {
            "type": { "const": "note" },
            "text": { "type": "string" },
            "color": { "type": "string", "pattern": "^#[0-9A-Fa-f]{6}$" }
          }
        }
      ]
    }
  }
}
```

## Storage adapter (`src/firebase.js`)

Expose one async API regardless of backend:

```text
createStorageAdapter({ backend, firestore, userId }) -> {
  listBoards(): Promise<Board[]>,
  getBoard(boardId): Promise<Board | null>,
  saveBoard(board): Promise<void>,
  deleteBoard(boardId): Promise<void>,
  subscribeBoards?(onChange, onError): unsubscribe
}
```

Start with `backend: "local"` using `localStorage` key `vibeboard:boards:v1`, storing the board collection as JSON. Implement the same contract for Firestore at `users/{userId}/boards/{boardId}`. `saveBoard` upserts a board and updates `updatedAt`; `listBoards` orders by `updatedAt`. Surface parse, storage, and remote errors to callers; never silently fall back between backends. Optional subscriptions notify on collection changes and return an unsubscribe function.
