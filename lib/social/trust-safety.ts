export type TrustRole = "user" | "analyst" | "moderator" | "trust_manager" | "superadmin";
export type CaseStatus = "new" | "triaged" | "assigned" | "investigating" | "awaiting_superadmin" | "restricted" | "appealed" | "upheld" | "reversed" | "closed";
export type Sanction = "content_remove" | "warning" | "temporary_feature_limit" | "temporary_suspension" | "account_termination" | "account_deletion";
export interface RiskSignal { source:string; ruleVersion:string; category:string; confidence:number; explanation:string; observedAt:string; evidenceRefs:string[]; }
export interface AutomatedReviewSummary { caseId:string; assessedAt:string; modelOrRuleVersion:string; suspectedPolicyClauses:string[]; findings:string[]; confidence:number; urgency:"routine"|"priority"|"urgent"; recommendedNextStep:"human_review"|"preserve_evidence"|"temporary_containment"; evidenceRefs:string[]; limitations:string[]; }
export interface SuperadminSafetyAlert { caseId:string; summary:AutomatedReviewSummary; createdAt:string; deliveryStatus:"queued"|"sent"|"failed"; acknowledgedAt?:string; }
export interface TrustCase { id:string; targetSubject:string; reporterSubject?:string; status:CaseStatus; assignedManager?:string; signals:RiskSignal[]; policyVersion:string; createdAt:string; }
export interface ReviewAssignment { managerSubject:string; assignedBySuperadmin:string; permissions:("triage"|"investigate"|"recommend"|"decide_content")[]; expiresAt:string; }
export interface ModerationDecision { caseId:string; action:Sanction; reasonCode:string; policyClause:string; scope:string; durationSeconds?:number; evidenceRefs:string[]; decidedBy:string; approvedBySuperadmin?:string; createdAt:string; }
export type AccountLifecycleState = "active" | "voluntarily_deactivated" | "reactivation_pending" | "deletion_pending" | "suspended" | "terminated";
export interface AccountLifecycleRequest { id:string; subject:string; kind:"deactivate"|"reactivate"|"delete"; requestedAt:string; identityVerified:boolean; status:"pending"|"approved"|"rejected"|"completed"; reviewedBy?:string; }
export interface SanctionAmendment { originalDecisionId:string; amendedBy:string; approvedBySuperadmin:string; amendedAt:string; replacementAction?:Sanction; reason:string; }
export function canAmendSanction(role:TrustRole, actor:string, approvedBySuperadmin:string):boolean {
 return role==="superadmin" && actor===approvedBySuperadmin;
}
export function canAutomationAuthorizePermanentAction():false { return false; }
export interface AppealDecision { caseId:string; appealId:string; reviewerSubject:string; outcome:"uphold"|"vary"|"reverse"|"remand"; reasons:string; createdAt:string; }
export function canReviewAssignedCase(role:TrustRole, actor:string, assignment:ReviewAssignment|undefined, now=Date.now()):boolean {
 if(role==="superadmin") return true;
 return (role==="trust_manager"||role==="moderator"||role==="analyst") && !!assignment && assignment.managerSubject===actor && Date.parse(assignment.expiresAt)>now && assignment.permissions.some(p=>p==="triage"||p==="investigate"||p==="recommend");
}
export function canAuthorizePlatformSanction(role:TrustRole, action:Sanction, hasExplicitDelegation=false):boolean {
 if(action==="account_termination"||action==="account_deletion"||action==="temporary_suspension") return role==="superadmin" || (role==="trust_manager"&&hasExplicitDelegation);
 return role==="superadmin"||role==="trust_manager"||role==="moderator";
}
export function canAutomationFinalize(action:Sanction):boolean {
 return action==="content_remove" ? false : false;
}
export function requiresSuperadminApproval(action:Sanction):boolean {
 return action==="temporary_suspension"||action==="account_termination"||action==="account_deletion";
}
export function canAppealBeReviewedBy(actor:string, originalDecisionMaker:string, role:TrustRole, explicitlyAssigned:boolean):boolean {
 return (role==="superadmin"||role==="trust_manager") && explicitlyAssigned && actor!==originalDecisionMaker;
}
export function isValidRiskSignal(signal:RiskSignal):boolean {
 return Number.isFinite(signal.confidence)&&signal.confidence>=0&&signal.confidence<=1&&!!signal.source&&!!signal.ruleVersion&&!!signal.explanation&&!!signal.observedAt;
}
// These are pure policy helpers only. Production authorization must resolve roles,
// assignments, delegations and evidence from trusted server-side persistence on every request.
