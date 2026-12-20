import { expect, test } from "@playwright/test";

test.describe("Indonesian-first copy audit (US20)", () => {
  test("login page renders Indonesian copy and admin-contact recovery notice", async ({
    page,
  }) => {
    await page.goto("/login");

    await expect(page.locator("html")).toHaveAttribute("lang", "id");
    await expect(
      page.getByRole("heading", { name: /Masuk ke SILK ULM/i })
    ).toBeVisible();
    await expect(page.getByLabel("Username/Email")).toBeVisible();
    await expect(page.getByRole("button", { name: "Masuk" })).toBeVisible();
    await expect(
      page.getByText("Lupa kata sandi? Hubungi admin.")
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: /Daftar Organisasi/i })
    ).toBeVisible();
  });

  test("organization signup page renders Indonesian copy and level options", async ({
    page,
  }) => {
    await page.goto("/register/organization");

    await expect(page.locator("html")).toHaveAttribute("lang", "id");
    await expect(
      page.getByRole("heading", { name: /Daftar Akun Organisasi/i })
    ).toBeVisible();
    await expect(page.getByLabel("Tingkat Organisasi")).toContainText(
      "Himpunan Prodi"
    );
  });
});
