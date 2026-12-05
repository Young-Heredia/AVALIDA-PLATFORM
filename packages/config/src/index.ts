export const SEPOLIA_CHAIN_ID = 11155111;
export const HARDHAT_CHAIN_ID = 31337;
export const SEPOLIA_EXPLORER = "https://sepolia.etherscan.io";
export const SEPOLIA_NETWORK_NAME = "sepolia";

export const SEPOLIA_CHAIN_PARAMS = {
  chainId: `0x${SEPOLIA_CHAIN_ID.toString(16)}`,
  chainName: "Sepolia",
  nativeCurrency: { name: "Sepolia Ether", symbol: "ETH", decimals: 18 },
  rpcUrls: [] as string[],
  blockExplorerUrls: [SEPOLIA_EXPLORER],
} as const;

export const EIP712_DOMAIN_NAME = "ProfessionalCertificationPlatform";
export const EIP712_DOMAIN_VERSION = "1";
