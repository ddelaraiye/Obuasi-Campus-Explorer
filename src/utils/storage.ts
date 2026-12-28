import { AtlasWorkspaceSnapshot, CampusLocation } from '../types/atlas';

const STORAGE_KEY = 'knust-obuasi-atlas-workspace-v1';

export function createEmptyWorkspace(): AtlasWorkspaceSnapshot {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    customLocations: [],
    editedOverrides: {},
    deletedLocationIds: [],
    bookmarks: [],
    importedLayers: [],
    overlay: null,
  };
}

export function loadWorkspaceFromStorage(): AtlasWorkspaceSnapshot {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyWorkspace();
    const parsed = JSON.parse(raw) as Partial<AtlasWorkspaceSnapshot>;
    return {
      version: 1,
      exportedAt: typeof parsed.exportedAt === 'string' ? parsed.exportedAt : new Date().toISOString(),
      customLocations: Array.isArray(parsed.customLocations) ? parsed.customLocations : [],
      editedOverrides:
        parsed.editedOverrides && typeof parsed.editedOverrides === 'object'
          ? parsed.editedOverrides
          : {},
      deletedLocationIds: Array.isArray(parsed.deletedLocationIds) ? parsed.deletedLocationIds : [],
      bookmarks: Array.isArray(parsed.bookmarks) ? parsed.bookmarks : [],
      importedLayers: Array.isArray(parsed.importedLayers) ? parsed.importedLayers : [],
      overlay: parsed.overlay ?? null,
    };
  } catch {
    return createEmptyWorkspace();
  }
}

export function saveWorkspaceToStorage(snapshot: AtlasWorkspaceSnapshot): boolean {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...snapshot, exportedAt: new Date().toISOString() })
    );
    return true;
  } catch {
    return false;
  }
}

export function clearWorkspaceStorage(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function downloadJsonFile(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function downloadLocationsCsv(filename: string, locations: CampusLocation[]): void {
  const headers = [
    'name',
    'category',
    'lat',
    'lng',
    'provenance',
    'unitOrDepartment',
    'campusZone',
    'facilities',
    'description',
    'accessNotes',
    'sourceRef',
  ];
  const lines = [headers.join(',')];
  for (const loc of locations) {
    const row = [
      loc.name,
      loc.category,
      loc.coordinates ? String(loc.coordinates.lat) : '',
      loc.coordinates ? String(loc.coordinates.lng) : '',
      loc.provenance,
      loc.unitOrDepartment ?? '',
      loc.campusZone ?? '',
      loc.facilities.join('; '),
      loc.description,
      loc.accessNotes ?? '',
      loc.sourceRef ?? '',
    ].map(escapeCsvCell);
    lines.push(row.join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
