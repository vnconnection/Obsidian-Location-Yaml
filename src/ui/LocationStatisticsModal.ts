import { Modal, type App } from 'obsidian';
import type { LocationUsageStatistic } from '../types';

const TOP_LOCATION_LIMIT = 8;
const OTHER_ROW_KEY = '__other_locations__';
const ROW_COLORS = [
  'hsl(210, 70%, 55%)',
  'hsl(150, 55%, 44%)',
  'hsl(32, 82%, 54%)',
  'hsl(280, 58%, 58%)',
  'hsl(348, 68%, 56%)',
  'hsl(188, 62%, 45%)',
  'hsl(72, 48%, 45%)',
  'hsl(18, 72%, 52%)',
];
const OTHER_COLOR = 'var(--text-muted)';

interface ExpandableLabelElement {
  toggleClass: (className: string) => unknown;
  setAttribute: (name: string, value: string) => void;
  hasClass: (className: string) => boolean;
}

interface RowSegment {
  key: string;
  label: string;
  count: number;
  color: string;
  isOther: boolean;
}

function formatPercentage(count: number, total: number): string {
  const percentage = (count / total) * 100;
  return `${Number(percentage.toFixed(1))}%`;
}

function formatAssignmentUnit(total: number): string {
  return total === 1 ? 'location assignment' : 'location assignments';
}

function formatLocationUnit(total: number): string {
  return total === 1 ? 'location' : 'locations';
}

function formatBarWidth(count: number, maxCount: number): string {
  const width = (count / maxCount) * 100;
  return `${Number(width.toFixed(1))}%`;
}

export class LocationStatisticsModal extends Modal {
  constructor(
    app: App,
    private readonly statistics: LocationUsageStatistic[],
  ) {
    super(app);
  }

  public override onOpen(): void {
    this.modalEl.addClass('location-statistics-modal-shell');
    this.contentEl.addClass('location-statistics-modal');
    this.titleEl.setText('Location statistics');
    this.render();
  }

  public override onClose(): void {
    this.contentEl.empty();
  }

  private render(): void {
    this.contentEl.empty();
    if (this.statistics.length === 0) {
      this.contentEl.createEl('p', {
        text: 'No notes with a location yet.',
        cls: 'location-statistics-empty',
      });
      return;
    }

    const total = this.statistics.reduce((sum, entry) => sum + entry.count, 0);
    const locationCount = this.statistics.length;
    this.contentEl.createEl('p', {
      cls: 'location-statistics-summary',
      text: `${String(total)} ${formatAssignmentUnit(total)} across ${String(locationCount)} ${formatLocationUnit(locationCount)}`,
    });

    const listEl = this.contentEl.createEl('ul', { cls: 'location-statistics-list' });
    const segments = this.getRowSegments();
    const maxCount = Math.max(...segments.map((segment) => segment.count));

    for (const segment of segments) {
      const rowEl = listEl.createEl('li', {
        cls: segment.isOther ? 'location-statistics-row location-statistics-row--other' : 'location-statistics-row',
        attr: { style: `--location-statistics-color: ${segment.color};` },
      });
      rowEl.createSpan({ cls: 'location-statistics-swatch' });
      const labelEl = rowEl.createSpan({
        cls: 'location-statistics-label',
        text: segment.label,
        attr: { title: segment.label, tabindex: '0', role: 'button', 'aria-expanded': 'false' },
      });
      labelEl.addEventListener('click', () => this.toggleLabelExpansion(labelEl));
      labelEl.addEventListener('keydown', (event: unknown) => {
        const keyEvent = event as KeyboardEvent;
        if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
          keyEvent.preventDefault();
          this.toggleLabelExpansion(labelEl);
        }
      });
      const trackEl = rowEl.createDiv({ cls: 'location-statistics-track' });
      trackEl.createDiv({
        cls: 'location-statistics-bar',
        attr: { style: `width: ${formatBarWidth(segment.count, maxCount)};` },
      });
      rowEl.createSpan({
        cls: 'location-statistics-count',
        text: `${String(segment.count)} (${formatPercentage(segment.count, total)})`,
      });
    }
  }

  private toggleLabelExpansion(labelEl: ExpandableLabelElement): void {
    labelEl.toggleClass('location-statistics-label--expanded');
    labelEl.setAttribute('aria-expanded', String(labelEl.hasClass('location-statistics-label--expanded')));
  }

  private getRowSegments(): RowSegment[] {
    const sorted = [...this.statistics].sort((first, second) => second.count - first.count);
    const topLocations = sorted.slice(0, TOP_LOCATION_LIMIT);
    const otherLocations = sorted.slice(TOP_LOCATION_LIMIT);
    const segments: RowSegment[] = topLocations.map((location, index) => ({
      key: location.locationId,
      label: location.label,
      count: location.count,
      color: ROW_COLORS[index],
      isOther: false,
    }));

    if (otherLocations.length > 0) {
      segments.push({
        key: OTHER_ROW_KEY,
        label: `Other (${String(otherLocations.length)} ${formatLocationUnit(otherLocations.length)})`,
        count: otherLocations.reduce((sum, location) => sum + location.count, 0),
        color: OTHER_COLOR,
        isOther: true,
      });
    }

    return segments.sort((first, second) => second.count - first.count);
  }
}