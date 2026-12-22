import { Router } from 'express';
import { demoClockSchema, demoRiderToggleSchema } from '../../../shared/schemas';
import { getDb, getDemoNow, getSimulateRiderEnabled, seedDatabaseIfEmpty } from '../db';
import { validateBody } from '../middleware/validate';
import { getTimeFactor, setTimeFactor } from '../simulation/engine';

const router = Router();

function buildControlsPayload() {
  const db = getDb();
  const overrideRow = db
    .prepare(`SELECT value FROM sim_state WHERE key = 'demo_clock_iso'`)
    .get() as { value: string } | undefined;
  return {
    demoNowIso: getDemoNow(db).toISOString(),
    clockOverrideIso: overrideRow?.value ?? null,
    simulateRider: getSimulateRiderEnabled(db),
    timeFactor: getTimeFactor(db),
  };
}

router.get('/demo/controls', (_req, res) => {
  res.json(buildControlsPayload());
});

router.post('/demo/clock', validateBody(demoClockSchema), (req, res) => {
  const db = getDb();
  const { clockOverrideIso, timeOfDay } = req.body;

  if (clockOverrideIso === null) {
    db.prepare(`DELETE FROM sim_state WHERE key = 'demo_clock_iso'`).run();
  } else if (timeOfDay) {
    const [hh, mm] = timeOfDay.split(':').map(Number);
    const dt = new Date();
    dt.setHours(hh, mm, 0, 0);
    db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES ('demo_clock_iso', ?)`).run(
      dt.toISOString(),
    );
  } else if (clockOverrideIso) {
    const parsed = new Date(clockOverrideIso);
    if (!Number.isNaN(parsed.getTime())) {
      db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES ('demo_clock_iso', ?)`).run(
        parsed.toISOString(),
      );
    }
  }

  res.json(buildControlsPayload());
});

router.post('/demo/simulate-rider', validateBody(demoRiderToggleSchema), (req, res) => {
  const db = getDb();
  if (typeof req.body.enabled === 'boolean') {
    db.prepare(`INSERT OR REPLACE INTO sim_state (key, value) VALUES ('simulate_rider', ?)`).run(
      req.body.enabled ? '1' : '0',
    );
  }
  if (req.body.factor) {
    setTimeFactor(req.body.factor, db);
  }
  res.json(buildControlsPayload());
});

router.post('/demo/reset', (_req, res) => {
  const db = getDb();
  seedDatabaseIfEmpty(db, true);
  res.json({ reset: true, ...buildControlsPayload() });
});

export default router;
