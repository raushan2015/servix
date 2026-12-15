// Author: RAUSHAN KUMAR CHAUDHARY
/** Center-crops an image file to a square and scales it to `size` px; returns a JPEG data URL. */
export async function resizeImage(file: File, size: number): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP image');
  if (file.size > 5 * 1024 * 1024) throw new Error('Max file size is 5 MB');
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
  canvas.getContext('2d')!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, size, size);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.88);
}
