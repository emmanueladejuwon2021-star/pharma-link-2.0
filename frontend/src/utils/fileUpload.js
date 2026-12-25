const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_DOC_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'application/pdf'];

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_DOC_BYTES = 3 * 1024 * 1024; // 3 MB

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file. Please try another file.'));
      }
    };
    reader.onerror = () => {
      reject(new Error('Failed to read the selected file. It may be corrupted or inaccessible.'));
    };
    reader.readAsDataURL(file);
  });
}

function compressImageDataUrl(dataUrl, maxDimension = 1280, quality = 0.8) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        const scale = Math.min(maxDimension / width, maxDimension / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      try {
        resolve(canvas.toDataURL('image/jpeg', quality));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => reject(new Error('The selected image appears corrupted. Please choose a different photo.'));
    img.src = dataUrl;
  });
}

function estimateBase64Bytes(dataUrl) {
  const base64 = dataUrl.split(',')[1] || '';
  return Math.ceil((base64.length * 3) / 4);
}

export async function processStudentPhotoFile(file) {
  if (!file) throw new Error('Please choose a photo of yourself.');
  if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
    throw new Error('Student photo must be a JPG, PNG, or WebP image (no PDFs or GIFs).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Photo file is too large (max 12 MB raw). Please choose a smaller photo.');
  }

  let dataUrl = await readFileAsDataUrl(file);
  // Automatically compress large phone photos so uploads never fail on mobile
  if (file.size > 350 * 1024 && typeof document !== 'undefined') {
    try {
      dataUrl = await compressImageDataUrl(dataUrl, 960, 0.78);
    } catch (err) {
      throw err;
    }
  }

  const finalBytes = estimateBase64Bytes(dataUrl);
  if (finalBytes > MAX_PHOTO_BYTES) {
    throw new Error('Student photo is still over 2 MB after compression. Please choose a smaller photo.');
  }

  return {
    dataUrl,
    fileName: file.name || 'student_photo.jpg',
    fileSize: finalBytes
  };
}

export async function processProofDocumentFile(file) {
  if (!file) throw new Error('Please upload your UNILAG Pharmacy proof document.');
  if (!ALLOWED_DOC_TYPES.includes(file.type)) {
    throw new Error('Proof document must be a JPG, PNG, WebP image or a PDF file.');
  }
  if (file.type === 'application/pdf') {
    if (file.size > MAX_DOC_BYTES) {
      throw new Error('PDF document must be under 3 MB.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    return {
      dataUrl,
      fileName: file.name || 'proof_document.pdf',
      fileSize: file.size
    };
  }

  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Document image is too large (max 12 MB raw). Please choose a smaller image.');
  }

  let dataUrl = await readFileAsDataUrl(file);
  if (file.size > 500 * 1024 && typeof document !== 'undefined') {
    dataUrl = await compressImageDataUrl(dataUrl, 1400, 0.8);
  }

  const finalBytes = estimateBase64Bytes(dataUrl);
  if (finalBytes > MAX_DOC_BYTES) {
    throw new Error('Proof document is still over 3 MB after compression. Please upload a smaller image or PDF.');
  }

  return {
    dataUrl,
    fileName: file.name || 'proof_document.jpg',
    fileSize: finalBytes
  };
}
