import { randomUUID } from "node:crypto";
import type { ConnectDatabase, ConnectTransaction, SqlStatement } from "./contracts";
import { hashAuditEvent, type AuditHashInput } from "../trust-safety/audit-chain";
import type { TrustedActor } from "../social/trust-safety-workflow";

export interface TrustAuditInput {
  aggregateType: "case" | "decision" | "account" | "assignment" | "appeal" | "evidence" | "role_grant";
  aggregateId: string;
  eventType: string;
  actor: TrustedActor;
  occurredAt?: string;
  reason: string;
  metadata?: Readonly<Record<string, unknown>>;
}

function statement(text: string, values: readonly unknown[] = []): SqlStatement {
  return { text, values };
}

function requireActor(actor: TrustedActor): void {
  if (!actor?.authenticated || !actor.subject || actor.subject.length > 255 ||
      !actor.role || !Number.isFinite(Date.parse(actor.sessionVerifiedAt))) {
    throw new TypeError("A verified server-side actor is required");
  }
}

function requireReason(reason: string): string {
  const value = reason.trim();
  if (value.length < 3 || value.length > 4000) throw new TypeError("Audit reason must contain 3 to 4000 characters");
  return value;
}

async function appendAuditInTransaction(tx: ConnectTransaction, input: TrustAuditInput): Promise<string> {
  requireActor(input.actor);
  const aggregateId = input.aggregateId.trim();
  if (!aggregateId || aggregateId.length > 255) throw new TypeError("Audit aggregate ID is invalid");
  const reason = requireReason(input.reason);
  const occurredAt = input.occurredAt ?? new Date().toISOString();

  // Serialize writes per aggregate so concurrent events cannot fork the hash chain.
  await tx.query(statement(
    "select pg_advisory_xact_lock(hashtext($1), hashtext($2))",
    [input.aggregateType, aggregateId]
  ));
  const previousResult = await tx.query<{ event_hash: string; occurred_at: string }>(statement(
    "select event_hash, occurred_at from connect.trust_audit_events where aggregate_type = $1 and aggregate_id = $2 order by occurred_at desc, id desc limit 1",
    [input.aggregateType, aggregateId]
  ));
  const previousEventHash = previousResult.rows[0]?.event_hash ?? null;
  const requestedTime = Date.parse(occurredAt);
  const previousTime = previousResult.rows[0] ? Date.parse(previousResult.rows[0].occurred_at) : 0;
  if (!Number.isFinite(requestedTime)) throw new TypeError("Audit timestamp is invalid");
  const monotonicTime = new Date(Math.max(requestedTime, previousTime + (previousTime ? 1 : 0))).toISOString();
  const event: AuditHashInput = {
    id: randomUUID(),
    aggregateType: input.aggregateType,
    aggregateId,
    eventType: input.eventType.trim().slice(0, 100),
    actorSubject: input.actor.subject,
    actorRole: input.actor.role,
    occurredAt: monotonicTime,
    reason,
    previousEventHash,
    metadata: input.metadata ?? {}
  };
  const eventHash = hashAuditEvent(event);
  await tx.query(statement(
    "insert into connect.trust_audit_events (id, aggregate_type, aggregate_id, event_type, actor_subject, actor_role, occurred_at, reason, previous_event_hash, event_hash, metadata) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb)",
    [event.id, event.aggregateType, event.aggregateId, event.eventType, event.actorSubject,
      event.actorRole, event.occurredAt, event.reason, event.previousEventHash, eventHash,
      JSON.stringify(event.metadata)]
  ));
  return event.id;
}

export async function appendTrustAuditEvent(database: ConnectDatabase, input: TrustAuditInput): Promise<string> {
  return database.transaction((tx) => appendAuditInTransaction(tx, input));
}

export async function createTrustCaseFromReport(database: ConnectDatabase, input: {
  reportId: string;
  actor: TrustedActor;
  priority?: "routine" | "priority" | "urgent";
  summary?: string;
}): Promise<string> {
  requireActor(input.actor);
  if (input.actor.role !== "superadmin" && input.actor.role !== "trust_manager") {
    throw new Error("Only authorized Trust & Safety staff may open a case from a report");
  }
  return database.transaction(async (tx) => {
    const report = await tx.query<{
      id: string; target_type: string; target_id: string; reporter_subject: string;
    }>(statement(
      "select id, target_type, target_id, reporter_subject from connect.moderation_reports where id = $1 for update",
      [input.reportId]
    ));
    const source = report.rows[0];
    if (!source) throw new Error("Report not found");
    const subjectType = source.target_type === "group" ? "community"
    : source.target_type === "profile" ? "account" : source.target_type;
    const inserted = await tx.query<{ id: string }>(statement(
      "insert into connect.trust_cases (report_id, subject_type, subject_id, subject_account, priority, automated_summary, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id",
      [source.id, subjectType, source.target_id, null,
        input.priority ?? "routine", (input.summary ?? "").slice(0, 4000), input.actor.subject]
    ));
    const caseId = inserted.rows[0]?.id;
    if (!caseId) throw new Error("Trust case could not be created");
    await appendAuditInTransaction(tx, {
      aggregateType: "case", aggregateId: caseId, eventType: "case.opened_from_report",
      actor: input.actor, reason: "A moderation report was promoted into a Trust & Safety case",
      metadata: { reportId: source.id, targetType: source.target_type, targetId: source.target_id }
    });
    return caseId;
  });
}

export async function assignTrustCase(database: ConnectDatabase, input: {
  caseId: string;
  managerSubject: string;
  permissions: readonly ("triage" | "investigate" | "recommend" | "view_evidence")[];
  expiresAt: string;
  actor: TrustedActor;
}): Promise<string> {
  requireActor(input.actor);
  if (input.actor.role !== "superadmin") throw new Error("Only a Superadmin may assign Trust & Safety cases");
  if (!input.managerSubject || input.managerSubject === input.actor.subject) {
    throw new TypeError("A different manager must be selected");
  }
  const allowed = new Set(["triage", "investigate", "recommend", "view_evidence"]);
  if (!input.permissions.length || input.permissions.some((permission) => !allowed.has(permission))) {
    throw new TypeError("Assignment permissions are invalid");
  }
  const expiry = Date.parse(input.expiresAt);
  if (!Number.isFinite(expiry) || expiry <= Date.now()) throw new TypeError("Assignment expiry must be in the future");
  return database.transaction(async (tx) => {
    const inserted = await tx.query<{ id: string }>(statement(
      "insert into connect.trust_assignments (case_id, manager_subject, assigned_by, permissions, expires_at) values ($1,$2,$3,$4,$5) returning id",
      [input.caseId, input.managerSubject, input.actor.subject, [...new Set(input.permissions)], input.expiresAt]
    ));
    const id = inserted.rows[0]?.id;
    if (!id) throw new Error("Case assignment failed");
    await appendAuditInTransaction(tx, {
      aggregateType: "assignment", aggregateId: id, eventType: "case.assignment.created",
      actor: input.actor, reason: "Superadmin assigned a scoped case review",
      metadata: { caseId: input.caseId, managerSubject: input.managerSubject, permissions: [...new Set(input.permissions)], expiresAt: input.expiresAt }
    });
    return id;
  });
}

export async function submitTrustAppeal(database: ConnectDatabase, input: {
  caseId: string;
  decisionId: string;
  appealText: string;
  actor: TrustedActor;
}): Promise<string> {
  requireActor(input.actor);
  const appealText = input.appealText.trim();
  if (appealText.length < 10 || appealText.length > 5000) throw new TypeError("Appeal text must contain 10 to 5000 characters");
  return database.transaction(async (tx) => {
    const decision = await tx.query<{ proposed_by: string }>(statement(
      "select proposed_by from connect.trust_decisions where id = $1 and case_id = $2",
      [input.decisionId, input.caseId]
    ));
    if (!decision.rows[0]) throw new Error("Decision not found for this case");
    const inserted = await tx.query<{ id: string }>(statement(
      "insert into connect.trust_appeals (case_id, decision_id, appellant_subject, appeal_text) values ($1,$2,$3,$4) returning id",
      [input.caseId, input.decisionId, input.actor.subject, appealText]
    ));
    const id = inserted.rows[0]?.id;
    if (!id) throw new Error("Appeal submission failed");
    await appendAuditInTransaction(tx, {
      aggregateType: "appeal", aggregateId: id, eventType: "appeal.submitted",
      actor: input.actor, reason: "Account holder submitted an appeal",
      metadata: { caseId: input.caseId, decisionId: input.decisionId }
    });
    return id;
  });
}

export async function recordTrustRiskAssessment(database: ConnectDatabase, input: {
  caseId: string;
  modelName: string;
  modelVersion: string;
  signalCode: string;
  riskScore: number;
  explanation: Readonly<Record<string, unknown>>;
  actor: TrustedActor;
}): Promise<string> {
  requireActor(input.actor);
  if (!Number.isFinite(input.riskScore) || input.riskScore < 0 || input.riskScore > 1) {
    throw new TypeError("Risk score must be between 0 and 1");
  }
  return database.transaction(async (tx) => {
    const inserted = await tx.query<{ id: string }>(statement(
      "insert into connect.trust_risk_assessments (case_id, model_name, model_version, signal_code, risk_score, explanation) values ($1,$2,$3,$4,$5,$6::jsonb) returning id",
      [input.caseId, input.modelName.slice(0, 100), input.modelVersion.slice(0, 100),
        input.signalCode.slice(0, 100), input.riskScore, JSON.stringify(input.explanation)]
    ));
    const id = inserted.rows[0]?.id;
    if (!id) throw new Error("Risk assessment could not be stored");
    await appendAuditInTransaction(tx, {
      aggregateType: "case", aggregateId: input.caseId, eventType: "risk.assessment.recorded",
      actor: input.actor, reason: "A risk assessment was recorded for human review",
      metadata: { assessmentId: id, modelName: input.modelName, modelVersion: input.modelVersion, riskScore: input.riskScore }
    });
    return id;
  });
}

export async function listActiveTrustRoles(database: ConnectDatabase, subject: string): Promise<readonly {
  role: "trust_manager" | "trust_reviewer" | "trust_analyst";
  scope: readonly string[];
  expiresAt: string;
}[]> {
  const result = await database.query<{
    role: "trust_manager" | "trust_reviewer" | "trust_analyst";
    scope: string[];
    expires_at: string;
  }>(statement(
    "select role, scope, expires_at from connect.trust_role_grants where subject = $1 and revoked_at is null and expires_at > now() order by granted_at desc",
    [subject]
  ));
  return result.rows.map((row) => ({ role: row.role, scope: row.scope, expiresAt: row.expires_at }));
}
