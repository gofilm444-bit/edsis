import { expect, test } from "@playwright/test";
import { superAdminCredentials } from "./helpers/env";

test.describe("autentikasi dan platform", () => {
  test("menampilkan validasi login dan pesan kredensial salah", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Masuk" }).click();

    await expect(page.getByText("Email tidak valid")).toBeVisible();
    await expect(page.getByText("Password wajib diisi")).toBeVisible();

    await page.getByLabel("Email").fill("admin@example.com");
    await page.getByLabel("Password").fill("Salah123");
    await page.getByRole("button", { name: "Masuk" }).click();

    await expect(page.getByText("Email atau password tidak valid")).toBeVisible();
  });

  test("login Super Admin membuka dashboard dan akses platform", async ({ page }) => {
    const credentials = superAdminCredentials();
    expect(credentials.email, "SUPER_ADMIN_EMAIL wajib tersedia").toBeTruthy();
    expect(credentials.password, "SUPER_ADMIN_PASSWORD wajib tersedia").toBeTruthy();

    await page.goto("/login");
    await page.getByLabel("Email").fill(credentials.email!);
    await page.getByLabel("Password").fill(credentials.password!);
    await page.getByRole("button", { name: "Masuk" }).click();

    await expect(page).toHaveURL(/\/platform$/);
    await expect(page.getByRole("heading", { name: "Dashboard Platform" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Akses Platform" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pratinjau Semua Role" })).toBeVisible();

    await page.getByRole("link", { name: "Akses Platform" }).click();
    await expect(page).toHaveURL(/\/platform\/access$/);
    await expect(page.getByRole("heading", { name: "Akses Platform" })).toBeVisible();
    await expect(page.getByRole("table")).toContainText(credentials.email!);
    await expect(page.getByRole("button", { name: "Kelola Role" }).first()).toBeVisible();
  });

  test("forgot password memberi respons generik", async ({ page }) => {
    const credentials = superAdminCredentials();
    expect(credentials.email, "SUPER_ADMIN_EMAIL wajib tersedia").toBeTruthy();

    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(credentials.email!);
    await page.getByRole("button", { name: "Kirim instruksi" }).click();

    await expect(
      page.getByText("Jika email terdaftar, instruksi reset password akan dikirim.")
    ).toBeVisible();
  });
});
