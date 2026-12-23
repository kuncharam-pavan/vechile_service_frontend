import type { FieldDef } from '../../components/resource/ResourcePage';
import type { CustomerRow } from './types';

export const customerFields: FieldDef[] = [
  { name: 'name', label: 'Full name', type: 'text', required: true, placeholder: 'Anil Kumar Reddy' },
  { name: 'phone', label: 'Mobile number', type: 'tel', required: true, placeholder: '9848022338', hint: '10–13 digits' },
  { name: 'email', label: 'Email', type: 'email', required: true, placeholder: 'name@example.com' },
  { name: 'city', label: 'City', type: 'text', placeholder: 'Hyderabad' },
  { name: 'address', label: 'Address', type: 'textarea', span: 2 },
  { name: 'notes', label: 'Notes', type: 'textarea', span: 2, hint: 'Preferences, best time to call, fleet details…' },
];

export function customerToForm(c: Pick<CustomerRow, 'name' | 'phone' | 'email' | 'city' | 'address' | 'notes'>) {
  return {
    name: c.name,
    phone: c.phone,
    email: c.email,
    city: c.city ?? '',
    address: c.address ?? '',
    notes: c.notes ?? '',
  };
}
