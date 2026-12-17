/** Read embedded image metadata, checking the container lengths without decoding pixels. */
export function imageDimensions(bytes: Uint8Array, mime: 'image/png' | 'image/jpeg') {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  if (mime === 'image/png') {
    if (
      bytes.length < 33 ||
      view.getUint32(0) !== 0x89504e47 ||
      view.getUint32(4) !== 0x0d0a1a0a ||
      view.getUint32(8) !== 13 ||
      view.getUint32(12) !== 0x49484452
    )
      throw Error('Invalid PNG header');
    const width = view.getUint32(16),
      height = view.getUint32(20);
    let data = false;
    for (let offset = 33; offset + 12 <= bytes.length; ) {
      const length = view.getUint32(offset);
      const tag = view.getUint32(offset + 4);
      offset += 12 + length;
      if (tag === 0x49444154 && length) data = true;
      if (tag === 0x49454e44) {
        if (data && width && height && !length && offset === bytes.length) return { width, height };
        break;
      }
    }
    throw Error('Invalid PNG dimensions or truncated chunks');
  }
  if (
    bytes.length < 4 ||
    view.getUint16(0) !== 0xffd8 ||
    view.getUint16(bytes.length - 2) !== 0xffd9
  )
    throw Error('Invalid JPEG signature or end marker');
  let width = 0,
    height = 0;
  for (let offset = 2; offset + 4 <= bytes.length; ) {
    if (bytes[offset++] !== 0xff) break;
    while (bytes[offset] === 0xff) offset++;
    if (offset + 3 > bytes.length) break;
    const tag = bytes[offset++]!;
    const length = view.getUint16(offset);
    if (length < 2 || offset + length > bytes.length - 2) break;
    if (tag >= 0xc0 && tag <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(tag) && length >= 8) {
      height = view.getUint16(offset + 3);
      width = view.getUint16(offset + 5);
    }
    if (tag === 0xda && width && height && offset + length < bytes.length - 2)
      return { width, height };
    offset += length;
  }
  throw Error('Invalid or truncated JPEG frame');
}
