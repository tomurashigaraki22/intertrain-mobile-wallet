// bech32m, the encoding an Intertrain address uses.
//
// Hand-written rather than pulled in: it is forty lines, it is the one thing
// that decides where money goes, and a dependency that silently changes its
// checksum constant would be indistinguishable from a typo until funds landed
// somewhere unrecoverable.

const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const M = 0x2bc830a3; // bech32m, not bech32's 1

function polymod(values) {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const b = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((b >> i) & 1) chk ^= GEN[i];
  }
  return chk;
}

const expand = (hrp) => [
  ...[...hrp].map((c) => c.charCodeAt(0) >> 5),
  0,
  ...[...hrp].map((c) => c.charCodeAt(0) & 31),
];

function convert(data, from, to, pad) {
  let acc = 0;
  let bits = 0;
  const out = [];
  const max = (1 << to) - 1;
  for (const value of data) {
    acc = (acc << from) | value;
    bits += from;
    while (bits >= to) {
      bits -= to;
      out.push((acc >> bits) & max);
    }
  }
  if (pad && bits) out.push((acc << (to - bits)) & max);
  else if (!pad && (bits >= from || ((acc << (to - bits)) & max))) return null;
  return out;
}

export function encode(hrp, bytes) {
  const data = convert([...bytes], 8, 5, true);
  const chk = polymod([...expand(hrp), ...data, 0, 0, 0, 0, 0, 0]) ^ M;
  const sum = [0, 1, 2, 3, 4, 5].map((i) => (chk >> (5 * (5 - i))) & 31);
  return `${hrp}1${[...data, ...sum].map((i) => CHARSET[i]).join('')}`;
}

export function decode(address) {
  const pos = address.lastIndexOf('1');
  if (pos < 1 || pos + 7 > address.length) throw new Error(`not an address: ${address}`);
  const hrp = address.slice(0, pos);
  const data = [...address.slice(pos + 1)].map((c) => {
    const i = CHARSET.indexOf(c);
    if (i < 0) throw new Error(`not an address: ${address}`);
    return i;
  });
  if (polymod([...expand(hrp), ...data]) !== M) throw new Error(`bad address checksum: ${address}`);
  const bytes = convert(data.slice(0, -6), 5, 8, false);
  if (!bytes) throw new Error(`bad address padding: ${address}`);
  return { hrp, bytes: Uint8Array.from(bytes) };
}
