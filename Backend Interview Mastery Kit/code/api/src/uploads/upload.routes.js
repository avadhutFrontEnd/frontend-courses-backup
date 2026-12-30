// #region upload
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { BadRequestError } from '../errors/AppError.js';
import { sendSuccess } from '../utils/response.js';

const upload = multer({
  storage: multer.memoryStorage(),                 // fine for small images only
  limits: { fileSize: 2 * 1024 * 1024, files: 1 }, // 2 MB. Multer stops reading when it is passed.
  fileFilter: (req, file, callback) => {           // first, cheap check: the client controls this value
    const ok = ['image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype);
    callback(ok ? null : new BadRequestError('Only PNG, JPEG or WebP images are allowed'), ok);
  },
});

// Second, real check: look at the first bytes of the content
function detectImage(buffer) {
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buffer.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export function createUploadRouter({ directory, publicUrl, authenticate }) {
  const router = Router();
  router.post('/images', authenticate, upload.single('image'), async (req, res) => {
    if (!req.file) throw new BadRequestError('Field "image" is required');
    const extension = detectImage(req.file.buffer);
    if (!extension) throw new BadRequestError('File content is not a supported image');

    // Our own name: the user's file name could be "../../app.js" or overwrite another file
    const name = `${randomUUID()}.${extension}`;
    await mkdir(directory, { recursive: true });
    await writeFile(path.join(directory, name), req.file.buffer, { flag: 'wx' });
    sendSuccess(res, { url: `${publicUrl}/uploads/${name}`, size: req.file.size }, { status: 201 });
  });
  return router;
}
// #endregion
