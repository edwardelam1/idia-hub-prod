export function receiptExport(rows: Record<string, unknown>[], format: "csv" | "ndjson") {
  if (format === "ndjson") return rows.map((row) => JSON.stringify(row)).join("\n") + "\n";
  const fields = ["receipt_id", "created_at", "status", "record_count", "sanitized_hash", "business_id", "payment_source", "pay_center_id", "anchor"];
  const cell = (value: unknown) => {
    const text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
    return `"${(/^[=+@\-\t\r]/.test(text) ? "'" : "") + text.replace(/"/g, '""')}"`;
  };
  return [fields.join(","), ...rows.map((row) => fields.map((field) => cell(row[field])).join(","))].join("\r\n");
}