export type Tri = true | false | 'unknown';
export type Result = 'pass' | 'fail' | 'unknown' | 'not_applicable' | 'error';
export type Gate = 'BLOCKED' | 'INCOMPLETE' | 'READY_WITH_NOTES' | 'READY_FOR_SUBMISSION' | 'READY_FOR_STAGE' | 'TOOL_ERROR';
export type Domain = 'domestic' | 'wechat';
export type Expr = {all: Expr[]} | {any: Expr[]} | {not: Expr} | {eq: [string, unknown]} | {in: [string, unknown[]]} | {exists: string};
export type Facts = Record<string, unknown>;
export interface Source {
 id: string; title: string; url: string; publisher: string; locator: string; sha256?: string;
 status: 'verified' | 'pending' | 'unavailable'; verified_at?: string; effective_from?: string; effective_to?: string;
 freshness_days: number; fixture?: boolean; body_ref?: string; retrieval_via?: string;
}
export interface Rule {
 id: string; revision: number; domain: Domain; title: string; lifecycle: 'draft'|'reviewed'|'active'|'superseded'|'retired';
 mandatory: boolean; severity: 'high'|'medium'|'low'; detector: 'facts'; stages: string[]; applies_if: Expr; pass_if: Expr; fail_if?: Expr;
 sources: string[]; evidence_keys: string[]; strengths: Evidence['strength'][]; owner_roles: string[]; remedy: string; verification: string;
 effective_from?: string; effective_to?: string; reviewed_by?: string; feature: string; exceptions: string; counterexample: string;
}
export interface Category { id:string; path:string[]; kind:string; subjects:string[]; status:'open'|'conditional'|'directed'|'closed'|'unknown'; mapping:'reviewed'|'partial'|'unmapped'; rule_ids:string[]; source_id:string; predecessor?:string[]; materials?:unknown; }
export interface Catalog {id:string; complete:boolean; scope:string; fixture?:boolean; categories:Category[]; source_id?:string;}
export interface PolicyBundle {schema_version:'1.3'; version:string; fixture:boolean; sources:Source[]; rules:Rule[]; catalog:Catalog; reviewed_by?:string; revoked?:boolean;}
export interface Evidence {
 id:string; key:string; value:unknown; strength:'official_record'|'account_snapshot'|'runtime_observed'|'owner_attested';
 appid:string; feature:string; stage:string; collected_at:string; valid_until?:string; build?:string; persistent?:boolean;
 verified_by?:string; reference:string; fixture?:boolean; scope_complete?:boolean;
}
export interface Profile {schema_version?:string; name?:string; appid?:string; kind?:string; stage?:string; evaluation_date?:string; version?:string; subject?:string; regions?:string[]; facts?:Facts; features?:Record<string,unknown>; description?:string;}
export interface Location {path:string; line:number; column:number; symbol?:string; layer:'source'|'artifact'|'backend';}
export interface Collection {kind:string; appids:string[]; build:string|null; manifest:{path:string;sha256:string;bytes:number}[]; locations:Location[]; signals:string[]; diagnostics:{code:string;path:string;message:string}[]; coverage:{files:number;parsed:number;failed:number;skipped:number;adapters:string[]};}
export interface InitialAssessment {id:string; item_id:string; revision:number; rule_id:string; result:Result; reason:string; evidence_refs:string[]; input_digest:string; component:'assessor/1.3';}
export interface ReviewRecord {id:string; proposal_ref:string; rule_id:string; disposition:'accept'|'return'|'request_evidence'|'dismiss'; result:Result; reason:string; raw_evidence_refs:string[]; input_digest:string; component:'independent-verifier/1.3'; checked_scope:boolean;}
export interface Item {id:string; rule_id:string; rule_revision:number; domain:Domain; title:string; result:Result; record_type:'compliance_finding'|'verification_task'|'satisfied'|'excluded'; reason:string; source_refs:Source[]; evidence_refs:string[]; review_ref:string; fingerprint:string; feature:string; mandatory:boolean; owner_roles:string[]; location?:Location; target:{appid_masked:string;build:string|null;stage:string}; mode:string; exceptions:string;}
export interface Action {id:string;decision_ref:string;item_refs:string[];review_refs:string[];plan_kind:'required_change'|'evidence_request'|'no_action'|'optional_improvement';owner_roles:string[];title:string;steps:string[];acceptance:string[];codex_task:string;workflow_status:'open';}
export interface Delta {item_id:string;status:string;reason:string;}
export interface Report {
 schema_version:'1.3';engine_version:string;fixture:boolean;run_id:string;previous_run?:string;input_digest:string;created_at:string;evaluation_date:string;
 target:{name:string;appid_masked:string;identity_hash:string;kind:string;stage:string;version:string;build:string|null;regions:string[]};
 policy:{version:string;digest:string;catalog:string;coverage:ReturnTypeCoverage};
 review_run:{scope:string[];input_digest:string;method:string};initial_assessments:InitialAssessment[];reviews:ReviewRecord[];
 decision:{id:string;issued_by:'coordinator';publication_state:'issued';input_digest:string;review_refs:string[];domestic_gate:Gate;wechat_gate:Gate;gate:Gate;issued_at:string};
 domestic:{gate:Gate};wechat:{gate:Gate};gate:Gate;exit_code:number;items:Item[];findings:Item[];tasks:Item[];actions:Action[];
 plan_status:'ready'|'error'|'pending';gaps:{id:string;domain:Domain;reason:string;owner_role:string;steps:string}[];
 counts:{blocked:number;pending:number;passed:number;excluded:number};collection:Collection;delta:Delta[];review_mode:'full'|'partial';
 source_health:{id:string;status:string}[];first_action:string;
}
export interface ReturnTypeCoverage {denominator:number|null;imported_leaves:number;reviewed:number;partial:number;unmapped:number;full_category_acceptance:boolean;scope:string;}
