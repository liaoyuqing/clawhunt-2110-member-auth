import { describe, expect, it } from 'vitest';
import { submitApplication } from '../services/mock-api';
import { createEmptyForm } from '../utils/validate-application';
import type { ApplicationForm, MaterialItem } from '../utils/validate-application';

function material(index: number, fileId?: string): MaterialItem {
  return {
    id: 'm' + index,
    name: 'm' + index + '.jpg',
    path: 'tmp://m' + index + '.jpg',
    size: 2048,
    width: 1600,
    height: 1200,
    fileId,
  };
}

function filledForm(): ApplicationForm {
  const form = createEmptyForm();
  form.name = ' 张明远 ';
  form.companyName = ' 示例智联科技有限公司 ';
  form.title = '商务总监';
  form.remark = '希望对接产业资源';
  form.materials = [material(1, 'file_1'), material(2, 'file_2')];
  return form;
}

describe('submitApplication 使用传入表单', () => {
  it('提交内容带上材料文件标识与表单字段', async () => {
    const application = await submitApplication(filledForm());
    expect(application.auth_status).toBe('reviewing');
    expect(application.payload.name).toBe('张明远');
    expect(application.payload.company_name).toBe('示例智联科技有限公司');
    expect(application.payload.title).toBe('商务总监');
    expect(application.payload.remark).toBe('希望对接产业资源');
    expect(application.payload.materials).toHaveLength(2);
    expect(application.payload.materials[0]).toEqual({ file_id: 'file_1', width: 1600, height: 1200 });
    expect(application.payload.materials[1].file_id).toBe('file_2');
  });

  it('提交内容不含本机临时路径', async () => {
    const application = await submitApplication(filledForm());
    expect(JSON.stringify(application.payload)).not.toContain('tmp://');
  });

  it('超过 3 张时只提交前 3 张', async () => {
    const form = filledForm();
    form.materials = [material(1, 'file_1'), material(2, 'file_2'), material(3, 'file_3'), material(4, 'file_4')];
    const application = await submitApplication(form);
    expect(application.payload.materials).toHaveLength(3);
    expect(application.payload.materials.map((item) => item.file_id)).toEqual(['file_1', 'file_2', 'file_3']);
  });

  it('材料没有上传文件标识时拒绝提交', async () => {
    const form = filledForm();
    form.materials = [material(1)];
    await expect(submitApplication(form)).rejects.toThrow('MATERIAL_NOT_UPLOADED');
  });

  it('没有材料时拒绝提交', async () => {
    const form = filledForm();
    form.materials = [];
    await expect(submitApplication(form)).rejects.toThrow('MATERIAL_REQUIRED');
  });
});