// swCh is a private ancillary PNG chunk. Standard image readers skip it.
const tag = 0x73774368;
export const limit = 64 * 1024 * 1024;
const table = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let j = 0; j < 8; j++) i = (i >>> 1) ^ (i & 1 ? 0xedb88320 : 0);
  return i;
});
function crc(bytes) {
  let c = -1;
  for (const byte of bytes) c = table[(c ^ byte) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}

export function embed(png, file) {
  const data = new TextEncoder().encode(JSON.stringify(file));
  if (data.length > limit/2 || png.length + data.length + 12 > limit) throw Error("File too large.");
  const bytes = new Uint8Array(png.length + data.length + 12);
  const view = new DataView(bytes.buffer);
  const at = png.length - 12;
  bytes.set(png.subarray(0,at));
  view.setUint32(at,data.length);
  view.setUint32(at+4,tag);
  bytes.set(data,at+8);
  view.setUint32(at+8+data.length,crc(bytes.subarray(at+4,at+8+data.length)));
  bytes.set(png.subarray(at),bytes.length-12);
  return bytes;
}

export function decode(bytes, kind) {
  const read = new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const word = i => read.getUint32(i);
  const invalid = "Invalid or incomplete Chartroom PNG.";
  if (bytes.length < 45 || bytes.length > limit || word(0)!==0x89504e47 || word(4)!==0x0d0a1a0a ||
      word(8)!==13 || word(12)!==0x49484452 || !word(16) || !word(20) || word(16)>4096 || word(20)>4096) throw Error(invalid);
  let file, pixels = false;
  for (let i=8; i<=bytes.length-12;) {
    const n = word(i), type = word(i+4);
    if (n>bytes.length-i-12 || crc(bytes.subarray(i+4,i+n+8))!==word(i+n+8)) throw Error(invalid);
    if (type===0x49444154) pixels = true;
    if (type===tag) {
      if (file || n>limit/2) throw Error(invalid);
      file = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes.subarray(i+8,i+n+8)));
    }
    i += n+12;
    if (type===0x49454e44 && i===bytes.length && pixels && !n) {
      if (!file) throw Error("This image has no editable Chartroom data.");
      if (file.version!==1 || file.kind!==kind || !Array.isArray(file.data?.strokes) ||
          (kind==="drawing" ? Object.keys(file.data).length!==1 || !file.data.strokes.length : !Array.isArray(file.data.features))) throw Error(invalid);
      return file;
    }
  }
  throw Error(invalid);
}
