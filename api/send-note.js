import { randomBytes } from 'node:crypto';
import { redis, getBox, limited, handler } from './_lib.js';

const GIFTS = ['2027 Bailout', 'Honest Confession', 'Jollof Pass', 'Late-Night Call', 'Good Vibes', 'Unfiltered Roast'];

// GET ?slug= returns the public box name; POST stores a note.
export default handler(['GET', 'POST'], async (req, res) => {
  const slug = req.method === 'GET' ? req.query.slug : req.body?.slug;
  const box = await getBox(slug);
  if (!box) return res.status(404).json({ error: 'This box does not exist.' });
  if (req.method === 'GET') return res.status(200).json({ name: box.name });

  const message = typeof req.body.message === 'string' ? req.body.message.replace(/\r\n/g, '\n').trim() : '';
  const gift = GIFTS.includes(req.body.gift) ? req.body.gift : '';
  if (!message) return res.status(400).json({ error: 'Write a message first.' });
  if (message.length > 280) return res.status(400).json({ error: 'Keep it to 280 characters.' });
  if (await limited(req, `send:${slug}`, 5, 60)) return res.status(429).json({ error: 'Slow down. Try again in a minute.' });
  if ((await redis.hlen(`notes:${slug}`)) >= 500) return res.status(409).json({ error: 'This box is full.' });

  const id = `n_${randomBytes(9).toString('hex')}`;
  await redis.hset(`notes:${slug}`, { [id]: { id, message, gift, createdAt: Date.now() } });
  res.status(201).json({ ok: true });
});
