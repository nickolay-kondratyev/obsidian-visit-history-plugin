// Minimal runtime stand-in for the 'obsidian' npm package.
//
// WHY: the 'obsidian' npm package ships type declarations only — there is no
// runtime JS to import in unit tests. vitest.config.ts aliases 'obsidian' to
// this file so classes like TFile exist at runtime (incl. instanceof checks).
//
// Only contains what unit tests actually touch. Production code still compiles
// against the real 'obsidian' type declarations.

export class TAbstractFile {
  path = '';
  name = '';
}

export class TFolder extends TAbstractFile {
  children: TAbstractFile[] = [];
}

export class TFile extends TAbstractFile {
  basename = '';
  extension = '';
  stat = { ctime: 0, mtime: 0, size: 0 };
}

/** Mirrors Obsidian's normalizePath: forward slashes, collapsed, no leading/trailing slash. */
export function normalizePath(path: string): string {
  return path
    .replace(/\\/g, '/')
    .replace(/\/+/g, '/')
    .replace(/^\//, '')
    .replace(/\/$/, '');
}

/**
 * Synchronous stand-in for Obsidian's debounce: calls through immediately, so
 * tests observe the debounced effect without timers.
 */
export function debounce<T extends unknown[]>(cb: (...args: T) => unknown): (...args: T) => void {
  return (...args: T) => { cb(...args); };
}

/** Tests run against the current API: every version requirement is met. */
export function requireApiVersion(_version: string): boolean {
  return true;
}

/**
 * Mirrors Obsidian's getAllTags: frontmatter `tags` (string or list, `#` added)
 * then inline tags, duplicates kept (callers dedupe).
 */
export function getAllTags(cache: {
  frontmatter?: { tags?: unknown };
  tags?: { tag: string }[];
}): string[] | null {
  const raw = cache.frontmatter?.tags;
  const fmTags = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/[\s,]+/) : [];
  const fromFrontmatter = fmTags
    .filter((t): t is string => typeof t === 'string' && t.length > 0)
    .map(t => (t.startsWith('#') ? t : `#${t}`));
  const all = [...fromFrontmatter, ...(cache.tags ?? []).map(t => t.tag)];
  return all.length > 0 ? all : null;
}

export class Notice {
  constructor(readonly message: string) {
  }
}

/**
 * Stand-in for Obsidian's `Platform`. Defaults to desktop so code guarded by
 * `Platform.isDesktopApp` runs its desktop path in tests (matching the real
 * environment tests emulate). Mutable so a test can flip it if needed.
 */
export const Platform = {
  isDesktopApp: true,
  isMobileApp: false,
  isMobile: false,
  isDesktop: true,
};

// --- Settings-tab stand-ins ---------------------------------------------
// Just enough for the settings-tab module (and its ConfirmModal import) to
// load and for the tab to be constructed + getSettingDefinitions() called in
// tests. getSettingDefinitions() returns plain data and never touches Setting,
// so these stubs are intentionally hollow (no DOM behavior).

/** Minimal stand-in for Obsidian's `PluginSettingTab`. Stores app/plugin. */
export class PluginSettingTab {
  readonly containerEl = { empty(): void {} };

  constructor(readonly app: unknown, readonly plugin: unknown) {
  }
}

/** Chainable no-op stand-in for Obsidian's `Setting` builder. */
export class Setting {
  constructor(_containerEl?: unknown) {
  }

  setName(_name: string): this { return this; }
  setDesc(_desc: string): this { return this; }
  setHeading(): this { return this; }
  addText(_cb: unknown): this { return this; }
  addButton(_cb: unknown): this { return this; }
}

/** Minimal stand-in for Obsidian's `Modal`. */
export class Modal {
  constructor(readonly app: unknown) {
  }
}

/**
 * Minimal stand-in for Obsidian's `View` — exists so production code can pass
 * the class as a value (e.g. `workspace.getActiveViewOfType(View)`).
 */
export class View {
}
