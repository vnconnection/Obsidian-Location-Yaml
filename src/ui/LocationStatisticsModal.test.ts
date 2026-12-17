import { describe, expect, it } from 'vitest';
import { App, type MockElement } from 'obsidian';
import type { LocationUsageStatistic } from '../types';
import { LocationStatisticsModal } from './LocationStatisticsModal';

function getText(element: MockElement): string {
  return [element.textContent, ...element.children.map((child) => getText(child))].join(' ');
}

function allByClass(element: MockElement, className: string): MockElement[] {
  const matches: MockElement[] = [];
  if (element.hasClass(className)) {
    matches.push(element);
  }

  for (const child of element.children) {
    matches.push(...allByClass(child, className));
  }

  return matches;
}

function findByClass(element: MockElement, className: string): MockElement {
  const match = allByClass(element, className)[0];
  if (match === undefined) {
    throw new Error(`Element not found: ${className}`);
  }

  return match;
}

function buildStatistics(count: number): LocationUsageStatistic[] {
  return Array.from({ length: count }, (unusedValue, index) => {
    void unusedValue;
    const number = index + 1;
    return {
      locationId: `location-${number}`,
      label: `Location ${String(number).padStart(2, '0')}`,
      count: count - index,
    };
  });
}

describe('LocationStatisticsModal', () => {
  it('renders a summary line with the total and location count', () => {
    const modal = new LocationStatisticsModal(new App(), buildStatistics(10));
    modal.onOpen();

    expect(getText(modal.contentEl)).toContain('55 location assignments across 10 locations');
  });

  it('renders one row per visible entry with count and percentage', () => {
    const modal = new LocationStatisticsModal(new App(), buildStatistics(10));
    modal.onOpen();

    const rows = allByClass(modal.contentEl, 'location-statistics-row');
    expect(rows).toHaveLength(9);
    expect(getText(rows[0])).toContain('Location 01');
    expect(getText(rows[0])).toContain('10 (18.2%)');
  });

  it('labels the Other row with the grouped location count', () => {
    const modal = new LocationStatisticsModal(new App(), buildStatistics(10));
    modal.onOpen();

    expect(getText(modal.contentEl)).toContain('Other (2 locations)');

    const otherRow = allByClass(modal.contentEl, 'location-statistics-row').find((row) =>
      getText(row).includes('Other'),
    );
    expect(otherRow?.hasClass('location-statistics-row--other')).toBe(true);
  });

  it('scales bars against the largest visible entry', () => {
    const modal = new LocationStatisticsModal(new App(), buildStatistics(10));
    modal.onOpen();

    const rows = allByClass(modal.contentEl, 'location-statistics-row');
    const firstBar = findByClass(rows[0], 'location-statistics-bar');
    const otherRow = rows.find((row) => getText(row).includes('Other'));
    const otherBar = findByClass(otherRow ?? rows[0], 'location-statistics-bar');

    expect(firstBar.style['style']).toContain('width: 100%');
    expect(otherBar.style['style']).toContain('width: 30%');
  });

  it('sorts Other by its aggregated value', () => {
    const statistics: LocationUsageStatistic[] = [
      { locationId: 'location-1', label: 'Location 01', count: 50 },
      { locationId: 'location-2', label: 'Location 02', count: 1 },
      { locationId: 'location-3', label: 'Location 03', count: 1 },
      { locationId: 'location-4', label: 'Location 04', count: 1 },
      { locationId: 'location-5', label: 'Location 05', count: 1 },
      { locationId: 'location-6', label: 'Location 06', count: 1 },
      { locationId: 'location-7', label: 'Location 07', count: 1 },
      { locationId: 'location-8', label: 'Location 08', count: 1 },
      { locationId: 'location-9', label: 'Location 09', count: 20 },
      { locationId: 'location-10', label: 'Location 10', count: 20 },
    ];
    const modal = new LocationStatisticsModal(new App(), statistics);
    modal.onOpen();

    const rowLabels = allByClass(modal.contentEl, 'location-statistics-row').map((row) =>
      getText(findByClass(row, 'location-statistics-label')).trim(),
    );
    expect(rowLabels.slice(0, 4)).toEqual(['Location 01', 'Location 09', 'Location 10', 'Other (2 locations)']);
  });

  it('renders no Other row for at most eight locations', () => {
    const modal = new LocationStatisticsModal(new App(), buildStatistics(8));
    modal.onOpen();

    expect(allByClass(modal.contentEl, 'location-statistics-row')).toHaveLength(8);
    expect(getText(modal.contentEl)).not.toContain('Other');
  });

  it('keeps the label tooltip on the full label', () => {
    const modal = new LocationStatisticsModal(
      new App(),
      [{ locationId: 'home', label: 'Bratislava, Vazovova 14, Jazyková škola Slovákov', count: 4 }],
    );
    modal.onOpen();

    const label = findByClass(modal.contentEl, 'location-statistics-label');
    expect(label.style['title']).toBe('Bratislava, Vazovova 14, Jazyková škola Slovákov');
  });

  it('toggles full label expansion on click and keyboard activation', () => {
    const modal = new LocationStatisticsModal(
      new App(),
      [{ locationId: 'home', label: 'Bratislava, Vazovova 14, Jazyková škola Slovákov', count: 2 }],
    );
    modal.onOpen();

    const label = findByClass(modal.contentEl, 'location-statistics-label');
    label.click();
    expect(label.hasClass('location-statistics-label--expanded')).toBe(true);
    expect(label.style['aria-expanded']).toBe('true');

    label.dispatchEvent({ type: 'keydown', key: 'Enter', preventDefault: () => undefined });
    expect(label.hasClass('location-statistics-label--expanded')).toBe(false);
    expect(label.style['aria-expanded']).toBe('false');
  });

  it('renders an empty state without location usage', () => {
    const modal = new LocationStatisticsModal(new App(), []);
    modal.onOpen();

    expect(getText(modal.contentEl)).toContain('No notes with a location yet.');
  });

  it('renders a single location without plural s', () => {
    const modal = new LocationStatisticsModal(
      new App(),
      [{ locationId: 'home', label: 'Home', count: 1 }],
    );
    modal.onOpen();

    expect(getText(modal.contentEl)).toContain('1 location assignment across 1 location');
    expect(findByClass(modal.contentEl, 'location-statistics-count').textContent).toBe('1 (100%)');
  });
});