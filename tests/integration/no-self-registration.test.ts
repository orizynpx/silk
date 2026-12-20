import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();

function listFilesRecursive(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const entries = readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...listFilesRecursive(full));
    } else {
      results.push(full);
    }
  }
  return results;
}

describe("No student self-registration regression check (FR-001, FR-057)", () => {
  it("has no legacy root app/ or lib/auth.ts files", () => {
    expect(existsSync(path.join(ROOT, "app"))).toBe(false);
    expect(existsSync(path.join(ROOT, "lib", "auth.ts"))).toBe(false);
  });

  it("has no student self-registration route under src/app", () => {
    const appFiles = listFilesRecursive(path.join(ROOT, "src", "app")).map(
      (f) => path.relative(ROOT, f).replace(/\\/g, "/")
    );

    const forbiddenRoutes = appFiles.filter(
      (file) =>
        file.includes("/register/student") ||
        file.includes("/signup") ||
        file.includes("/register/page.tsx")
    );

    expect(forbiddenRoutes).toEqual([]);
  });

  it("does not expose any student self-registration Server Action in src/features/auth/actions.ts", () => {
    const source = readFileSync(
      path.join(ROOT, "src", "features", "auth", "actions.ts"),
      "utf8"
    );

    expect(source).not.toMatch(/export\s+async\s+function\s+registerStudent\b/);
    expect(source).not.toMatch(/export\s+async\s+function\s+signupStudent\b/);
  });

  it("login form shows admin-contact recovery notice and links only to organization signup", () => {
    const loginFormSource = readFileSync(
      path.join(ROOT, "src", "features", "auth", "login-form.tsx"),
      "utf8"
    );

    expect(loginFormSource).toContain("Lupa kata sandi? Hubungi admin.");
    expect(loginFormSource).toContain("/register/organization");
    expect(loginFormSource).not.toContain("/register/student");
  });
});
