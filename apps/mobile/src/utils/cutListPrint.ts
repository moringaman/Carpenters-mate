import { Platform } from "react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import type { CutPart } from "../types";

export interface CutListPrintOptions {
  /** Design name for the heading, e.g. "Box Sash Window". */
  title: string;
  /** Parts to print, as the engine gives them for one unit. */
  parts: CutPart[];
  /** How many of the design are being made: every quantity is multiplied by it. */
  units: number;
  /** Timber species, shown in the heading when given. */
  species?: string;
  /** Optional note line under the heading, e.g. the overall size. */
  subtitle?: string;
}

const GROUPS: { category: CutPart["category"]; title: string }[] = [
  { category: "solid", title: "Solid timber" },
  { category: "sheet", title: "Sheet material" },
  { category: "glass", title: "Glass" },
  { category: "hardware", title: "Hardware" },
];

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const mm = (n: number) => `${Math.round(n * 10) / 10}`;

/** A print-ready A4 page listing the chosen parts, with quantities for the number of units. */
export function buildCutListHtml({ title, parts, units, species, subtitle }: CutListPrintOptions): string {
  const n = Math.max(1, Math.floor(units));
  const date = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const totalPieces = parts.reduce((s, p) => s + p.qty * n, 0);

  const sections = GROUPS.map(({ category, title: groupTitle }) => {
    const rows = parts.filter((p) => p.category === category);
    if (rows.length === 0) return "";
    const isHardware = category === "hardware";
    const body = rows
      .map(
        (p) => `<tr>
          <td class="tick"><span></span></td>
          <td class="qty">${p.qty * n}</td>
          <td class="name">${esc(p.name)}${p.spec ? `<div class="sub">${esc(p.spec)}</div>` : ""}</td>
          ${isHardware ? `<td class="num" colspan="3"></td>` : `<td class="num">${mm(p.length)}</td><td class="num">${mm(p.width)}</td><td class="num">${mm(p.thickness)}</td>`}
          <td class="notes">${p.notes ? esc(p.notes) : ""}</td>
        </tr>`,
      )
      .join("");
    return `<h2>${groupTitle}</h2>
      <table>
        <thead><tr><th class="tick"></th><th class="qty">Qty</th><th>Part</th><th class="num">Length</th><th class="num">Width</th><th class="num">Thick</th><th>Notes</th></tr></thead>
        <tbody>${body}</tbody>
      </table>`;
  }).join("");

  const meta = [
    `<b>${n}</b> unit${n === 1 ? "" : "s"}`,
    `<b>${totalPieces}</b> piece${totalPieces === 1 ? "" : "s"}`,
    species ? `Timber: <b>${esc(species)}</b>` : "",
    date,
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cut list · ${esc(title)}</title>
<style>
  @page { size: A4; margin: 14mm 12mm; }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #1c1917; font-size: 11pt; margin: 0; }
  header { border-bottom: 2px solid #1c1917; padding-bottom: 6px; margin-bottom: 10px; }
  h1 { font-size: 18pt; margin: 0 0 2px; }
  .subtitle { color: #57534e; margin: 0 0 4px; }
  .meta { display: flex; flex-wrap: wrap; gap: 4px 18px; color: #44403c; }
  h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: .08em; color: #57534e; margin: 16px 0 4px; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  tr { page-break-inside: avoid; break-inside: avoid; }
  th { text-align: left; font-size: 8.5pt; text-transform: uppercase; letter-spacing: .05em; color: #57534e; border-bottom: 1px solid #a8a29e; padding: 4px 6px; }
  td { border-bottom: 1px solid #e7e5e4; padding: 6px; vertical-align: top; }
  .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; width: 1%; }
  td.num { font-size: 12pt; }
  .qty { width: 1%; text-align: right; font-weight: 700; font-size: 12pt; white-space: nowrap; }
  .name { font-weight: 600; }
  .sub { font-weight: 400; font-size: 9pt; color: #44403c; }
  .notes { font-size: 9pt; color: #57534e; width: 28%; }
  .tick { width: 1%; padding-right: 2px; }
  .tick span { display: inline-block; width: 12px; height: 12px; border: 1.5px solid #57534e; border-radius: 2px; margin-top: 2px; }
  footer { margin-top: 14px; font-size: 8.5pt; color: #78716c; }
</style></head>
<body>
  <header>
    <h1>Cut list · ${esc(title)}</h1>
    ${subtitle ? `<p class="subtitle">${esc(subtitle)}</p>` : ""}
    <div class="meta">${meta.map((m) => `<span>${m}</span>`).join("")}</div>
  </header>
  ${sections}
  <footer>All sizes in mm, length × width × thickness. Quantities are for ${n} unit${n === 1 ? "" : "s"}. Made with CarpenterMate.</footer>
</body></html>`;
}

/** Opens the system print dialog (which also offers Save as PDF). */
export async function printCutList(opts: CutListPrintOptions): Promise<void> {
  const html = buildCutListHtml(opts);
  if (Platform.OS === "web") {
    printHtmlOnWeb(html);
    return;
  }
  await Print.printAsync({ html });
}

/** Saves the cut list as a PDF and opens the share sheet (email, WhatsApp, Drive…). */
export async function shareCutListPdf(opts: CutListPrintOptions): Promise<void> {
  const html = buildCutListHtml(opts);
  if (Platform.OS === "web") {
    // browsers save PDFs from the print dialog
    printHtmlOnWeb(html);
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: "application/pdf", UTI: "com.adobe.pdf", dialogTitle: `Cut list · ${opts.title}` });
  } else {
    await Print.printAsync({ uri });
  }
}

/** expo-print on web only prints the current window, so print the page from a hidden frame instead. */
function printHtmlOnWeb(html: string) {
  const frame = document.createElement("iframe");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) return;
  doc.open();
  doc.write(html);
  doc.close();
  const go = () => {
    win.focus();
    win.print();
    setTimeout(() => frame.remove(), 1000);
  };
  if (doc.readyState === "complete") setTimeout(go, 50);
  else frame.onload = go;
}
