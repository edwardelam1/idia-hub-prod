export function receiptExport(rows: Record<string, unknown>[], format: "csv" | "ndjson") {
  const fields = ["receipt_id", "created_at", "status", "record_count", "sanitized_hash", "business_id", "payment_source", "pay_center_id", "anchor"];
  if (format === "ndjson") return rows.map((row) => JSON.stringify(Object.fromEntries(fields.filter((field) => field in row).map((field) => [field, row[field]])))).join("\n") + "\n";
  const cell = (value: unknown) => {
    const text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
    return `"${(/^[=+@\-\t\r]/.test(text) ? "'" : "") + text.replace(/"/g, '""')}"`;
  };
  return [fields.join(","), ...rows.map((row) => fields.map((field) => cell(row[field])).join(","))].join("\r\n");
}