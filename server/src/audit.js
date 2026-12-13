const { query } = require('./db');

/** Record who did what. Never blocks or fails the request it belongs to. */
function audit(req, action, entity, entityId, detail) {
  const u = req.user || {};
  query(`INSERT INTO audit_log (user_id, user_name, action, entity, entity_id, detail) VALUES ($1,$2,$3,$4,$5,$6)`,
    [u.id || null, u.name || null, action, entity || null, entityId || null, detail ? String(detail).slice(0, 500) : null]).catch(() => {});
}
module.exports = { audit };
