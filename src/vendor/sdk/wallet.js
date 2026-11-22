// A keypair bound to a client: the object that actually does things.

import {
  fromMnemonic, fromSecret, fromBytes, generate,
  transferBytes, normalize, toBase, fromBase, WSK_DECIMALS,
} from '../wallet-core/index.js';
import { Client } from './client.js';

const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s) => Uint8Array.from(s.replace(/^0x/, '').match(/../g).map((x) => parseInt(x, 16)));

export class Wallet {
  constructor(keypair, client = new Client()) {
    this.keypair = keypair;
    this.client = client instanceof Client ? client : new Client(client);
  }

  static fromMnemonic(phrase, client) { return new Wallet(fromMnemonic(phrase), client); }
  static fromSecret(secret, client)   { return new Wallet(fromSecret(secret), client); }
  static fromBytes(bytes, client)     { return new Wallet(fromBytes(bytes), client); }

  /// A new account. Returns the wallet and the phrase that restores it -- the
  /// phrase is handed over once and stored nowhere.
  static create(client) {
    const { mnemonic, keypair } = generate();
    return { mnemonic, wallet: new Wallet(keypair, client) };
  }

  get address()    { return this.keypair.address; }
  get evmAddress() { return this.keypair.evmAddress; }
  get publicKey()  { return this.keypair.publicKey; }

  balance()  { return this.client.balance(this.address); }
  holdings() { return this.client.holdings(this.address); }

  /// Send WSK. `amount` is whole units: transfer(to, '1.5') sends one and a
  /// half WSK, not one and a half millionths.
  async transfer(to, amount, { memo = '', fee, wait = true } = {}) {
    const recipient = normalize(to);
    const [chain, account] = await Promise.all([
      this.client.chainInfo(),
      this.client.account(this.address),
    ]);

    const value = toBase(amount, WSK_DECIMALS);
    const feeValue = BigInt(fee ?? chain.fee_minimum ?? 1);
    const have = BigInt(account.balance);
    if (have < value + feeValue) {
      throw new Error(
        `insufficient WSK: sending ${amount} plus ${fromBase(feeValue, WSK_DECIMALS)} fee ` +
          `needs ${fromBase(value + feeValue, WSK_DECIMALS)}, but the account holds ${fromBase(have, WSK_DECIMALS)}`
      );
    }

    const unsigned = {
      version: 1,
      chain_id: chain.chain_id,
      nonce: account.nonce,
      from: this.address,
      to: recipient,
      amount: value.toString(),
      fee: feeValue.toString(),
      public_key: hex(this.publicKey),
      memo,
    };
    const signature = hex(this.keypair.sign(transferBytes({
      chainId: chain.chain_id,
      from: this.address,
      to: recipient,
      nonce: account.nonce,
      amount: value,
      fee: feeValue,
      publicKey: this.publicKey,
      memo,
    })));

    const { hash } = await this.client.rpc('transaction_broadcast', {
      transaction: { unsigned, signature },
    });
    if (!wait) return { hash, confirmed: false };

    await this.client.waitFor(() => this.client.transaction(hash), { label: 'the transfer' });
    return { hash, confirmed: true, explorer: this.client.explorerUrl(hash) };
  }

  /// Create a token. Supply and maxSupply are whole units.
  async createToken({ name, symbol, supply, decimals = 6, maxSupply, image, fee = 1, wait = true }) {
    for (const [key, value] of Object.entries({ name, symbol, supply })) {
      if (value === undefined || value === '') throw new Error(`createToken needs a ${key}`);
    }
    const [chain, account] = await Promise.all([
      this.client.chainInfo(),
      this.client.account(this.address),
    ]);

    const unsigned = {
      version: 1,
      chain_id: chain.chain_id,
      nonce: account.nonce,
      from: this.address,
      kind: 'Create',
      token_id: '00'.repeat(32),
      to: null,
      amount: toBase(supply, decimals).toString(),
      fee: String(fee),
      public_key: hex(this.publicKey),
      name,
      symbol: String(symbol).toUpperCase(),
      decimals,
      max_supply: maxSupply ? toBase(maxSupply, decimals).toString() : '',
      mint_authority: this.address,
      burn_authority: null,
      freeze_authority: this.address,
      metadata_uri: image ?? '',
      metadata_hash: '00'.repeat(32),
      memo: '',
    };

    // The node returns the canonical bytes to sign, so that encoding has one
    // implementation rather than a copy here that can silently drift from it.
    const prepared = await this.client.rpc('token_operation_prepare', { unsigned });
    const signature = hex(this.keypair.sign(unhex(prepared.signing_bytes)));
    const queued = await this.client.rpc('token_operation_broadcast', {
      operation: { unsigned, signature },
    });

    if (!wait) return { tokenId: queued.token_id, confirmed: false };
    const view = await this.client.waitFor(
      () => this.client.tokenAddress(queued.token_id),
      { label: 'the token' }
    );
    return {
      tokenId: queued.token_id,
      symbol: view.symbol,
      decimals: view.decimals,
      evmAddress: view.evm_address,
      confirmed: true,
    };
  }

  /// Send a token you hold. `token` is a symbol or a token id.
  async transferToken(token, to, amount, { fee = 1, wait = true } = {}) {
    const meta = await this.client.token(token);
    const recipient = normalize(to);
    const [chain, account] = await Promise.all([
      this.client.chainInfo(),
      this.client.account(this.address),
    ]);

    const unsigned = {
      version: 1,
      chain_id: chain.chain_id,
      nonce: account.nonce,
      from: this.address,
      kind: 'Transfer',
      token_id: meta.token_id,
      to: recipient,
      amount: toBase(amount, meta.decimals).toString(),
      fee: String(fee),
      public_key: hex(this.publicKey),
      name: '', symbol: '', decimals: meta.decimals, max_supply: '',
      mint_authority: null, burn_authority: null, freeze_authority: null,
      metadata_uri: '', metadata_hash: '00'.repeat(32), memo: '',
    };
    const prepared = await this.client.rpc('token_operation_prepare', { unsigned });
    const signature = hex(this.keypair.sign(unhex(prepared.signing_bytes)));
    const queued = await this.client.rpc('token_operation_broadcast', {
      operation: { unsigned, signature },
    });
    if (!wait) return { ...queued, confirmed: false };

    const target = BigInt(unsigned.amount);
    await this.client.waitFor(async () => {
      const held = await this.client.holdings(recipient);
      return held.some((h) => h.tokenId === meta.token_id && BigInt(h.raw) >= target) || null;
    }, { label: 'the token transfer' });
    return { ...queued, confirmed: true };
  }
}
