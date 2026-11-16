import { expect, test } from "bun:test";
import { receiptExport } from "../src/lib/receipt-export";
test("CSV exports only explicit receipt fields, never payload or identifiers", () => {
  const result = receiptExport([{ receipt_id: "receipt", payload: "private-payload", tenant_id: "private-owner" }], "csv");
  expect(result).toContain("receipt");
  expect(result).not.toContain("private-payload");
  expect(result).not.toContain("private-owner");
});
test("CSV prevents spreadsheet formula execution", () => {
  expect(receiptExport([{ receipt_id: "=DANGEROUS()" }], "csv")).toContain("'=DANGEROUS()");
});
test("NDJSON retains genuine null anchor without inventing proof", () => {
  expect(JSON.parse(receiptExport([{ receipt_id: "receipt", anchor: null }], "ndjson"))).toEqual({ receipt_id: "receipt", anchor: null });
});