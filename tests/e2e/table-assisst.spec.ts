import { expect, test } from "@playwright/test";

const TABLE_1_URL = "/r/classic-foods/t/cf-t01-8k4m9p2x";
const TABLE_2_URL = "/r/classic-foods/t/cf-t02-3v7n5q9r";
const TABLE_6_URL = "/r/classic-foods/t/cf-t06-7p3r9x5k";

test.describe("Table Assiisst — Classic Foods Mobile & End-to-End Pilot", () => {
  test("handles invalid QR, closed table, and assisted entry", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/r/classic-foods/t/nonexistent-token-123");
    await expect(page.getByText("Table QR Not Recognised")).toBeVisible();

    await page.goto(TABLE_6_URL);
    await expect(page.getByText("Table 6 is not open for ordering yet")).toBeVisible();

    // Assisted entry on Table 2 (without phone number)
    await page.goto(TABLE_2_URL);
    await expect(page.getByRole("button", { name: /Continue to menu/i })).toBeVisible();
    await page.screenshot({ path: "test-results/entry-360px.png" });
    await page.getByRole("button", { name: /Continue without mobile number/i }).click();
    await expect(page.getByPlaceholder(/Search dishes/i)).toBeVisible();
  });

  test("laptop layout proportions and zero horizontal overflow across landing, entry, menu, and staff login", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 820 });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Classic Foods" })).toBeVisible();
    await expect(page.getByText("Customer Table QR Links")).toBeVisible();
    await expect(page.getByRole("link", { name: /Open Staff Panel/i })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    ).toBe(false);
    await page.screenshot({ path: "test-results/home-laptop.png" });

    await page.goto("/staff");
    await expect(page.getByRole("heading", { name: "Staff Control Panel" })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    ).toBe(false);
    await page.screenshot({ path: "test-results/staff-login-laptop.png" });

    await page.goto(TABLE_2_URL);
    await expect(page.getByRole("button", { name: /Continue to menu/i })).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    ).toBe(false);
    await page.screenshot({ path: "test-results/entry-laptop.png" });

    await page.getByRole("button", { name: /Continue without mobile number/i }).click();
    await expect(page.getByPlaceholder(/Search dishes/i)).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
    ).toBe(false);
    await page.screenshot({ path: "test-results/menu-laptop.png" });
  });

  test("complete multi-phone + staff RBAC + kitchen + assistance + cancellation + billing + session isolation", async ({
    browser,
  }) => {
    const ctxPhoneA = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const ctxPhoneB = await browser.newContext({ viewport: { width: 360, height: 800 } });
    const ctxStaff = await browser.newContext({ viewport: { width: 1280, height: 820 } });

    const phoneA = await ctxPhoneA.newPage();
    const phoneB = await ctxPhoneB.newPage();
    const staffPage = await ctxStaff.newPage();

    // 1. Phone A scans Table 1 QR and enters mobile number without OTP
    await phoneA.goto(TABLE_1_URL);
    await expect(phoneA.getByRole("heading", { name: "Classic Foods" })).toBeVisible();
    await phoneA.getByLabel(/Mobile number/i).fill("9876543210");
    await phoneA.getByRole("button", { name: /Continue to menu/i }).click();
    await expect(phoneA.getByPlaceholder(/Search dishes/i)).toBeVisible();

    // Reload Phone A to verify session cookie + unified API shell restores the active workspace
    await phoneA.reload();
    await expect(phoneA.getByPlaceholder(/Search dishes/i)).toBeVisible();

    // Verify 320px/360px/390px/430px have zero horizontal overflow & capture screenshots
    for (const width of [320, 360, 390, 430]) {
      await phoneA.setViewportSize({ width, height: 800 });
      const overflow = await phoneA.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `Horizontal overflow detected at ${width}px`).toBe(false);
      if (width === 320) {
        await phoneA.screenshot({ path: "test-results/menu-320px.png" });
      }
    }
    await phoneA.setViewportSize({ width: 390, height: 844 });
    await phoneA.screenshot({ path: "test-results/menu-390px.png" });

    // Verify bottom navigation items meet >=44px touch target height
    const navHeights = await phoneA.evaluate(() =>
      Array.from(document.querySelectorAll('nav[aria-label="Primary table navigation"] button')).map(
        (b) => b.getBoundingClientRect().height
      )
    );
    for (const h of navHeights) {
      expect(h).toBeGreaterThanOrEqual(44);
    }

    // 2. Phone A adds French Fries (1 tap) and Gobi 65 (variant sheet)
    await phoneA.getByRole("button", { name: "Add French Fries" }).click();
    await expect(phoneA.getByText(/1 item in table cart/i)).toBeVisible();

    await phoneA.getByText("Gobi 65").click();
    await expect(phoneA.getByRole("dialog").getByText("Choose portion size")).toBeVisible();
    await phoneA.screenshot({ path: "test-results/dish-sheet-390px.png" });
    await phoneA.getByRole("dialog").getByText("500 ml").click();
    await phoneA.getByRole("dialog").getByRole("button", { name: /Add to table cart/i }).click();
    await expect(phoneA.getByText(/2 items in table cart/i)).toBeVisible();

    // 3. Phone B joins Table 1 and sees shared cart synchronized
    await phoneB.goto(TABLE_1_URL);
    await phoneB.getByLabel(/Mobile number/i).fill("9876500001");
    await phoneB.getByRole("button", { name: /Continue to menu/i }).click();
    await expect(phoneB.getByText(/2 items in table cart/i)).toBeVisible();

    // Phone B adds Veg Fried Rice, opens shared cart sheet, and submits Round 1
    await phoneB.getByRole("button", { name: "Add Veg Fried Rice" }).click();
    await phoneB.getByText(/3 items in table cart/i).click();
    await expect(phoneB.getByText("Shared Table Cart")).toBeVisible();
    await phoneB.screenshot({ path: "test-results/cart-360px.png" });
    await phoneB.getByRole("button", { name: /Send order for approval/i }).click();
    await expect(phoneB.getByText("Round 1", { exact: true })).toBeVisible();
    await expect(phoneB.getByText(/Awaiting staff approval/i).first()).toBeVisible();

    // 4. Phone A requests Drinking water in 1 tap on Assistance tab
    await phoneA.getByRole("button", { name: "Assistance" }).click();
    await expect(phoneA.getByText("How can we help?")).toBeVisible();
    await phoneA.getByRole("button", { name: "Request" }).first().click();
    await expect(phoneA.getByText(/Sent · Waiting for staff/i)).toBeVisible();
    await phoneA.screenshot({ path: "test-results/assistance-390px.png" });

    // 5. Phone A requests partial cancellation for French Fries
    await phoneA.getByRole("button", { name: "Orders" }).click();
    await phoneA.screenshot({ path: "test-results/orders-390px.png" });
    await phoneA.getByRole("button", { name: "Request cancellation" }).first().click();
    await phoneA.getByRole("button", { name: /Send cancellation request/i }).click();
    await expect(phoneA.getByText(/Pending manager approval/i)).toBeVisible();

    // 6a. Verify Billing role CANNOT approve cancellations (RBAC check)
    await staffPage.goto("/staff");
    await staffPage.getByRole("button", { name: "Billing" }).click();
    await staffPage.getByRole("button", { name: "Sign in to Staff Panel" }).click();
    await staffPage.getByRole("button", { name: /Cancellations/i }).click();
    await expect(staffPage.getByText(/Manager authorisation is required/i)).toBeVisible();
    await staffPage.getByRole("button", { name: /Switch Role/i }).click();

    // Phone B adds another dish as Round 2, so Manager can reject Round 2 and verify rejection UX
    await phoneB.getByRole("button", { name: "Menu" }).click();
    await phoneB.getByRole("button", { name: "Add French Fries" }).click();
    await phoneB.getByText(/1 item in table cart/i).click();
    await phoneB.getByRole("button", { name: /Send order for approval/i }).click();
    await expect(phoneB.getByText("Round 2", { exact: true })).toBeVisible();

    // Kitchen cannot start awaiting_approval rounds and sees manager-approval guidance
    await staffPage.getByRole("button", { name: "Kitchen" }).click();
    await staffPage.getByRole("button", { name: "Sign in to Staff Panel" }).click();
    await expect(
      staffPage.getByText(/Waiting for manager approval before kitchen preparation starts/i).first()
    ).toBeVisible();

    // 6b. Manager logs in, approves Round 1 & rejects Round 2 with reason
    await staffPage.getByRole("button", { name: /Switch Role/i }).click();
    await staffPage.getByRole("button", { name: "Manager" }).click();
    await staffPage.getByRole("button", { name: "Sign in to Staff Panel" }).click();
    await expect(staffPage.getByText(/Karthik \(Manager\)/)).toBeVisible();

    const round1Card = staffPage.locator("article").filter({ hasText: "Round 1" });
    const round2Card = staffPage.locator("article").filter({ hasText: "Round 2" });
    await round1Card.getByRole("button", { name: /Approve & Accept/i }).click();
    await expect(staffPage.getByText(/Round 1 accepted/i)).toBeVisible();
    await round2Card.getByRole("button", { name: "Reject" }).click();
    await expect(staffPage.getByText(/Round 2 rejected/i)).toBeVisible();
    await expect(phoneB.getByText(/Rejected/i).first()).toBeVisible();
    await staffPage.screenshot({ path: "test-results/staff-orders-desktop.png" });

    // Kitchen role progresses order -> Preparing -> Ready to Serve
    await staffPage.getByRole("button", { name: /Switch Role/i }).click();
    await staffPage.getByRole("button", { name: "Kitchen" }).click();
    await staffPage.getByRole("button", { name: "Sign in to Staff Panel" }).click();
    await staffPage.getByRole("button", { name: "Start Preparing" }).first().click();
    await staffPage.getByRole("button", { name: "Mark Ready to Serve" }).first().click();

    // Waiter acknowledges & completes assistance + marks food served
    await staffPage.getByRole("button", { name: /Switch Role/i }).click();
    await staffPage.getByRole("button", { name: "Waiter" }).click();
    await staffPage.getByRole("button", { name: "Sign in to Staff Panel" }).click();
    await staffPage.getByRole("button", { name: /Mark Served to Table/i }).first().click();
    await staffPage.getByRole("button", { name: /Assistance/i }).click();
    await staffPage.getByRole("button", { name: "Acknowledge" }).first().click();
    await staffPage.getByRole("button", { name: "Complete" }).first().click();

    // Manager approves cancellation & checks QR generator
    await staffPage.getByRole("button", { name: /Switch Role/i }).click();
    await staffPage.getByRole("button", { name: "Manager" }).click();
    await staffPage.getByRole("button", { name: "Sign in to Staff Panel" }).click();
    await staffPage.getByRole("button", { name: /Cancellations/i }).click();
    await staffPage.getByRole("button", { name: "Approve Cancellation" }).first().click();

    await staffPage.getByRole("button", { name: /Table QR Cards/i }).click();
    await expect(staffPage.getByText(/Printable Table QR Cards \(15 tables\)/i)).toBeVisible();
    await staffPage.screenshot({ path: "test-results/staff-qr-cards.png" });

    // 7. Customer views Bill, requests final bill, Billing settles offline payment
    await phoneA.getByRole("button", { name: "Bill" }).click();
    await expect(phoneA.getByText(/Gobi 65/i)).toBeVisible();
    await phoneA.getByRole("button", { name: /Request final bill/i }).click();
    await expect(phoneA.getByText(/Final bill requested/i).first()).toBeVisible();

    await staffPage.getByRole("button", { name: /Switch Role/i }).click();
    await staffPage.getByRole("button", { name: "Billing" }).click();
    await staffPage.getByRole("button", { name: "Sign in to Staff Panel" }).click();
    await staffPage.getByRole("button", { name: /Tables & Billing/i }).click();

    const table1Card = staffPage.locator("div.rounded-xl").filter({
      has: staffPage.getByRole("heading", { name: "Table 1", exact: true }),
    });

    // Billing Counter previews itemised bill & prints before recording settlement
    await table1Card.getByRole("button", { name: /View & Print Bill/i }).click();
    await expect(staffPage.getByRole("dialog", { name: /Bill preview/i })).toBeVisible();
    await expect(staffPage.getByRole("dialog").getByText(/Gobi 65/i)).toBeVisible();
    await staffPage.getByRole("button", { name: "Done" }).click();

    await table1Card.getByRole("button", { name: "Record Paid" }).click();
    await expect(staffPage.getByText(/Offline payment recorded/i)).toBeVisible();

    await expect(phoneA.getByText(/Paid & Settled/i)).toBeVisible();
    await phoneA.screenshot({ path: "test-results/bill-settled-390px.png" });

    // Billing closes Table 1 session -> customer sees Dining Session Completed
    await table1Card.getByRole("button", { name: "Close Session" }).click();
    await expect(phoneA.getByText("Dining Session Completed")).toBeVisible();

    // Reopen fresh session on Table 1 -> new customer starts with ₹0 bill & empty cart
    await expect(table1Card.getByRole("button", { name: "Open Dining Session" })).toBeVisible();
    await table1Card.getByRole("button", { name: "Open Dining Session" }).click();
    await expect(staffPage.getByText(/Fresh dining session opened for Table 1/i)).toBeVisible();

    const phoneC = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    await phoneC.goto(TABLE_1_URL);
    await phoneC.getByLabel(/Mobile number/i).fill("9876543210");
    await phoneC.getByRole("button", { name: /Continue to menu/i }).click();
    await phoneC.getByRole("button", { name: "Bill" }).click();
    await expect(phoneC.getByText(/No confirmed dishes billed yet/i)).toBeVisible();

    await ctxPhoneA.close();
    await ctxPhoneB.close();
    await ctxStaff.close();
  });
});
