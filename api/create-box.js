import { randomBytes } from 'node:crypto';
import { redis, hash, limited, handler } from './_lib.js';

export default handler(['POST'], async (req, res) => {
  const name = String(req.body?.name ?? '').trim().replace(/^@+/, '').replace(/\s+/g, ' ');
  if (!name || name.length > 30) return res.status(400).json({ error: 'Enter a name of 1 to 30 characters.' });
  if (await limited(req, 'create', 10, 3600)) return res.status(429).json({ error: 'Too many boxes. Try again later.' });

  const base = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'box';
  const secretKey = randomBytes(24).toString('base64url');

  for (let i = 0; i < 5; i++) {
    const slug = `${base}-${randomBytes(3).toString('hex')}`;
    const saved = await redis.set(`box:${slug}`, { name, keyHash: hash(secretKey), createdAt: Date.now() }, { nx: true });
    if (saved) return res.status(201).json({ slug, secretKey, name });
  }
  res.status(503).json({ error: 'Could not create your box. Try again.' });
});
