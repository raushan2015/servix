// Author: RAUSHAN KUMAR CHAUDHARY
export interface Pixels {
  width: number;
  height: number;
  rgb: Buffer;
}
export function grid(width: number, height: number): Pixels {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height > 64 * 1024 ** 2
  )
    throw new Error('Invalid pixel dimensions');
  return { width, height, rgb: Buffer.alloc(width * height * 3) };
}

export function decodePixels(bytes: Buffer, format: string, width?: number, height?: number) {
  if (format === 'raw') {
    const image = grid(width!, height!);
    if (image.rgb.length !== bytes.length) throw new Error('Invalid raw RGB length');
    bytes.copy(image.rgb);
    return image;
  }
  if (bytes.toString('ascii', 0, 2) === 'BM') {
    const offset = bytes.readUInt32LE(10),
      w = bytes.readInt32LE(18),
      h = bytes.readInt32LE(22);
    const channels = bytes.readUInt16LE(28) / 8,
      stride = Math.ceil((w * channels) / 4) * 4;
    if (
      offset < 54 ||
      ![3, 4].includes(channels) ||
      bytes.readUInt32LE(30) !== 0 ||
      offset + stride * Math.abs(h) > bytes.length
    )
      throw new Error('Invalid or compressed BMP');
    const image = grid(w, Math.abs(h));
    for (let y = 0; y < image.height; y++)
      for (let x = 0; x < w; x++) {
        const i = offset + (h < 0 ? y : h - 1 - y) * stride + x * channels;
        image.rgb.writeUIntBE(bytes.readUIntLE(i, 3), (y * w + x) * 3, 3);
      }
    return image;
  }
  let pos = 0;
  const whitespace = () => [9, 10, 13, 32].includes(bytes[pos]);
  function token() {
    while (whitespace() || bytes[pos] === 35) {
      if (bytes[pos] === 35) while (pos < bytes.length && bytes[pos] !== 10) pos++;
      else pos++;
    }
    const start = pos;
    while (pos < bytes.length && !whitespace() && bytes[pos] !== 35) pos++;
    if (start === pos) throw new Error('Truncated Netpbm');
    return bytes.toString('ascii', start, pos);
  }
  const magic = token();
  if (!['P3', 'P5', 'P6'].includes(magic)) throw new Error('Unsupported image encoding');
  const image = grid(Number(token()), Number(token()));
  if (token() !== '255') throw new Error('Expected 8-bit channels');
  if (magic === 'P3') {
    for (let i = 0; i < image.rgb.length; i++) {
      const n = Number(token());
      if (!Number.isInteger(n) || n < 0 || n > 255) throw new Error('Invalid P3 channel');
      image.rgb[i] = n;
    }
  } else {
    // Consume exactly the header delimiter. Pixel values can themselves be whitespace.
    pos += bytes[pos] === 13 && bytes[pos + 1] === 10 ? 2 : 1;
    const data = bytes.subarray(pos);
    if (data.length !== (magic === 'P6' ? image.rgb.length : image.rgb.length / 3))
      throw new Error('Invalid raster length');
    if (magic === 'P6') data.copy(image.rgb);
    else for (let i = 0; i < data.length; i++) image.rgb.fill(data[i], i * 3, i * 3 + 3);
  }
  return image;
}

export function encodePixels({ rgb, width, height }: Pixels, format: string) {
  if (format === 'raw') return rgb;
  if (format === 'bmp') {
    const stride = Math.ceil((width * 3) / 4) * 4;
    const file = Buffer.alloc(54 + stride * height);
    file.write('BM');
    file.writeUInt32LE(file.length, 2);
    file.writeUInt32LE(54, 10);
    file.writeUInt32LE(40, 14);
    file.writeInt32LE(width, 18);
    file.writeInt32LE(height, 22);
    file.writeUInt16LE(1, 26);
    file.writeUInt16LE(24, 28);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        file.writeUIntLE(
          rgb.readUIntBE((y * width + x) * 3, 3),
          54 + (height - y - 1) * stride + x * 3,
          3,
        );
    return file;
  }
  const gray = format === 'pgm';
  const header = Buffer.from((gray ? 'P5' : 'P6') + '\n' + width + ' ' + height + '\n255\n');
  if (!gray) return Buffer.concat([header, rgb]);
  const data = Buffer.alloc(width * height);
  for (let i = 0; i < data.length; i++)
    data[i] = Math.round((299 * rgb[i * 3] + 587 * rgb[i * 3 + 1] + 114 * rgb[i * 3 + 2]) / 1000);
  return Buffer.concat([header, data]);
}

export function resize(source: Pixels, width: number, height: number) {
  const out = grid(width, height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i =
        Math.floor((y * source.height) / height) * source.width +
        Math.floor((x * source.width) / width);
      source.rgb.copy(out.rgb, (y * width + x) * 3, i * 3, i * 3 + 3);
    }
  return out;
}
