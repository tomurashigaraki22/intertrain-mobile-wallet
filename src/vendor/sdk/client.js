// A read/write client for an Intertrain node.

import { fromBase, normalize, toBase, tryNormalize } from '../wallet-core/index.js';
import { resolveNetwork } from './networks.js';

const WSK_DECIMALS = 6;

export class RpcError extends Error {
  constructor(message, code, method) {
    super(message);
    this.name = 'RpcError';
    this.code = code;
    this.method = method;
  }
}

export class Client {
  constructor(network = 'mainnet', options = {}) {
    this.network = resolveNetwork(network);
    this.url = this.network.rpc;
    this.timeout = options.timeout ?? 20000;
    this.fetch = options.fetch ?? globalThis.fetch;
    if (!this.fetch) throw new Error('no fetch available; pass one as options.fetch');
    this._id = 0;
  }

  async rpc(method, params = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);
    let response;
    try {
      response = await this.fetch(this.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++this._id, method, params }),
        signal: controller.signal,
      });
    } catch (error) {
      // "fetch failed" does not say which host, which is the one thing you
      // want to know when a node is unreachable.
      throw new RpcError(`cannot reach ${this.url}: ${error.message}`, null, method);
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) throw new RpcError(`${this.url} returned HTTP ${response.status}`, null, method);
    const body = await response.json();
    if (body.error) throw new RpcError(body.error.message ?? 'rpc error', body.error.code, method);
    return body.result;
  }

  chainInfo() {
    return this.rpc('chain_info');
  }

  account(address) {
    const canonical = normalize(address);
    return this.rpc('account_get', { address: canonical }).then((result) => {
      if (!result || typeof result !== 'object') return result;
      const returned = tryNormalize(result.address);
      return returned ? { ...result, address: returned } : result;
    });
  }

  /// Convert a legacy, canonical, or EVM spelling to the SDK's WSK output.
  normalizeAddress(address) {
    return normalize(address);
  }

  /// Balance in whole MNA. `accountRaw` is there when base units are wanted.
  async balance(address) {
    const { balance } = await this.account(address);
    return fromBase(balance, WSK_DECIMALS);
  }

  async nonce(address) {
    const { nonce } = await this.account(address);
    return nonce;
  }

  /// Token holdings, with symbols and whole-unit amounts rather than the
  /// internal asset keys and base units the node returns.
  async holdings(address) {
    const [{ assets = {} }, tokens] = await Promise.all([this.account(address), this.tokens()]);
    const bySymbol = new Map(tokens.map((t) => [t.symbol, t]));
    return Object.entries(assets)
      .filter(([, raw]) => BigInt(raw) > 0n)
      .map(([key, raw]) => {
        const symbol = key.split(':')[1] ?? key;
        const token = bySymbol.get(symbol);
        const decimals = token?.decimals ?? WSK_DECIMALS;
        return { symbol, key, tokenId: token?.token_id ?? null, decimals, raw, amount: fromBase(raw, decimals) };
      });
  }

  async tokens() {
    const { tokens } = await this.rpc('token_list', {});
    return tokens ?? [];
  }

  async token(idOrSymbol) {
    const tokens = await this.tokens();
    const upper = String(idOrSymbol).toUpperCase();
    const found = tokens.find((t) => t.token_id === idOrSymbol || t.symbol?.toUpperCase() === upper);
    if (!found) throw new Error(`no token ${idOrSymbol} on ${this.network.name}`);
    return found;
  }

  /// The ERC-20 address a token answers on, for adding it to an EVM wallet.
  tokenAddress(tokenId) {
    return this.rpc('token_evm_address', { hash: tokenId });
  }

  async block(height) {
    if (height === undefined) {
      const info = await this.chainInfo();
      height = info.height ?? info.latest_height;
    }
    return this.rpc('block_get_by_height', { height: Number(height) });
  }

  transaction(hash) {
    return this.rpc('transaction_get', { hash });
  }

  /// Poll until `check` returns something truthy.
  ///
  /// Submitting is not landing. This project has shipped the opposite
  /// assumption three times -- most memorably a swap that appeared to succeed
  /// and then vanished on restart, because it had never entered a block. Any
  /// success reported to a user goes through here first.
  async waitFor(check, { attempts = 24, interval = 1500, label = 'the transaction' } = {}) {
    for (let i = 0; i < attempts; i++) {
      await new Promise((r) => setTimeout(r, interval));
      const result = await check().catch(() => null);
      if (result) return result;
    }
    throw new Error(`${label} did not land within ${Math.round((attempts * interval) / 1000)}s; it may still be pending`);
  }

  explorerUrl(hash) {
    return this.network.explorer ? `${this.network.explorer}/tx/${hash}` : null;
  }
}

export { toBase, fromBase };
