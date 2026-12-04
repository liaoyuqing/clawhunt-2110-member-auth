import { describe, expect, it } from 'vitest';
import {
  countChars,
  createEmptyForm,
  MATERIAL_MAX_COUNT,
  NAME_MAX_LENGTH,
  toApplicationPayload,
  validateApplication,
  validateField,
  type ApplicationForm,
} from '../utils/validate-application';

function validForm(): ApplicationForm {
  return {
    name: '张明远',
    companyName: '示例智联科技有限公司',
    title: '商务总监',
    materials: [
      { id: 'f1', name: 'license.jpg', path: 'tmp://f1.jpg', size: 102400, width: 1600, height: 1200 },
    ],
    remark: '希望对接产业资源',
  };
}

describe('validateApplication 必填与整体结果', () => {
  it('空表单报出 4 个字段错误，首个错误是姓名', () => {
    const result = validateApplication(createEmptyForm());
    expect(result.valid).toBe(false);
    expect(Object.keys(result.errors).sort()).toEqual(['companyName', 'materials', 'name', 'title']);
    expect(result.firstErrorField).toBe('name');
    expect(result.firstErrorMessage).toBe('请填写姓名');
  });

  it('合法表单通过且没有错误', () => {
    const result = validateApplication(validForm());
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual({});
    expect(result.firstErrorField).toBeNull();
  });

  it('只有空白字符的姓名按未填写处理', () => {
    const form = validForm();
    form.name = '   ';
    expect(validateField(form, 'name')).toBe('请填写姓名');
  });
});

describe('姓名边界', () => {
  it('姓名恰好 20 个字通过', () => {
    const form = validForm();
    form.name = '张'.repeat(NAME_MAX_LENGTH);
    expect(countChars(form.name)).toBe(20);
    expect(validateField(form, 'name')).toBeNull();
  });

  it('姓名 21 个字报错并带当前字数', () => {
    const form = validForm();
    form.name = '张'.repeat(21);
    expect(validateField(form, 'name')).toBe('姓名不能超过 20 个字（当前 21 个字）');
    const result = validateApplication(form);
    expect(result.valid).toBe(false);
    expect(result.errors.name).toContain('20');
  });

  it('前后空格不计入字数', () => {
    const form = validForm();
    form.name = '  ' + '李'.repeat(20) + '  ';
    expect(validateField(form, 'name')).toBeNull();
  });
});

describe('企业名称与职务', () => {
  it('企业名称为空报错', () => {
    const form = validForm();
    form.companyName = '';
    expect(validateField(form, 'companyName')).toBe('请填写企业名称');
  });

  it('企业名称 61 个字报错', () => {
    const form = validForm();
    form.companyName = '企'.repeat(61);
    expect(validateField(form, 'companyName')).toBe('企业名称不能超过 60 个字（当前 61 个字）');
  });

  it('职务为空报错', () => {
    const form = validForm();
    form.title = '';
    expect(validateField(form, 'title')).toBe('请填写职务');
  });
});

describe('证明材料张数边界', () => {
  it('没有证明材料报错', () => {
    const form = validForm();
    form.materials = [];
    expect(validateField(form, 'materials')).toBe('请至少上传 1 张证明材料（营业执照或名片）');
  });

  it('3 张恰好通过', () => {
    const form = validForm();
    form.materials = [1, 2, 3].map((index) => ({
      id: 'f' + index,
      name: 'm' + index + '.jpg',
      path: 'tmp://m' + index + '.jpg',
      size: 2048,
      width: 1600,
      height: 1200,
    }));
    expect(form.materials.length).toBe(MATERIAL_MAX_COUNT);
    expect(validateField(form, 'materials')).toBeNull();
  });

  it('4 张报错并给出当前张数', () => {
    const form = validForm();
    form.materials = [1, 2, 3, 4].map((index) => ({
      id: 'f' + index,
      name: 'm' + index + '.jpg',
      path: 'tmp://m' + index + '.jpg',
      size: 2048,
      width: 1200,
      height: 900,
    }));
    expect(validateField(form, 'materials')).toBe('证明材料最多 3 张（当前 4 张），请先删除多余的图片');
  });

  it('证明材料错误挂在 materials 字段上', () => {
    const form = validForm();
    form.materials = [];
    const result = validateApplication(form);
    expect(result.errors.materials).toBeTruthy();
    expect(result.errors.name).toBeUndefined();
  });
});

describe('补充说明与提交载荷', () => {
  it('补充说明 200 个字通过、201 个字报错', () => {
    const form = validForm();
    form.remark = '说'.repeat(200);
    expect(validateField(form, 'remark')).toBeNull();
    form.remark = '说'.repeat(201);
    expect(validateField(form, 'remark')).toBe('补充说明不能超过 200 个字（当前 201 个字）');
  });

  it('载荷去掉首尾空格，只传文件标识与尺寸，最多 3 张', () => {
    const form = validForm();
    form.name = ' 张明远 ';
    form.materials = [1, 2, 3, 4].map((index) => ({
      id: 'f' + index,
      name: 'm' + index + '.jpg',
      path: 'tmp://m' + index + '.jpg',
      size: 2048,
      width: 1000,
      height: 800,
      fileId: 'file_' + index,
    }));
    const payload = toApplicationPayload(form);
    expect(payload.name).toBe('张明远');
    expect(payload.materials).toHaveLength(3);
    expect(payload.materials[0].file_id).toBe('file_1');
    expect(Object.keys(payload.materials[0]).sort()).toEqual(['file_id', 'height', 'width']);
    expect(JSON.stringify(payload)).not.toContain('tmp://');
  });
});
