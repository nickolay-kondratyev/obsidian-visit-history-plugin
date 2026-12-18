import { describe, expect, it } from 'vitest';
import { NoteAgeLabel } from './NoteAgeLabel';

const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

describe('NoteAgeLabel', () => {
  // GIVEN a note created 400 days ago and modified 5 hours ago
  const nowMs = Date.UTC(2026, 11, 18, 12, 0, 0);
  const times = { ctime: nowMs - 400 * MS_PER_DAY, mtime: nowMs - 5 * MS_PER_HOUR };

  describe('text', () => {
    it('should show modified age first, then created age', () => {
      expect(NoteAgeLabel.text(times, nowMs)).toBe('Modified 5h ago · Created 400d ago');
    });

    it('should clamp a future mtime (clock skew) to <1m ago', () => {
      expect(NoteAgeLabel.text({ ctime: nowMs, mtime: nowMs + MS_PER_HOUR }, nowMs))
        .toBe('Modified <1m ago · Created <1m ago');
    });
  });

  describe('tooltip', () => {
    it('should list exact modified and created times on separate lines', () => {
      expect(NoteAgeLabel.tooltip(times)).toBe(
        `Modified: ${new Date(times.mtime).toLocaleString()}\nCreated: ${new Date(times.ctime).toLocaleString()}`,
      );
    });
  });
});
