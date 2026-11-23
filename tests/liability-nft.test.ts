import { expect, test } from "bun:test";
import { liabilityNft } from "../src/lib/liability-nft";
const contract = "0x1234567890123456789012345678901234567890";
const hash = `0x${"a".repeat(64)}`;

test("token id alone identifies a mint, including token zero", () => {
  const nft = liabilityNft({ nft_token_id: 0 }, contract);
  expect(nft.minted).toBe(true);
  expect(nft.tokenId).toBe("0");
  expect(nft.tokenUrl).toBe(`https://basescan.org/nft/${contract}/0`);
});
test("mint transaction alone displays minted and links the transaction", () => {
  const nft = liabilityNft({ nft_mint_tx_hash: hash, nft_minted: false }, contract);
  expect(nft.minted).toBe(true);
  expect(nft.transactionUrl).toBe(`https://basescan.org/tx/${hash}`);
  expect(nft.tokenId).toBeNull();
});
test("minted flag alone has no fabricated token or transaction", () => {
  const nft = liabilityNft({ nft_minted: true }, contract);
  expect(nft.minted).toBe(true);
  expect(nft.tokenId).toBeNull();
  expect(nft.transactionUrl).toBeNull();
  expect(nft.url).toBe(`https://basescan.org/token/${contract}`);
});
test("empty fields do not claim a mint", () => {
  expect(liabilityNft({ nft_token_id: "", nft_mint_tx_hash: " ", nft_minted: false }, contract).minted).toBe(false);
});
test("both token and mint transaction remain available, transaction is preferred", () => {
  const nft = liabilityNft({ nft_token_id: "42", nft_mint_tx_hash: hash }, contract);
  expect(nft.tokenUrl).toBe(`https://basescan.org/nft/${contract}/42`);
  expect(nft.url).toBe(`https://basescan.org/tx/${hash}`);
});
test("malformed transaction cannot generate an explorer transaction link", () => {
  expect(liabilityNft({ nft_mint_tx_hash: "javascript:alert(1)" }, contract).transactionUrl).toBeNull();
});