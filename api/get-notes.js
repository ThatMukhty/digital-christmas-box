import { redis, getBox, ownsBox, handler } from './_lib.js';

export default handler(['GET'], async (req, res) => {
  const { slug, key } = req.query;
  const box = await getBox(slug);
  if (!ownsBox(box, key)) return res.status(403).json({ error: 'This inbox link is not valid.' });
  const all = (await redis.hgetall(`notes:${slug}`)) || {};
  const notes = Object.values(all).sort((a, b) => b.createdAt - a.createdAt);
  res.status(200).json({ name: box.name, notes });
});
