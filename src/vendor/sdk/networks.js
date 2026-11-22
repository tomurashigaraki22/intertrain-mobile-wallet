export const NETWORKS = {
  mainnet: {
    name: 'mainnet',
    chainId: 'intertrain-1',
    evmChainId: 4683,
    rpc: 'https://rpc.intertrain.online/rpc',
    explorer: 'https://explorer.intertrain.online',
  },
  devnet: {
    name: 'devnet',
    chainId: 'worldstreet-devnet-1',
    evmChainId: 4685,
    // Still on the original host; there is no devnet-* name under
    // intertrain.online, and pointing at one that does not resolve makes
    // Client('devnet') fail with a connection error that looks like the user's
    // network rather than a wrong constant.
    rpc: 'https://rpc-worldstreet.intertrain.online/rpc',
    explorer: null,
  },
  localhost: {
    name: 'localhost',
    chainId: null,
    evmChainId: null,
    rpc: 'http://127.0.0.1:26657/rpc',
    explorer: null,
  },
};

/// A network name, a bare URL, or a full descriptor -- all three are things a
/// caller reasonably has on hand, and none of them should need converting.
export function resolveNetwork(input) {
  if (!input) return NETWORKS.mainnet;
  if (typeof input === 'object') return input;
  if (NETWORKS[input]) return NETWORKS[input];
  if (/^https?:\/\//.test(input)) return { name: 'custom', rpc: input, chainId: null };
  throw new Error(`unknown network: ${input}. Use a URL or one of: ${Object.keys(NETWORKS).join(', ')}`);
}
