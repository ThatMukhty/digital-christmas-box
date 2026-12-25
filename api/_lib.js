import { Redis } from '@upstash/redis';
import { createHash, timingSafeEqual } from 'node:crypto';

export const redis = Redis.fromEnv();
export const hash = (s) => createHash('sha256').update(String(s)).digest('hex');
export const validSlug = (s) => typeof s === 'string' && /^[a-z0-9-]{3,40}$/.test(s);
export const getBox = (slug) => (validSlug(slug) ? redis.get(`box:${slug}`) : null);

export function ownsBox(box, key) {
  if (!box || typeof key !== 'string' || !key) return false;
  return timingSafeEqual(Buffer.from(hash(key)), Buffer.from(box.keyHash));
}

export async function limited(req, bucket, max, seconds) {
  const ip = String(req.headers['x-forwarded-for'] || 'unknown').split(',')[0].trim();
  const k = `rl:${bucket}:${hash(ip).slice(0, 16)}`;
  const [, count] = await redis.multi().set(k, 0, { ex: seconds, nx: true }).incr(k).exec();
  return count > max;
}

export function handler(methods, fn) {
  return async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!methods.includes(req.method)) {
      res.setHeader('Allow', methods.join(', '));
      return res.status(405).json({ error: 'Method not allowed' });
    }
    try {
      await fn(req, res);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: 'Something went wrong. Please try again.' });
    }
  };
}
