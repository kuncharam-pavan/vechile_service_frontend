import { describe, expect, it } from 'vitest';
import {
  initialFormValues,
  mapServerErrors,
  parseTags,
  toDefaultPayload,
  validateForm,
  visibleFields,
  type FieldDef,
} from './formUtils';

const fields: FieldDef[] = [
  { name: 'name', label: 'Name', type: 'text', required: true, max: 10 },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'phone', label: 'Phone', type: 'tel' },
  { name: 'price', label: 'Price', type: 'money', min: 0 },
  { name: 'stock', label: 'Stock', type: 'number', step: 1 },
  { name: 'isActive', label: 'Active', type: 'checkbox' },
  { name: 'tags', label: 'Tags', type: 'tags' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
  { name: 'password', label: 'Password', type: 'password', required: true, createOnly: true },
  { name: 'categoryId', label: 'Category', type: 'select', required: true, options: [{ value: 'c1', label: 'One' }] },
];

describe('parseTags', () => {
  it('splits, trims and removes duplicates case-insensitively', () => {
    expect(parseTags(' vip, fleet ,,VIP\nlocal ')).toEqual(['vip', 'fleet', 'local']);
    expect(parseTags(['a', ' b ', 'A'])).toEqual(['a', 'b']);
    expect(parseTags(null)).toEqual([]);
  });
});

describe('visibleFields', () => {
  it('drops create-only fields on edit', () => {
    expect(visibleFields(fields, 'edit').some((f) => f.name === 'password')).toBe(false);
    expect(visibleFields(fields, 'create').some((f) => f.name === 'password')).toBe(true);
  });
});

describe('initialFormValues', () => {
  it('applies type defaults on create (active flags start checked)', () => {
    const v = initialFormValues(fields, undefined, 'create');
    expect(v.isActive).toBe(true);
    expect(v.tags).toEqual([]);
    expect(v.name).toBe('');
  });

  it('normalises stored values for their inputs and keeps extra keys', () => {
    const v = initialFormValues(
      [...fields, { name: 'due', label: 'Due', type: 'date' }],
      { name: 'Oil', price: 450, isActive: false, tags: 'a, b', due: '2026-12-05T10:00:00.000Z', extra: 7 },
      'edit',
    );
    expect(v.price).toBe('450');
    expect(v.isActive).toBe(false);
    expect(v.tags).toEqual(['a', 'b']);
    expect(v.due).toMatch(/^2026-12-0[45]$/);
    expect(v.extra).toBe(7);
  });

  it('uses defaultValue on create only', () => {
    const f: FieldDef[] = [{ name: 'qty', label: 'Qty', type: 'number', defaultValue: 1 }];
    expect(initialFormValues(f, undefined, 'create').qty).toBe('1');
    expect(initialFormValues(f, {}, 'edit').qty).toBe('');
  });
});

describe('validateForm', () => {
  const base = { name: 'Oil', categoryId: 'c1', password: 'secret123' };

  it('reports required fields with field-appropriate wording', () => {
    const errors = validateForm(fields, { name: ' ', categoryId: '' }, 'create');
    expect(errors.name).toBe('Name is required');
    expect(errors.categoryId).toBe('Select category');
    expect(errors.password).toBe('Password is required');
  });

  it('does not require a blank password on edit', () => {
    expect(validateForm(fields, { name: 'Oil', categoryId: 'c1', password: '' }, 'edit').password).toBeUndefined();
  });

  it('checks numbers, whole numbers, lengths, e-mail and phone', () => {
    const errors = validateForm(
      fields,
      { ...base, name: 'A very long name', price: '-1', stock: '2.5', email: 'nope', phone: '12' },
      'create',
    );
    expect(errors.name).toBe('Must be at most 10 characters');
    expect(errors.price).toBe('Must be at least 0');
    expect(errors.stock).toBe('Enter a whole number');
    expect(errors.email).toBe('Enter a valid e-mail address');
    expect(errors.phone).toBe('Enter a valid phone number');
  });

  it('passes valid input', () => {
    expect(
      validateForm(fields, { ...base, price: '10.50', stock: '3', email: 'a@b.co', phone: '+91 98765 43210' }, 'create'),
    ).toEqual({});
  });
});

describe('toDefaultPayload', () => {
  it('converts types and omits empty optionals on create', () => {
    const payload = toDefaultPayload(
      fields,
      { name: '  Oil  ', email: '', phone: '', price: '450.5', stock: '', isActive: true, tags: [], notes: '', password: 'secret123', categoryId: 'c1' },
      'create',
    );
    expect(payload).toEqual({ name: 'Oil', price: 450.5, isActive: true, password: 'secret123', categoryId: 'c1' });
  });

  it('sends null for cleared text and always sends tags on edit, never a blank password', () => {
    const payload = toDefaultPayload(
      fields,
      { name: 'Oil', email: '', phone: '', price: '', stock: '0', isActive: false, tags: [], notes: '', password: '', categoryId: 'c1' },
      'edit',
    );
    expect(payload).toEqual({ name: 'Oil', email: null, phone: null, stock: 0, isActive: false, tags: [], notes: null, categoryId: 'c1' });
    expect('password' in payload).toBe(false);
  });

  it('converts datetime-local values to ISO and clears them on edit', () => {
    const f: FieldDef[] = [{ name: 'at', label: 'At', type: 'datetime' }];
    const created = toDefaultPayload(f, { at: '2026-12-20T09:30' }, 'create');
    expect(typeof created.at).toBe('string');
    expect(new Date(created.at as string).getTime()).toBe(new Date(2026, 11, 20, 9, 30).getTime());
    expect(toDefaultPayload(f, { at: '' }, 'edit')).toEqual({ at: null });
    expect(toDefaultPayload(f, { at: '' }, 'create')).toEqual({});
  });
});

describe('mapServerErrors', () => {
  it('maps class-validator messages to fields and keeps the rest as form messages', () => {
    const { fieldErrors, messages } = mapServerErrors(fields, {
      message: 'Validation failed',
      errors: ['phone must match /^[0-9]+$/ regular expression', 'name should not be empty', 'something else broke'],
    });
    expect(fieldErrors.phone).toBe('Must match /^[0-9]+$/ regular expression');
    expect(fieldErrors.name).toBe('Should not be empty');
    expect(messages).toEqual(['something else broke']);
  });

  it('maps unique-constraint conflicts onto the field', () => {
    const { fieldErrors, messages } = mapServerErrors(fields, { message: 'A record with this email already exists' });
    expect(fieldErrors.email).toBe('This email is already in use');
    expect(messages).toEqual([]);
  });

  it('keeps conflicts on unknown fields as form messages', () => {
    const { fieldErrors, messages } = mapServerErrors(fields, { message: 'A record with this code already exists' });
    expect(fieldErrors).toEqual({});
    expect(messages).toEqual(['A record with this code already exists']);
  });
});
