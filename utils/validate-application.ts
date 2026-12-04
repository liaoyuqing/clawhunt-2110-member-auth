/**
 * 认证申请表单校验：逐字段返回错误文案，页面在字段下方渲染。
 * 纯函数，不依赖 wx，页面与单测共用。
 */

export interface MaterialItem {
  id: string;
  name: string;
  path: string;
  size: number;
  width: number;
  height: number;
  /** 上传接口返回的文件标识；上传成功前为空，提交时必填。 */
  fileId?: string;
}

export interface ApplicationForm {
  name: string;
  companyName: string;
  title: string;
  materials: MaterialItem[];
  remark: string;
}

export type FieldKey = 'name' | 'companyName' | 'title' | 'materials' | 'remark';
export type FieldErrors = Partial<Record<FieldKey, string>>;

export const FIELD_ORDER: FieldKey[] = ['name', 'companyName', 'title', 'materials', 'remark'];
export const NAME_MAX_LENGTH = 20;
export const COMPANY_MAX_LENGTH = 60;
export const TITLE_MAX_LENGTH = 30;
export const MATERIAL_MAX_COUNT = 3;
export const MATERIAL_MIN_COUNT = 1;
export const REMARK_MAX_LENGTH = 200;

export function countChars(value: string): number {
  return Array.from(value.trim()).length;
}

export function createEmptyForm(): ApplicationForm {
  return { name: '', companyName: '', title: '', materials: [], remark: '' };
}

export function validateField(form: ApplicationForm, field: FieldKey): string | null {
  switch (field) {
    case 'name': {
      const length = countChars(form.name);
      if (length === 0) return '请填写姓名';
      if (length > NAME_MAX_LENGTH) {
        return '姓名不能超过 ' + NAME_MAX_LENGTH + ' 个字（当前 ' + length + ' 个字）';
      }
      return null;
    }
    case 'companyName': {
      const length = countChars(form.companyName);
      if (length === 0) return '请填写企业名称';
      if (length > COMPANY_MAX_LENGTH) {
        return '企业名称不能超过 ' + COMPANY_MAX_LENGTH + ' 个字（当前 ' + length + ' 个字）';
      }
      return null;
    }
    case 'title': {
      const length = countChars(form.title);
      if (length === 0) return '请填写职务';
      if (length > TITLE_MAX_LENGTH) {
        return '职务不能超过 ' + TITLE_MAX_LENGTH + ' 个字（当前 ' + length + ' 个字）';
      }
      return null;
    }
    case 'materials': {
      const count = form.materials.length;
      if (count < MATERIAL_MIN_COUNT) return '请至少上传 1 张证明材料（营业执照或名片）';
      if (count > MATERIAL_MAX_COUNT) {
        return '证明材料最多 ' + MATERIAL_MAX_COUNT + ' 张（当前 ' + count + ' 张），请先删除多余的图片';
      }
      return null;
    }
    case 'remark': {
      const length = countChars(form.remark);
      if (length > REMARK_MAX_LENGTH) {
        return '补充说明不能超过 ' + REMARK_MAX_LENGTH + ' 个字（当前 ' + length + ' 个字）';
      }
      return null;
    }
    default:
      return null;
  }
}

export interface ValidationResult {
  valid: boolean;
  errors: FieldErrors;
  firstErrorField: FieldKey | null;
  firstErrorMessage: string;
}

export function validateApplication(form: ApplicationForm): ValidationResult {
  const errors: FieldErrors = {};
  for (const field of FIELD_ORDER) {
    const message = validateField(form, field);
    if (message) errors[field] = message;
  }
  const firstErrorField = FIELD_ORDER.find((field) => Boolean(errors[field])) || null;
  return {
    valid: firstErrorField === null,
    errors,
    firstErrorField,
    firstErrorMessage: firstErrorField ? String(errors[firstErrorField]) : '',
  };
}

/** 提交前裁剪为接口字段，图片只传文件标识与尺寸，不传本机临时路径。 */
export interface ApplicationPayload {
  name: string;
  company_name: string;
  title: string;
  materials: Array<{ file_id: string; width: number; height: number }>;
  remark: string;
}

export function toApplicationPayload(form: ApplicationForm): ApplicationPayload {
  return {
    name: form.name.trim(),
    company_name: form.companyName.trim(),
    title: form.title.trim(),
    materials: form.materials.slice(0, MATERIAL_MAX_COUNT).map((item) => ({
      file_id: item.fileId || '',
      width: item.width,
      height: item.height,
    })),
    remark: form.remark.trim(),
  };
}
