import { processStudentPhotoFile } from './fileUpload';

export const MAX_MEDIA_BYTES = 2.8 * 1024 * 1024; // ~2.8 MB binary safe for Vercel serverless JSON body
export const MAX_TOTAL_MEDIA_BYTES = 3.1 * 1024 * 1024; // Combined cap across all attachments (~4.1 MB base64)

const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_DOC_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain'
];

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

export async function processPostMediaFile(file) {
  if (!file) throw new Error('No file selected.');
  if (ALLOWED_IMAGE_TYPES.includes(file.type)) {
    if (file.type === 'image/gif') {
      if (file.size > MAX_MEDIA_BYTES) throw new Error('GIF must be under 2.8 MB.');
      const url = await readAsDataUrl(file);
      return { type: 'image', url, name: file.name || 'image.gif', mimeType: file.type, size: file.size };
    }
    const processed = await processStudentPhotoFile(file);
    return {
      type: 'image',
      url: processed.dataUrl,
      name: processed.fileName,
      mimeType: 'image/jpeg',
      size: processed.fileSize
    };
  }
  if (ALLOWED_VIDEO_TYPES.includes(file.type)) {
    if (file.size > MAX_MEDIA_BYTES) {
      throw new Error('Video file must be under 2.8 MB (short clip) for direct upload. You can also paste an HTTPS video link.');
    }
    const url = await readAsDataUrl(file);
    return {
      type: 'video',
      url,
      name: file.name || 'video.mp4',
      mimeType: file.type,
      size: file.size
    };
  }
  throw new Error('Unsupported format. Upload JPG, PNG, WebP, GIF, MP4, WebM, or MOV.');
}

export async function processChatAttachmentFile(file) {
  if (!file) throw new Error('No file selected.');
  if (ALLOWED_IMAGE_TYPES.includes(file.type)) {
    const m = await processPostMediaFile(file);
    return { kind: 'image', url: m.url, name: m.name, mimeType: m.mimeType, size: m.size };
  }
  if (ALLOWED_VIDEO_TYPES.includes(file.type)) {
    const m = await processPostMediaFile(file);
    return { kind: 'video', url: m.url, name: m.name, mimeType: m.mimeType, size: m.size };
  }
  if (ALLOWED_DOC_TYPES.includes(file.type)) {
    if (file.size > MAX_MEDIA_BYTES) throw new Error('File must be under 2.8 MB.');
    const url = await readAsDataUrl(file);
    return { kind: 'file', url, name: file.name || 'document', mimeType: file.type, size: file.size };
  }
  throw new Error('Supported chat attachments: photos, short videos (MP4/WebM/MOV), PDF, DOC/DOCX, PPT/PPTX, or TXT.');
}

export function formatFileSize(bytes) {
  if (!bytes || !Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
