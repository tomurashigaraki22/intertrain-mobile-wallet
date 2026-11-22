// @intertrain-network/sdk
//
// Talk to Intertrain from Node, a browser, or React Native.
//
//   import { Client, Wallet } from '@intertrain-network/sdk';
//
//   const client = new Client('mainnet');
//   const wallet = Wallet.fromMnemonic(process.env.PHRASE, client);
//   await wallet.transfer('wsk1...', '1.5');

export { Client, RpcError } from './client.js';
export { Wallet } from './wallet.js';
export { NETWORKS, resolveNetwork } from './networks.js';

// Re-exported so a caller needs one dependency, not two, for the common case.
export {
  setRandomSource, generate, fromMnemonic, fromSecret, fromBytes, toBytes,
  newMnemonic, isValidMnemonic, normalize, tryNormalize, isNative, isEvm,
  addressBytes, canonicalizeNative, canonicalAddressKey, sameAddress,
  toEvm, fromEvm, toBase, fromBase, seal, unseal, MNA_DECIMALS, WSK_DECIMALS,
} from '../wallet-core/index.js';
