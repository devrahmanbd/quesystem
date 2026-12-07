function csvCell(value: string | number): string {
  const text = String(value);
  const safe = typeof value === "string" && /^[ \t\r\n]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

export function downloadCsv(filename: string, rows: ReadonlyArray<ReadonlyArray<string | number>>) {
  const body = rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
  const download = document.createElement("a");
  download.href = url;
  download.download = filename;
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
