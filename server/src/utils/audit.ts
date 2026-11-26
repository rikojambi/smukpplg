import type { Request } from 'express';
import { getDb } from '../db/connection.js';
import { uid } from './id.js';

export function auditLog(params: {
  actorUserId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  req?: Request;
}) {
  const db = getDb();
  db.prepare(
    `INSERT INTO audit_logs (id, actor_user_id, action, entity, entity_id, before_json, after_json, ip)
     VALUES (@id, @actor, @action, @entity, @entityId, @before, @after, @ip)`,
  ).run({
    id: uid('aud'),
    actor: params.actorUserId ?? null,
    action: params.action,
    entity: params.entity,
    entityId: params.entityId ?? null,
    before: params.before == null ? null : JSON.stringify(params.before),
    after: params.after == null ? null : JSON.stringify(params.after),
    ip: params.req?.ip ?? null,
  });
}
