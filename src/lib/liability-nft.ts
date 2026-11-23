export interface LiabilityNftRecord {
  nft_token_id?: string | number | null;
  nft_mint_tx_hash?: string | null;
  nft_minted?: boolean | null;
}

export function liabilityNft(record: LiabilityNftRecord, contract: string, wallet?: string | null) {
  const tokenId = record.nft_token_id == null ? null : String(record.nft_token_id).trim() || null;
  const txHash = record.nft_mint_tx_hash?.trim() || null;
  const minted = tokenId !== null || txHash !== null || record.nft_minted === true;
  const transactionUrl = txHash && /^0x[0-9a-f]{64}$/i.test(txHash) ? `https://basescan.org/tx/${txHash}` : null;
  const tokenUrl = tokenId && /^\d+$/.test(tokenId) ? `https://basescan.org/nft/${contract}/${tokenId}` : null;
  const collectionUrl = `https://basescan.org/token/${contract}${wallet ? `?a=${wallet}` : ""}`;
  return { minted, tokenId, txHash, transactionUrl, tokenUrl, collectionUrl,
    url: transactionUrl ?? tokenUrl ?? collectionUrl,
    label: tokenId !== null ? `#${tokenId}` : minted ? "Minted" : "Not minted" };
}