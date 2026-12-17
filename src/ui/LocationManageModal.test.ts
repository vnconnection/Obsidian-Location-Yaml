import { describe, expect, it, vi } from 'vitest';
import { App, type MockElement } from 'obsidian';
import type { ManagedLocation } from '../types';
import { LocationManageModal } from './LocationManageModal';

function getText(element: MockElement): string {
  return [element.textContent, ...element.children.map((child) => getText(child))].join(' ');
}

function findByClass(element: MockElement, className: string): MockElement {
  if (element.hasClass(className)) {
    return element;
  }

  for (const child of element.children) {
    try {
      return findByClass(child, className);
    } catch {
      continue;
    }
  }

  throw new Error(`Element not found: ${className}`);
}

function findByAttr(element: MockElement, attributeName: string, attributeValue: string): MockElement {
  const datasetKey = attributeName.startsWith('data-')
    ? attributeName
        .slice(5)
        .replace(/-([a-z])/g, (unusedMatch: string, character: string) => {
          void unusedMatch;
          return character.toUpperCase();
        })
    : null;
  if (
    (datasetKey !== null && element.dataset[datasetKey] === attributeValue) ||
    element.style[attributeName] === attributeValue
  ) {
    return element;
  }

  for (const child of element.children) {
    try {
      return findByAttr(child, attributeName, attributeValue);
    } catch {
      continue;
    }
  }

  throw new Error(`Element not found: ${attributeName}=${attributeValue}`);
}

function buildLocations(): ManagedLocation[] {
  return [
    { locationId: 'location-alpha', label: 'Alpha', noteCount: 3, isDefault: true, isPinned: false },
    { locationId: 'location-beta', label: 'Beta', noteCount: 1, isDefault: false, isPinned: false },
    { locationId: 'location-gamma', label: 'Gamma', noteCount: 0, isDefault: false, isPinned: true },
  ];
}

describe('LocationManageModal', () => {
  it('renders every location with note counts and default/pinned badges', () => {
    const modal = new LocationManageModal(new App(), buildLocations, () => undefined);
    modal.onOpen();

    const text = getText(modal.contentEl);
    expect(text).toContain('Alpha');
    expect(text).toContain('3 notes');
    expect(text).toContain('1 note');
    expect(text).toContain('unused');
    expect(text).toContain('default');
    expect(text).toContain('pinned');
  });

  it('removes one location through the handler and re-renders the list', async () => {
    let locations = buildLocations();
    const onRemove = vi.fn(async (locationId: string) => {
      locations = locations.filter((location) => location.locationId !== locationId);
    });
    const modal = new LocationManageModal(new App(), () => locations, onRemove);
    modal.onOpen();

    findByAttr(modal.contentEl, 'data-location-id', 'location-gamma').click();
    await vi.waitFor(() => {
      expect(getText(modal.contentEl)).not.toContain('Gamma');
    });

    expect(onRemove).toHaveBeenCalledOnce();
    expect(onRemove).toHaveBeenCalledWith('location-gamma');
  });

  it('bulk-removes unused locations and disables the bulk button when none remain', async () => {
    let locations = buildLocations();
    const onRemove = vi.fn(async (locationId: string) => {
      locations = locations.filter((location) => location.locationId !== locationId);
    });
    const modal = new LocationManageModal(new App(), () => locations, onRemove);
    modal.onOpen();

    const bulkButtonEl = findByClass(modal.contentEl, 'location-manage-remove-unused');
    expect(bulkButtonEl.textContent).toBe('Remove unused (1)');
    expect(bulkButtonEl.disabled).toBe(false);

    bulkButtonEl.click();
    await vi.waitFor(() => {
      expect(onRemove).toHaveBeenCalledOnce();
    });
    expect(onRemove).toHaveBeenCalledWith('location-gamma');

    const refreshedButtonEl = findByClass(modal.contentEl, 'location-manage-remove-unused');
    expect(refreshedButtonEl.textContent).toBe('Remove unused (0)');
    expect(refreshedButtonEl.disabled).toBe(true);

    refreshedButtonEl.click();
    await Promise.resolve();
    expect(onRemove).toHaveBeenCalledOnce();
  });

  it('surfaces a persistence failure instead of rejecting silently', async () => {
    const onRemove = vi.fn(async () => {
      throw new Error('save failed');
    });
    const modal = new LocationManageModal(new App(), buildLocations, onRemove);
    modal.onOpen();

    findByAttr(modal.contentEl, 'data-location-id', 'location-gamma').click();
    await vi.waitFor(() => {
      expect(getText(modal.contentEl)).toContain('Unable to save the plugin data');
    });

    expect(onRemove).toHaveBeenCalledOnce();
    expect(findByClass(modal.contentEl, 'location-manage-error').hasClass('location-manage-error')).toBe(true);
  });

  it('closes from the Done button', () => {
    const modal = new LocationManageModal(new App(), buildLocations, () => undefined);
    modal.onOpen();

    findByAttr(modal.contentEl, 'data-role', 'done').click();

    expect(modal.contentEl.children).toHaveLength(0);
  });
});