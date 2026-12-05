import { verifyMessage } from "ethers";

export function recoverSigner(message: string, signature: string): string {
  return verifyMessage(message, signature);
}

export function signatureControlsAddress(message: string, signature: string, expectedAddress: string): boolean {
  try {
    return recoverSigner(message, signature).toLowerCase() === expectedAddress.toLowerCase();
  } catch {
    return false;
  }
}
