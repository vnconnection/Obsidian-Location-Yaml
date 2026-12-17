import { Modal, type App } from 'obsidian';
import type { ManagedLocation } from '../types';

export type ManagedLocationsProvider = () => ManagedLocation[];
export type RemoveLocationHandler = (locationId: string) => Promise<void> | void;

function formatNoteCount(noteCount: number): string {
  if (noteCount === 0) {
    return 'unused';
  }

  return `${String(noteCount)} ${noteCount === 1 ? 'note' : 'notes'}`;
}

export class LocationManageModal extends Modal {
  private persistenceError: string | null = null;

  constructor(
    app: App,
    private readonly getLocations: ManagedLocationsProvider,
    private readonly onRemove: RemoveLocationHandler,
  ) {
    super(app);
  }

  public override onOpen(): void {
    this.contentEl.empty();
    this.modalEl.addClass('location-manage-modal-shell');
    this.contentEl.addClass('location-manage-modal');
    this.titleEl.setText('Manage locations');
    this.render();
  }

  public override onClose(): void {
    this.contentEl.empty();
  }

  private render(): void {
    this.contentEl.empty();
    const locations = this.getLocations();
    const unusedLocations = locations.filter((location) => location.noteCount === 0);

    this.contentEl.createEl('p', {
      text: 'Locations with zero notes can be removed. Removing a location does not edit notes; a location still written in any note returns on the next vault sync.',
      cls: 'location-manage-hint',
    });

    if (this.persistenceError !== null) {
      this.contentEl.createEl('p', {
        text: this.persistenceError,
        cls: 'location-manage-error',
      });
    }

    const actionsEl = this.contentEl.createDiv({ cls: 'location-manage-actions' });
    const removeUnusedButtonEl = actionsEl.createEl('button', {
      text: `Remove unused (${String(unusedLocations.length)})`,
      cls: 'location-manage-remove-unused',
      attr: { type: 'button', 'data-role': 'remove-unused' },
    });
    removeUnusedButtonEl.disabled = unusedLocations.length === 0;
    removeUnusedButtonEl.addEventListener('click', () => {
      if (unusedLocations.length === 0) {
        return;
      }

      void this.removeLocations(unusedLocations.map((location) => location.locationId));
    });

    const doneButtonEl = actionsEl.createEl('button', {
      text: 'Done',
      cls: 'mod-cta',
      attr: { type: 'button', 'data-role': 'done' },
    });
    doneButtonEl.addEventListener('click', () => {
      this.close();
    });

    const listEl = this.contentEl.createEl('ul', { cls: 'location-manage-list' });
    for (const location of locations) {
      const itemEl = listEl.createEl('li', { cls: 'location-manage-item' });
      const labelEl = itemEl.createSpan({ cls: 'location-manage-label' });
      labelEl.createSpan({ text: location.label, cls: 'location-manage-label-text' });
      if (location.isDefault) {
        labelEl.createSpan({ text: 'default', cls: 'location-manage-badge' });
      }
      if (location.isPinned) {
        labelEl.createSpan({ text: 'pinned', cls: 'location-manage-badge' });
      }
      itemEl.createSpan({
        text: formatNoteCount(location.noteCount),
        cls: 'location-manage-count',
      });
      const removeButtonEl = itemEl.createEl('button', {
        text: 'Remove',
        cls: 'location-manage-remove',
        attr: {
          type: 'button',
          'data-location-id': location.locationId,
          'aria-label': `Remove ${location.label}`,
        },
      });
      removeButtonEl.addEventListener('click', () => {
        void this.removeLocations([location.locationId]);
      });
    }
  }

  private async removeLocations(locationIds: string[]): Promise<void> {
    this.persistenceError = null;

    for (const locationId of locationIds) {
      try {
        await this.onRemove(locationId);
      } catch {
        // The store may already hold the in-memory removal; the next vault
        // sync persists pending changes. Stop and surface the failure so the
        // bulk operation never stops silently.
        this.persistenceError = 'Unable to save the plugin data. The removal was not persisted; retry or wait for the next vault sync.';
        break;
      }
    }

    this.render();
  }
}

export function openLocationManageModal(
  app: App,
  getLocations: ManagedLocationsProvider,
  onRemove: RemoveLocationHandler,
): LocationManageModal {
  const modal = new LocationManageModal(app, getLocations, onRemove);
  modal.open();
  return modal;
}