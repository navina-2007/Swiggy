import { Router } from 'express';
import { getDb, mapNotification } from '../db';
import { AuthedRequest, requireAuth } from '../middleware/auth';
import { subscribeNotificationStream } from '../simulation/engine';

const router = Router();

router.get('/', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  const rows = db
    .prepare(`SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 40`)
    .all(req.userId) as any[];
  const unreadCount = rows.filter((r) => !r.read).length;
  res.json({
    notifications: rows.map(mapNotification),
    unreadCount,
  });
});

router.post('/read', requireAuth, (req: AuthedRequest, res) => {
  const db = getDb();
  if (req.body?.id) {
    db.prepare(`UPDATE notifications SET read = 1 WHERE id = ? AND user_id = ?`).run(req.body.id, req.userId);
  } else {
    db.prepare(`UPDATE notifications SET read = 1 WHERE user_id = ?`).run(req.userId);
  }
  res.json({ ok: true });
});

router.get('/stream', requireAuth, (req: AuthedRequest, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(': connected\n\n');

  const unsubscribe = subscribeNotificationStream(req.userId!, res);
  req.on('close', () => {
    unsubscribe();
  });
});

export default router;
