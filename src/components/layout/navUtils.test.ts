import { describe, expect, it } from 'vitest';
import { Car } from 'lucide-react';
import type { Permission } from '../../lib/types';
import { categoryPhoto, CATEGORY_FALLBACK_PHOTO } from '../media/photos';
import type { NavGroup } from './nav';
import { activeNavItem, homePath, searchHref, SEARCH_TARGETS, visibleNav } from './navUtils';

const groups: NavGroup[] = [
  { label: 'Overview', items: [{ label: 'Dashboard', to: '/dashboard', icon: Car, perm: 'dashboard.view' }] },
  {
    label: 'Workshop',
    items: [
      { label: 'Vehicles', to: '/vehicles', icon: Car, perm: 'vehicles.read' },
      { label: 'Register vehicle', to: '/vehicles/register', icon: Car, perm: 'vehicles.write' },
    ],
  },
];

const allow =
  (...granted: Permission[]) =>
  (...perms: Permission[]) =>
    perms.some((p) => granted.includes(p));

describe('visibleNav', () => {
  it('keeps only permitted items and drops empty groups', () => {
    const nav = visibleNav(allow('vehicles.read'), groups);
    expect(nav.map((g) => g.label)).toEqual(['Workshop']);
    expect(nav[0].items.map((i) => i.to)).toEqual(['/vehicles']);
  });
});

describe('activeNavItem', () => {
  it('picks the longest matching path', () => {
    expect(activeNavItem('/vehicles/register', groups)?.item.label).toBe('Register vehicle');
    expect(activeNavItem('/vehicles/abc123', groups)?.item.label).toBe('Vehicles');
    expect(activeNavItem('/vehiclesx', groups)).toBeNull();
  });
});

describe('homePath', () => {
  it('prefers the dashboard, then the first permitted page, then the profile', () => {
    expect(homePath(allow('dashboard.view', 'vehicles.read'), groups)).toBe('/dashboard');
    expect(homePath(allow('vehicles.read'), groups)).toBe('/vehicles');
    expect(homePath(allow(), groups)).toBe('/profile');
  });
});

describe('searchHref', () => {
  it('encodes the query for the target list', () => {
    const customers = SEARCH_TARGETS.find((t) => t.id === 'customers');
    expect(customers).toBeDefined();
    if (customers) expect(searchHref(customers, ' KA 01 & co ')).toBe('/customers?search=KA%2001%20%26%20co');
  });
});

describe('categoryPhoto', () => {
  it('maps the seeded service categories to their thumbnails', () => {
    expect(categoryPhoto('Periodic Maintenance')).toBe('/images/categories/maintenance.jpg');
    expect(categoryPhoto('Brakes & Suspension')).toBe('/images/categories/brakes.jpg');
    expect(categoryPhoto('AC & Electricals')).toBe('/images/categories/electrical.jpg');
    expect(categoryPhoto('Engine & Transmission')).toBe('/images/categories/engine.jpg');
    expect(categoryPhoto('Tyres & Wheels')).toBe('/images/categories/tyres.jpg');
    expect(categoryPhoto('Body & Detailing')).toBe('/images/categories/bodywork.jpg');
    expect(categoryPhoto('Two-Wheeler Service')).toBe('/images/categories/two-wheeler.jpg');
  });

  it('falls back to a generic workshop photo', () => {
    expect(categoryPhoto('Insurance claims')).toBe(CATEGORY_FALLBACK_PHOTO);
    expect(categoryPhoto(null)).toBe(CATEGORY_FALLBACK_PHOTO);
  });
});
