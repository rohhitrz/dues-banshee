import { expect, test } from "@playwright/test";

// Requirement 9.6. /landing is public, so both tests run with no session.
test.use({ storageState: { cookies: [], origins: [] } });

test("signed-out /landing returns 200 and shows the hero h1", async ({ page }) => {
  const response = await page.goto("/landing");
  expect(response?.status()).toBe(200);

  await expect(
    page.getByRole("heading", { level: 1, name: "They forgot your invoice. The taxman won't." }),
  ).toBeVisible();
});

test.describe("with reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("the hero has no canvas", async ({ page }) => {
    await page.goto("/landing");
    await expect(
      page.getByRole("heading", { level: 1, name: "They forgot your invoice. The taxman won't." }),
    ).toBeVisible();

    // Give the gate effect and any dynamic import time to run before asserting absence.
    await page.waitForTimeout(1000);

    await expect(page.locator('section[aria-label="Hero"] canvas')).toHaveCount(0);
  });
});
