import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  FILE_INPUT_BUTTON_LABEL,
  FILE_INPUT_EMPTY_LABEL,
  FileInput,
} from "@/components/shared/file-input";

// Bug: native-file-input-ux (.specify/bugs/native-file-input-ux)
// The native <input type="file"> made its "No file chosen" text clickable and
// rendered it in the browser's (English) locale. FileInput hides the native
// control and renders an Indonesian "Pilih File" button plus inert status text.

function render(props: Parameters<typeof FileInput>[0] = {}) {
  const html = renderToStaticMarkup(createElement(FileInput, props));
  const doc = new DOMParserLite(html);
  return { html, doc };
}

// Minimal markup inspection without a DOM dependency (vitest runs in node).
class DOMParserLite {
  constructor(private readonly html: string) {}

  tag(name: string): string[] {
    return this.html.match(new RegExp(`<${name}\\b[^>]*>`, "g")) ?? [];
  }

  statusSpan(): string {
    const match = this.html.match(/<span\b[^>]*id="[^"]*-status"[^>]*>([^<]*)<\/span>/);
    if (!match) throw new Error("status span not found");
    return match[0];
  }
}

describe("FileInput (bug: native-file-input-ux)", () => {
  it("renders Indonesian copy and no browser-native English strings", () => {
    const { html } = render();

    expect(FILE_INPUT_BUTTON_LABEL).toBe("Pilih File");
    expect(FILE_INPUT_EMPTY_LABEL).toBe("Belum ada file dipilih");
    expect(html).toContain(">Pilih File<");
    expect(html).toContain(">Belum ada file dipilih<");
    expect(html).not.toMatch(/No file chosen|Choose File/i);
  });

  it("shows the parent-provided selection label", () => {
    const { doc } = render({ selectedLabel: "roster-2026.csv" });

    expect(doc.statusSpan()).toContain(">roster-2026.csv<");
  });

  it("falls back to the empty label for null or empty selection", () => {
    expect(render({ selectedLabel: null }).doc.statusSpan()).toContain(
      `>${FILE_INPUT_EMPTY_LABEL}<`
    );
    expect(render({ selectedLabel: "" }).doc.statusSpan()).toContain(
      `>${FILE_INPUT_EMPTY_LABEL}<`
    );
  });

  it("forwards accept, multiple, disabled and id to a visually hidden file input", () => {
    const { doc } = render({
      id: "org-profile-avatar",
      accept: ".pdf,application/pdf",
      multiple: true,
      disabled: true,
    });

    const [input] = doc.tag("input");
    expect(input).toContain('type="file"');
    expect(input).toContain('id="org-profile-avatar"');
    expect(input).toContain('accept=".pdf,application/pdf"');
    expect(input).toContain("multiple");
    expect(input).toContain("disabled");
    expect(input).toContain('class="sr-only"');
    expect(input).toContain('tabindex="-1"');
  });

  it("keeps the status text inert: a plain span, not a label or button", () => {
    const { doc, html } = render({ selectedLabel: "berkas.pdf" });

    const status = doc.statusSpan();
    expect(status.startsWith("<span")).toBe(true);
    expect(status).not.toMatch(/onclick|role="button"|tabindex/i);
    // The button is the only picker trigger; it points at the status text so
    // screen readers announce the current selection.
    expect(doc.tag("label")).toHaveLength(0);
    const statusId = status.match(/id="([^"]+)"/)![1];
    expect(html).toMatch(
      new RegExp(`<button\\b[^>]*aria-describedby="${statusId}"[^>]*>`)
    );
  });

  it("disables the picker button together with the input", () => {
    const { doc } = render({ disabled: true });

    const [button] = doc.tag("button");
    expect(button).toContain('type="button"');
    expect(button).toContain("disabled");
  });
});
