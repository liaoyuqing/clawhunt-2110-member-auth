import type { AuthContext } from '../utils/auth-state';
import { toApplicationPayload } from '../utils/validate-application';
import type { ApplicationForm, ApplicationPayload } from '../utils/validate-application';
import type { UploadedFile } from './material-upload';

/**
 * 接口桩：真实的 phone-verify 与 applications 系列由后端工单提供，本单按约定契约先 mock。
 * 对接点见 README「接口桩与对接点」一节。
 */

export type DemoScenario = 'initial' | 'matched' | 'no_match' | 'expired' | 'form' | 'reviewing' | 'rejected';

export const DEMO_SCENARIOS: readonly DemoScenario[] = [
  'initial',
  'matched',
  'no_match',
  'expired',
  'form',
  'reviewing',
  'rejected',
];

export const DEMO_COMPANY = { id: 'cmp_demo_0001', short_name: '示例智联科技' };
export const DEMO_REJECT_REASON = '营业执照图片不清晰，企业名称与执照不一致，请重新上传';
export const DEMO_SUBMITTED_AT = '2026-11-28T10:24:31+08:00';

export function isDemoScenario(value: string | undefined | null): value is DemoScenario {
  if (!value) return false;
  return DEMO_SCENARIOS.indexOf(value as DemoScenario) >= 0;
}

function baseContext(): AuthContext {
  return {
    auth_status: 'unauthenticated',
    company: null,
    reject_reason: null,
    submitted_at: null,
    membership_expired_at: null,
  };
}

export function buildContext(scenario: DemoScenario, companyShortName?: string): AuthContext {
  const context = baseContext();
  const company = {
    id: DEMO_COMPANY.id,
    short_name: companyShortName && companyShortName.trim() ? companyShortName.trim() : DEMO_COMPANY.short_name,
  };
  switch (scenario) {
    case 'matched':
      return { ...context, auth_status: 'matched', company };
    case 'no_match':
      return { ...context, auth_status: 'not_matched' };
    case 'expired':
      return {
        ...context,
        auth_status: 'expired',
        company,
        membership_expired_at: '2026-11-01T00:00:00+08:00',
      };
    case 'reviewing':
      return { ...context, auth_status: 'reviewing', submitted_at: DEMO_SUBMITTED_AT };
    case 'rejected':
      return {
        ...context,
        auth_status: 'rejected',
        submitted_at: DEMO_SUBMITTED_AT,
        reject_reason: DEMO_REJECT_REASON,
      };
    case 'form':
    case 'initial':
    default:
      return context;
  }
}

export type PhoneOutcome = 'matched' | 'not_matched' | 'expired';

export function phoneOutcomeFor(scenario: DemoScenario): PhoneOutcome {
  if (scenario === 'expired') return 'expired';
  if (scenario === 'no_match') return 'not_matched';
  return 'matched';
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 契约：POST /api/v1/mini/member/phone-verify { code } → { auth_status, company, membership_expired_at } */
export async function phoneVerify(
  code: string,
  outcome: PhoneOutcome = 'matched',
  companyShortName?: string,
): Promise<AuthContext> {
  await delay(160);
  if (!code) {
    throw new Error('missing code');
  }
  const scenario: DemoScenario = outcome === 'expired' ? 'expired' : outcome === 'not_matched' ? 'no_match' : 'matched';
  return buildContext(scenario, companyShortName);
}

export interface SubmittedApplication {
  id: string;
  auth_status: 'reviewing';
  submitted_at: string;
  reject_reason: string | null;
  /** 实际提交给后端的内容，用于证明 submitApplication 读取了传入表单。 */
  payload: ApplicationPayload;
}

/** 契约：POST /api/v1/mini/member/materials（multipart）→ { file_id } */
let materialSeq = 0;
export async function uploadMaterial(filePath: string): Promise<UploadedFile> {
  await delay(180);
  if (!filePath) {
    throw new Error('MATERIAL_UPLOAD_FAILED');
  }
  materialSeq += 1;
  return { fileId: 'file_demo_' + Date.now() + '_' + materialSeq };
}

/** 契约：POST /api/v1/mini/member/applications { name, company_name, title, materials[], remark } → { id, auth_status, submitted_at } */
export async function submitApplication(form: ApplicationForm): Promise<SubmittedApplication> {
  const payload = toApplicationPayload(form);
  if (payload.materials.length === 0) {
    throw new Error('MATERIAL_REQUIRED');
  }
  if (payload.materials.some((item) => !item.file_id)) {
    throw new Error('MATERIAL_NOT_UPLOADED');
  }
  await delay(220);
  const stamp = Date.now();
  return {
    id: 'app_demo_' + stamp,
    auth_status: 'reviewing',
    submitted_at: new Date(stamp).toISOString(),
    reject_reason: null,
    payload,
  };
}

/** 契约：POST /api/v1/mini/member/applications/{id}/withdraw → { id, auth_status } */
export async function withdrawApplication(id: string): Promise<{ id: string; auth_status: 'unauthenticated' }> {
  await delay(120);
  return { id, auth_status: 'unauthenticated' };
}
