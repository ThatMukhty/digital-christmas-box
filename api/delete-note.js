import { redis, getBox, ownsBox, handler } from './_lib.js';

export default handler(['DELETE'], async (req, res) => {
  const { slug, key, id } = req.body || {};
  const box = await getBox(slug);
  if (!ownsBox(box, key)) return res.status(403).json({ error: 'Not allowed.' });
  if (typeof id !== 'string' || !/^n_[a-f0-9]{18}$/.test(id)) return res.status(400).json({ error: 'Invalid note.' });
  await redis.hdel(`notes:${slug}`, id);
  res.status(200).json({ ok: true });
});