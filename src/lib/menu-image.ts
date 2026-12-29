const MAX_IMAGE_FILE_SIZE = 8 * 1024 * 1024;
const MAX_STORED_IMAGE_SIZE = 600 * 1024;

export function validateMenuImageFile(file: Pick<File, 'type' | 'size'>): void {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPG, PNG, or WebP image.');
  }
  if (file.size > MAX_IMAGE_FILE_SIZE) {
    throw new Error('Choose an image smaller than 8 MB.');
  }
}

export async function prepareMenuImage(file: File): Promise<string> {
  validateMenuImageFile(file);

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('This image could not be opened. Choose another file.');
  }

  try {
    const canvas = document.createElement('canvas');
    const maxDimension = 1200;
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image editing is unavailable in this browser.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    for (const quality of [0.82, 0.68, 0.54]) {
      const imageUrl = canvas.toDataURL('image/jpeg', quality);
      if (imageUrl.length <= MAX_STORED_IMAGE_SIZE) return imageUrl;
      canvas.width = Math.max(1, Math.round(canvas.width * 0.75));
      canvas.height = Math.max(1, Math.round(canvas.height * 0.75));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    }

    throw new Error('This image is too large after compression. Choose a smaller image.');
  } finally {
    bitmap.close();
  }
}
