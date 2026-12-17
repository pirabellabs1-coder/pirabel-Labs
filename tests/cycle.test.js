// Séquence d'e-mails : une entreprise qui a refusé ne reçoit plus rien (base et envoi en mémoire).
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
Object.assign(process.env, { JWT_SECRET: 'x', UNSUB_SECRET: 'x', PROSPECT_FROM: 'contact@go.pirabellabs.com' });
const root = path.join(__dirname, '..', 'app');
const stub = (file, exports) => { const id = require.resolve(path.join(root, file)); require.cache[id] = { id, filename: id, loaded: true, exports }; };
const sent = []; let exists = () => false;
const q = (v) => ({ select: () => q(v), sort: () => q(v), limit: () => q(v), lean: async () => v, then: (f, r) => Promise.resolve(v).then(f, r) });
const none = { findOne: () => q(null), find: () => q([]), exists: async () => null, countDocuments: async () => 0, findById: () => q(null) };
stub('models/Prospect', { ...none, exists: async (f) => exists(f) });
stub('models/Suppression', none); stub('models/Lead', none); stub('models/Setting', none);
stub('config/email', { sendEmail: async (to) => { sent.push(to); return { ok: true }; } });
const { sendStep } = require(path.join(root, 'prospection/engine'));
const fiche = () => ({ _id: 'b'.repeat(24), name: 'Salon Léa', city: 'Lyon', placeId: 'osm:1', email: 'contact@salon-lea.fr', tel: '+33612345678', status: 'qualifie', emails: [], audit: { done: true, issues: [] }, draft: {}, save: async () => {} });

test('envoi : part si la fiche est intacte, jamais après un refus', async () => {
  const fresh = (f) => f.status === 'qualifie';                                   // la fiche relue est inchangée
  exists = (f) => fresh(f); assert.strictEqual((await sendStep(fiche(), { followUps: [4, 9] }, {})).ok, true); assert.strictEqual(sent.length, 1);
  exists = (f) => fresh(f) || !!(f.tel && f.$or); const same = await sendStep(fiche(), {}, {});
  assert.ok(same.blocked, 'refus au même numéro'); assert.strictEqual(sent.length, 1);
  exists = () => false; const changed = await sendStep(fiche(), {}, {});
  assert.ok(changed.stale, 'fiche modifiée entre-temps'); assert.strictEqual(sent.length, 1);
});
