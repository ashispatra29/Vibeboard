import { expect, test } from "@playwright/test";

const baseURL = process.env.VIBEBOARD_URL || "http://127.0.0.1:4173";

test("local onboarding, goal editing, theme, anchor, drag, and reload persistence", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(baseURL);

  await expect(page.getByTestId("auth-tab-sign-in")).toBeVisible();
  await page.getByTestId("auth-tab-create").click();
  await expect(page.getByTestId("auth-full-name")).toBeVisible();
  await expect(page.getByTestId("auth-birthday")).toBeVisible();
  await page.getByTestId("auth-tab-sign-in").click();
  await page.getByTestId("continue-local").click();

  await expect(page.locator("#auth-gate")).toBeHidden();
  await expect(page).toHaveTitle("my-VibeBoard — Vision 2027");
  await expect(page.locator(".board-card")).toHaveCount(4);
  const seedGoal = await page.evaluate(() => {
    const boards = JSON.parse(localStorage.getItem("my_vibeboard_guest_boards"));
    return boards[0].cards.find((card) => card.type === "goal");
  });
  expect(seedGoal.currency).toBe("INR");

  const goal = page.locator('.board-card[data-card-type="goal"]').first();
  await goal.locator('[data-goal-amount-field="currentAmount"]').click();
  const savedInput = goal.locator('input[data-goal-amount-field="currentAmount"]');
  await savedInput.fill("777");
  await savedInput.press("Enter");
  await expect(goal.locator('[data-goal-amount-field="currentAmount"]')).toHaveText("₹777");
  await goal.locator('[data-goal-amount-field="targetAmount"]').click();
  const targetInput = goal.locator('input[data-goal-amount-field="targetAmount"]');
  await targetInput.fill("2000");
  await targetInput.press("Enter");
  await expect(goal.locator("[data-progress-percent]")).toHaveText("39%");

  await page.getByTestId("workspace-scroll-link").click();
  await expect(page).toHaveURL(/#my-VibeBoard$/);
  await page.getByTestId("back-to-wall-link").click();

  await page.getByTestId("sound-toggle").click();
  await page.getByTestId("add-card-button").click();
  await page.getByTestId("add-note-card").click();
  await page.getByTestId("card-text-input").fill("E2E persistence magnet");
  await page.getByTestId("card-save-button").click();

  const magnet = page.locator('.board-card[data-card-type="note"]').filter({
    hasText: "E2E persistence magnet",
  });
  await expect(magnet).toBeVisible();
  await magnet.scrollIntoViewIfNeeded();
  const startingPosition = await magnet.evaluate((element) => ({
    x: Number.parseFloat(element.style.left),
    y: Number.parseFloat(element.style.top),
  }));
  const bounds = await magnet.boundingBox();
  if (!bounds) throw new Error("The new magnet has no visible bounds.");

  await page.mouse.move(bounds.x + 55, bounds.y + 22);
  await page.mouse.down();
  await page.mouse.move(bounds.x + 112, bounds.y + 79, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() =>
    magnet.evaluate((element) => Number.parseFloat(element.style.left)),
  ).not.toBe(startingPosition.x);
  const movedPosition = await magnet.evaluate((element) => ({
    x: Number.parseFloat(element.style.left),
    y: Number.parseFloat(element.style.top),
  }));

  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.reload();

  await expect(page.locator("#auth-gate")).toBeHidden();
  await expect(page).toHaveTitle("my-VibeBoard — Vision 2027");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".board-card")).toHaveCount(5);
  await expect(page.getByTestId("sound-toggle")).toHaveAttribute("aria-pressed", "false");
  const restoredGoal = page.locator('.board-card[data-card-type="goal"]').first();
  await expect(restoredGoal.locator('[data-goal-amount-field="currentAmount"]')).toHaveText("₹777");
  await expect(restoredGoal.locator('[data-goal-amount-field="targetAmount"]')).toHaveText("₹2,000");
  const restoredMagnet = page.locator('.board-card[data-card-type="note"]').filter({
    hasText: "E2E persistence magnet",
  });
  await expect(restoredMagnet).toBeVisible();
  await expect.poll(() =>
    restoredMagnet.evaluate((element) => Number.parseFloat(element.style.left)),
  ).toBe(movedPosition.x);
  await expect.poll(() =>
    restoredMagnet.evaluate((element) => Number.parseFloat(element.style.top)),
  ).toBe(movedPosition.y);
  await page.getByTestId("signout-button").click();
  await expect(page.locator("#auth-gate")).toBeVisible();
});

test("boots cleanly with export, PWA, checklist, and keyboard controls", async ({ page }) => {
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("Failed to load resource")) {
      consoleErrors.push(message.text());
    }
  });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(baseURL);
  await page.getByTestId("continue-local").click();

  await expect(page.getByTestId("export-button")).toBeVisible();
  await page.getByTestId("export-button").click();
  await expect(page.getByTestId("export-json")).toBeVisible();
  await expect(page.getByTestId("export-png")).toBeVisible();
  await expect(page.getByTestId("grid-snap-toggle")).toBeVisible();
  await expect(page.getByTestId("theme-toggle")).toBeVisible();
  await expect(page.getByTestId("sound-toggle")).toBeVisible();

  const note = page.locator('.board-card[data-card-type="note"]').first();
  await note.locator(".card-checklist-input").fill("New milestone");
  await note.locator(".card-checklist-add-button").click();
  await expect(note.locator(".card-checklist-text").filter({ hasText: "New milestone" })).toBeVisible();

  await page.keyboard.press("Control+z");
  await expect(note.locator(".card-checklist-text").filter({ hasText: "New milestone" })).toHaveCount(0);
  await page.keyboard.press("Control+y");
  await expect(note.locator(".card-checklist-text").filter({ hasText: "New milestone" })).toBeVisible();

  expect(consoleErrors).toEqual([]);
});

test("renders mentor corkboard and supports add and inline edit", async ({ page }) => {
  const consoleErrors = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("Failed to load resource")) {
      consoleErrors.push(message.text());
    }
  });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(baseURL);
  await page.getByTestId("continue-local").click();

  await expect(page.getByTestId("mentor-corkboard")).toBeVisible();
  const corkboardVisual = await page.getByTestId("mentor-corkboard").evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      backgroundImage: style.backgroundImage,
      borderImage: style.borderImageSource,
      insetShadow: style.boxShadow,
    };
  });
  expect(corkboardVisual.backgroundImage).not.toBe("none");
  expect(corkboardVisual.borderImage).not.toBe("none");
  expect(corkboardVisual.insetShadow).toContain("rgba");
  await expect(page.getByTestId("mentor-polaroids").locator(".mentor-polaroid")).toHaveCount(10);
  const hoverCard = page.locator(".mentor-polaroid").first();
  await hoverCard.hover();
  await expect(hoverCard).toHaveCSS("transform", /matrix.*-4/);
  await expect(hoverCard.locator(".mentor-portrait")).toHaveCSS("overflow", "hidden");
  await expect(hoverCard.locator(".mentor-portrait")).toHaveCSS("aspect-ratio", "1 / 0.78");
  await page.getByTestId("add-polaroid-button").click();
  await expect(page.getByTestId("mentor-quote-input")).toBeVisible();
  await page.getByTestId("mentor-quote-input").fill("Small steps become remarkable journeys.");
  await page.getByTestId("mentor-author-input").fill("Test Mentor");
  await page.getByTestId("mentor-save-button").click();
  await expect(page.getByTestId("mentor-polaroids").locator(".mentor-polaroid")).toHaveCount(11);

  const mentorCard = page.locator(".mentor-polaroid").filter({
    has: page.getByRole("button", { name: "Edit Test Mentor" }),
  });
  await mentorCard.locator(".mentor-author").click();
  const authorInput = mentorCard.locator(".mentor-inline-author-input");
  await authorInput.fill("Updated Mentor");
  await authorInput.press("Enter");
  await expect(page.locator(".mentor-polaroid").filter({ hasText: "Updated Mentor" }).locator(".mentor-author")).toHaveText("— Updated Mentor");

  expect(consoleErrors).toEqual([]);
});

test("auto-resolves mentor portraits with manual and local priority", async ({ page }) => {
  test.setTimeout(60000);
  await page.route("https://en.wikipedia.org/**", async (route) => {
    const url = route.request().url();
    if (url.includes("/w/api.php")) {
      await route.fulfill({
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify([ "Test Mentor", ["Test Mentor"], [""], [""] ]),
      });
    } else {
      await route.fulfill({
        contentType: "application/json",
        headers: { "Access-Control-Allow-Origin": "*" },
        body: JSON.stringify({
          type: "standard",
          originalimage: {
            source: "https://upload.wikimedia.org/test-original-portrait.jpg",
          },
        }),
      });
    }
  });
  await page.route("https://commons.wikimedia.org/**", async (route) => {
    await route.fulfill({
      contentType: "application/json",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: JSON.stringify({
        type: "standard",
        originalimage: {
          source: "https://upload.wikimedia.org/test-original-portrait.jpg",
        },
      }),
    });
  });
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(baseURL);
  await page.getByTestId("continue-local").click();
  await page.getByTestId("add-polaroid-button").click();
  await page.getByTestId("mentor-author-input").fill("Test Mentor");
  await expect(page.getByTestId("mentor-photo-url-input")).toHaveValue(
    "https://upload.wikimedia.org/test-original-portrait.jpg",
    { timeout: 10000 },
  );

  await page.getByTestId("mentor-photo-url-input").fill("https://example.com/manual-portrait.jpg");
  await page.getByTestId("mentor-quote-input").fill("Manual URL should win.");
  await page.getByTestId("mentor-save-button").click();
  await expect(page.locator(".mentor-polaroid").filter({ hasText: "Manual URL should win." })).toBeVisible();

  await page.getByTestId("add-polaroid-button").click();
  await page.getByTestId("mentor-author-input").fill("Local Mentor");
  await page.getByTestId("mentor-photo-url-input").fill("https://example.com/ignored.jpg");
  await page.getByTestId("mentor-photo-file-input").setInputFiles({
    name: "portrait.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFElEQVR42mNkYPj/nwAIFwIDjQADAAsQ6XyZ7G2wAAAAAElFTkSuQmCC",
      "base64",
    ),
  });
  await page.getByTestId("mentor-quote-input").fill("Local file should win.");
  await page.getByTestId("mentor-save-button").click();
  const localCard = page.locator(".mentor-polaroid").filter({ hasText: "Local Mentor" });
  await expect(localCard).toBeVisible();
  await expect(localCard.locator(".mentor-portrait img")).toHaveAttribute("src", /^data:image\/jpeg;base64,/);
});
