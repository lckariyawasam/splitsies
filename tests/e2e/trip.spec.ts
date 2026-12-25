import { expect, test, type Page } from "@playwright/test";

async function createTrip(page: Page, others = "Ben, Chloe") {
  await page.goto("/");
  await page.getByRole("link", { name: "New trip" }).click();
  await page.getByLabel("Trip name").fill("Lisbon weekend");
  await page.getByLabel("Currency").selectOption("EUR");
  await page.getByLabel("Your name").fill("Asha");
  await page.getByLabel("Who else is going?").fill(others);
  await page.getByLabel("Trip code").fill("Purple otter 42");
  await page.getByRole("button", { name: "Create trip" }).click();
  await expect(page).toHaveURL(/\/t\/[\w-]{22}$/);
  return page.url();
}

async function addExpense(page: Page, title: string, amount: string) {
  await page.getByRole("link", { name: "Add expense" }).click();
  await page.getByLabel("What was it?").fill(title);
  await page.getByLabel("Amount in EUR").fill(amount);
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
}

test("a wrong trip code creates nothing and keeps the form", async ({ page }) => {
  await page.goto("/new");
  await page.getByLabel("Trip name").fill("Sneaky trip");
  await page.getByLabel("Currency").selectOption("EUR");
  await page.getByLabel("Your name").fill("Mallory");
  await page.getByLabel("Trip code").fill("guess");
  await page.getByRole("button", { name: "Create trip" }).click();
  await expect(page.getByText("That trip code isn't right")).toBeVisible();
  await expect(page).toHaveURL(/\/new$/);
  await expect(page.getByLabel("Trip name")).toHaveValue("Sneaky trip");
  await page.goto("/");
  await expect(page.getByText("Your trips")).toHaveCount(0);
});

test("two phones create, join, add, edit, settle and undo", async ({ page, browser }) => {
  const url = await createTrip(page);
  await addExpense(page, "Apartment", "90");
  await expect(page.getByText("You get back")).toBeVisible();
  await expect(page.getByText("€60.00", { exact: true })).toBeVisible();

  // A second phone opens the link from the chat and picks a name.
  const phone2 = await (await browser.newContext()).newPage();
  await phone2.goto(url);
  await expect(phone2).toHaveURL(/\/join$/);
  await phone2.getByRole("button", { name: "Ben" }).click();
  await expect(phone2.getByText("You owe", { exact: true })).toBeVisible();
  await expect(phone2.getByText("€30.00", { exact: true })).toBeVisible();

  // Ben edits it to an uneven split, and the form won't save until it adds up.
  await phone2.getByRole("link", { name: "Apartment" }).click();
  await phone2.getByText("Percent").click();
  await phone2.getByLabel("Asha", { exact: true }).fill("50");
  await phone2.getByLabel("Ben", { exact: true }).fill("25");
  await expect(phone2.getByText("25% left to assign.")).toBeVisible();
  await phone2.getByRole("button", { name: "Save changes" }).click();
  await expect(phone2.getByRole("alert").filter({ hasText: "left to assign" })).toBeVisible();
  await phone2.getByLabel("Chloe", { exact: true }).fill("25");
  await phone2.getByRole("button", { name: "Save changes" }).click();
  await expect(phone2.getByText("You owe", { exact: true })).toBeVisible();
  await expect(phone2.getByText("€22.50", { exact: true })).toBeVisible();

  // Settle: a part payment, then the rest.
  await phone2.getByRole("link", { name: "Settle up" }).click();
  const bens = phone2.getByRole("listitem").filter({ hasText: "Ben pays Asha" });
  await bens.getByRole("button", { name: "Paid a different amount" }).click();
  await bens.getByLabel("Amount paid").fill("10");
  await bens.getByRole("button", { name: "Mark paid" }).click();
  await expect(bens).toContainText("€12.50");
  await bens.getByRole("button", { name: "Mark paid" }).click();
  await expect(bens).toHaveCount(0);
  await phone2.getByRole("button", { name: "Mark paid" }).click();
  await expect(phone2.getByText("Everyone is settled up.")).toBeVisible();

  // The first phone sees it all, and undoes the last payment.
  await page.getByRole("link", { name: "History" }).click();
  await expect(page.getByText("Split: Asha, Ben, Chloe → Asha 50%, Ben 25%, Chloe 25%")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).first().click();
  await expect(page.getByText("removed a payment: Chloe to Asha, €22.50")).toBeVisible();
  await page.getByRole("link", { name: "Expenses" }).click();
  await expect(page.getByText("€22.50", { exact: true })).toBeVisible();

  // The home page remembers the trip.
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Lisbon weekend" })).toBeVisible();
});

test("a dropped connection keeps the form, and retrying adds one expense", async ({ page, context }) => {
  await createTrip(page);
  await page.getByRole("link", { name: "Add expense" }).click();
  await page.getByLabel("What was it?").fill("Taxi");
  await page.getByLabel("Amount in EUR").fill("12,50");

  await context.setOffline(true);
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByText("Couldn't reach the server")).toBeVisible();
  await expect(page.getByLabel("What was it?")).toHaveValue("Taxi");
  await context.setOffline(false);

  // This time the server saves it, but the reply never arrives.
  await page.route("**/add", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort();
  });
  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page.getByRole("button", { name: "Add expense" })).toBeEnabled();
  await expect(page.getByText("Couldn't reach the server")).toBeVisible();
  await page.unroute("**/add");

  await page.getByRole("button", { name: "Add expense" }).click();
  await expect(page).toHaveURL(/\/t\/[\w-]{22}$/);
  await expect(page.getByRole("link", { name: "Taxi" })).toHaveCount(1);
  await expect(page.getByText("€12.50 in total")).toBeVisible();
});

test("two people editing at once: the second is told, not overwritten", async ({ page, browser }) => {
  const url = await createTrip(page);
  await addExpense(page, "Dinner", "60");
  const phone2 = await (await browser.newContext()).newPage();
  await phone2.goto(url);
  await phone2.getByRole("button", { name: "Ben" }).click();

  await page.getByRole("link", { name: "Dinner" }).click();
  await phone2.getByRole("link", { name: "Dinner" }).click();
  await phone2.getByLabel("Amount in EUR").fill("75");
  await phone2.getByRole("button", { name: "Save changes" }).click();
  await expect(phone2.getByText("€75.00 in total")).toBeVisible();

  await page.getByLabel("Amount in EUR").fill("65");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Someone else changed this")).toBeVisible();
  await page.getByRole("button", { name: "Load the latest version" }).click();
  await expect(page.getByLabel("Amount in EUR")).toHaveValue("75.00");
  await page.getByRole("button", { name: "Delete expense" }).click();
  await expect(page.getByText("Nothing yet.")).toBeVisible();
});

test("people, link replacement and bad links", async ({ page, browser }) => {
  const oldUrl = await createTrip(page, "");
  await expect(page.getByText("Invite your friends")).toBeVisible();
  await page.getByRole("link", { name: "People" }).click();
  await page.getByLabel("Name of person to add").fill("Dan");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("button", { name: "Remove Dan" }).click();
  await expect(page.getByRole("button", { name: "Remove Dan" })).toHaveCount(0);

  await page.getByRole("button", { name: "Replace link" }).click();
  await page.getByRole("button", { name: "Yes, replace it" }).click();
  await expect(page).not.toHaveURL(new RegExp(oldUrl));
  await expect(page.getByLabel("Trip link")).toHaveValue(page.url().replace("/people", ""));
  const newUrl = page.url().replace("/people", "");

  const other = await (await browser.newContext()).newPage();
  const response = await other.goto(oldUrl);
  expect(response?.status()).toBe(404);
  expect(response?.headers()["x-robots-tag"]).toContain("noindex");
  await other.goto("/");
  await other.getByLabel("Got a trip link?").fill("hello");
  await other.getByRole("button", { name: "Open" }).click();
  await expect(other.getByText("doesn't look like a trip link")).toBeVisible();
  await other.getByLabel("Got a trip link?").fill(`Join us! ${newUrl}`);
  await other.getByRole("button", { name: "Open" }).click();
  await other.getByLabel("Not on the list?").fill("Eve");
  await other.getByRole("button", { name: "Join" }).click();
  await expect(other.getByText("Eve (you)")).toBeVisible();
});
