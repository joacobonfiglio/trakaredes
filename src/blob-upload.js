import { upload } from '@vercel/blob/client';
export async function uploadMedia(pathname, blob) {
  await upload(pathname, blob, { access: 'private', handleUploadUrl: '/api/upload', contentType: blob.type || 'application/octet-stream', multipart: blob.size > 8 * 1024 * 1024 });
}
