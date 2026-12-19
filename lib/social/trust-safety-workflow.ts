import type { AccountLifecycleState, CaseStatus, ModerationDecision, ReviewAssignment, Sanction, TrustRole } from "./trust-safety";

export type CaseTransition =
  | { from: "new"; to: "triaged" }
  | { from: "triaged"; to: "assigned" | "investigating" | "closed" }
  | { from: "assigned"; to: "investigating" | "awaiting_superadmin" | "closed" }
  | { from: "investigating"; to: "awaiting_superadmin" | "restricted" | "appealed" | "closed" }
  | { from: "awaiting_superadmin"; to: "restricted" | "investigating" | "closed" }
  | { from: "restricted"; to: "appealed" | "upheld" | "reversed" | "closed" }
  | { from: "appealed"; to: "upheld" | "reversed" | "investigating" }
  | { from: "upheld"; to: "appealed" | "reversed" | "closed" }
  | { from: "reversed"; to: "closed" }
  | { from: "closed"; to: never };

export interface TrustedActor {
  subject: string;
  role: TrustRole;
  authenticated: true;
  sessionVerifiedAt: string;
  mfaVerified: boolean;
}

export interface CaseTransitionRequest {
  caseId: string;
  from: CaseStatus;
  to: CaseStatus;
  actor: TrustedActor;
  assignment?: ReviewAssignment;
  reason: string;
  occurredAt: string;
}

export interface ApprovalRequest {
  decision: ModerationDecision;
  actor: TrustedActor;
  explicitDelegation?: {
    grantedBy: string;
    scope: Sanction[];
    expiresAt: string;
    revokedAt?: string;
  };
  now?: number;
}

export interface ImmutableAuditEvent {
  id: string;
  aggregateType: "case" | "decision" | "account" | "assignment" | "appeal" | "evidence";
  aggregateId: string;
  eventType: string;
  actorSubject: string;
  actorRole: TrustRole;
  occurredAt: string;
  reason: string;
  previousEventHash?: string;
  eventHash: string;
  metadata: Readonly<Record<string, string | number | boolean | null>>;
}

const transitions: Record<CaseStatus, readonly CaseStatus[]> = {
  new: ["triaged"],
  triaged: ["assigned", "investigating", "closed"],
  assigned: ["investigating", "awaiting_superadmin", "closed"],
  investigating: ["awaiting_superadmin", "restricted", "appealed", "closed"],
  awaiting_superadmin: ["restricted", "investigating", "closed"],
  restricted: ["appealed", "upheld", "reversed", "closed"],
  appealed: ["upheld", "reversed", "investigating"],
  upheld: ["appealed", "reversed", "closed"],
  reversed: ["closed"],
  closed: []
};

const highImpact = new Set<Sanction>([
  "temporary_suspension",
  "account_termination",
  "account_deletion"
]);

export function canTransitionCase(request: CaseTransitionRequest, now = Date.now()): boolean {
  if (!request.actor.authenticated || !request.actor.subject || !request.reason.trim()) return false;
  if (!Number.isFinite(Date.parse(request.occurredAt))) return false;
  if (!transitions[request.from]?.includes(request.to)) return false;
  if (request.actor.role === "superadmin") return true;
  if (!request.assignment || request.assignment.managerSubject !== request.actor.subject) return false;
  if (Date.parse(request.assignment.expiresAt) <= now) return false;
  if (request.to === "restricted" || request.to === "upheld" || request.to === "reversed") return false;
  return request.assignment.permissions.some(p => p === "triage" || p === "investigate" || p === "recommend");
}

export function canApproveDecision(request: ApprovalRequest): boolean {
  const { actor, decision, explicitDelegation } = request;
  if (!actor.authenticated || !actor.subject || !actor.mfaVerified) return false;
  if (!highImpact.has(decision.action)) return actor.role === "superadmin" || actor.role === "trust_manager";
  if (actor.role === "superadmin") return actor.subject !== decision.decidedBy;
  if (actor.role !== "trust_manager" || !explicitDelegation) return false;
  const now = request.now ?? Date.now();
  return explicitDelegation.grantedBy !== actor.subject
    && explicitDelegation.scope.includes(decision.action)
    && Date.parse(explicitDelegation.expiresAt) > now
    && !explicitDelegation.revokedAt
    && decision.decidedBy !== actor.subject;
}

export function canViewCase(actor: TrustedActor, targetSubject: string, assignment?: ReviewAssignment): boolean {
  if (!actor.authenticated) return false;
  if (actor.role === "superadmin") return true;
  if (actor.subject === targetSubject) return false;
  return !!assignment
    && assignment.managerSubject === actor.subject
    && Date.parse(assignment.expiresAt) > Date.now()
    && assignment.permissions.some(p => p === "triage" || p === "investigate" || p === "recommend");
}

export function canReviewAppeal(actor: TrustedActor, originalDecisionMaker: string, assigned: boolean): boolean {
  return actor.authenticated
    && actor.mfaVerified
    && assigned
    && actor.subject !== originalDecisionMaker
    && (actor.role === "superadmin" || actor.role === "trust_manager");
}

export function canChangeLifecycleState(
  actor: TrustedActor,
  current: AccountLifecycleState,
  next: AccountLifecycleState,
  ownerSubject: string,
  superadminApproved: boolean
): boolean {
  if (!actor.authenticated || !actor.mfaVerified) return false;
  if (actor.subject === ownerSubject) {
    return (current === "active" && next === "voluntarily_deactivated")
      || (current === "voluntarily_deactivated" && next === "reactivation_pending")
      || (current === "active" && next === "deletion_pending");
  }
  if (actor.role !== "superadmin" || !superadminApproved) return false;
  return (current === "active" && (next === "suspended" || next === "terminated"))
    || (current === "suspended" && (next === "active" || next === "terminated"));
}

export function isHighImpactSanction(action: Sanction): boolean {
  return highImpact.has(action);
}

// Persistence must enforce append-only storage, unique event IDs, hash chaining and
// privileged-read logging. These interfaces deliberately expose no mutable update/delete API.
export interface TrustSafetyAuditRepository {
  append(event: ImmutableAuditEvent): Promise<void>;
  listByAggregate(aggregateType: ImmutableAuditEvent["aggregateType"], aggregateId: string, limit: number): Promise<readonly ImmutableAuditEvent[]>;
}

export interface TrustSafetyCaseRepository {
  getCase(caseId: string): Promise<unknown | null>;
  listAssigned(actorSubject: string, cursor?: string, limit?: number): Promise<readonly unknown[]>;
  transition(request: CaseTransitionRequest): Promise<void>;
  appendDecision(decision: ModerationDecision, approvedBy: string): Promise<void>;
}

export interface TrustSafetyAlertDispatcher {
  enqueueSuperadminAlert(input: { caseId: string; idempotencyKey: string; summary: string; urgency: "routine" | "priority" | "urgent" }): Promise<void>;
}

export function isSafeCasePageSize(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= 50;
}
