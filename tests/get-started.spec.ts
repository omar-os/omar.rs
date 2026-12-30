import { expect, test } from "@playwright/test";

for (const locale of ["", "zh/"]) {
  test(`/${locale} copies the full setup prompt and keeps manual installation available`, async ({
    page,
  }) => {
    await page.goto(`/${locale}#get-started`);
    const agent = page.locator("#agent-tab");
    const manual = page.locator("#manual-tab");
    const prompt = page.locator("#setup-prompt");
    const copy = page.locator(".copy-prompt");
    await expect(agent).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#manual-setup")).toBeHidden();
    await expect(prompt).toBeHidden();

    await copy.click();
    await expect(copy).toHaveText(locale ? "已复制" : "Copied");
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    await page.locator(".prompt-preview summary").click();
    await expect(prompt).toBeVisible();
    expect(copied).toBe(await prompt.innerText());
    expect(copied).toContain(`https://omar.rs/${locale}docs/`);
    expect(copied).toContain("https://github.com/omar-os/omar");
    expect(copied.match(/^\d\./gm)).toEqual(["1.", "2.", "3.", "4.", "5."]);

    await agent.press("ArrowLeft");
    await expect(manual).toBeFocused();
    await expect(page.locator("#agent-setup")).toBeHidden();
    await page.getByRole("tab", { name: "Homebrew" }).click();
    await expect(page.locator("#install-panel code")).toHaveText(
      "brew install omar-os/omar/omar",
    );
    await agent.click();
    await expect(prompt).toBeVisible();
  });
}

test("a phone without clipboard access reveals and selects the prompt", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await page.goto("/#get-started");
  await page.getByRole("button", { name: "Copy prompt" }).click();
  const prompt = page.locator("#setup-prompt");
  await expect(prompt).toBeVisible();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe(
    await prompt.innerText(),
  );
  const setup = page.locator("#cta-quickstart");
  expect(await setup.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
  for (const control of await setup
    .locator("button:visible, summary:visible, a:visible")
    .all()) {
    expect((await control.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
});
