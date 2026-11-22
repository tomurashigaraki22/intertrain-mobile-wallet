/* Types for the vendored Intertrain SDK (plain JS, shared with the web wallet). Only what the app uses. */
export type Keypair = { address: string; evmAddress: string; publicKey: Uint8Array; secret: Uint8Array; sign(bytes: Uint8Array): Uint8Array };
export type Holding = { key: string; symbol: string; amount: string; decimals: number; tokenId?: string };
export type ChainInfo = { chain_id: string; latest_height: number; finalized_height: number; fee_minimum?: string | number };
export class Client {
  constructor(network: string, opts?: { timeout?: number; fetch?: (input: any, init?: any) => Promise<Response> });
  rpc<T = any>(method: string, params?: unknown): Promise<T>;
  chainInfo(): Promise<ChainInfo>;
  account(address: string): Promise<{ address: string; balance: string; nonce: number; assets?: Record<string, string> }>;
  balance(address: string): Promise<string>;
  holdings(address: string): Promise<Holding[]>;
  tokens(): Promise<Array<{ token_id: string; symbol: string; metadata_uri?: string }>>;
}
export class Wallet {
  constructor(keypair: Keypair, client: Client);
  readonly keypair: Keypair;
  readonly address: string;
  readonly evmAddress: string;
  readonly publicKey: Uint8Array;
  balance(): Promise<string>;
  holdings(): Promise<Holding[]>;
  transfer(to: string, amount: string, opts?: { memo?: string; fee?: bigint; wait?: boolean }): Promise<{ hash: string }>;
}
export function setRandomSource(fn: (n: number) => Uint8Array): void;
export function fromMnemonic(phrase: string): Keypair;
export function newMnemonic(): string;
export function isValidMnemonic(phrase: string): boolean;
export function tryNormalize(address: string): string | null;
export function fromBase(value: bigint | string | number, decimals: number): string;
export function toBase(value: string, decimals: number): bigint;
