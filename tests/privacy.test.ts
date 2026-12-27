import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const PROJECT_ROOT = resolve(import.meta.dirname, '..');
const SRC_DIR = join(PROJECT_ROOT, 'src');
const ENGINE_DIR = join(SRC_DIR, 'engine');
const INDEX_HTML_PATH = join(PROJECT_ROOT, 'index.html');

function collectFilesRecursive(dir: string): string[] {
  const entries = readdirSync(dir);
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = join(dir, entry);
    const stat = statSync(fullPath);
    if (stat.isDirectory()) {
      files.push(...collectFilesRecursive(fullPath));
    } else if (stat.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

describe('Privacy and offline guardrails', () => {
  const sourceFiles = [...collectFilesRecursive(SRC_DIR), INDEX_HTML_PATH];

  it('contains no persistent storage, network requests, or URL state persistence in src/ and index.html', () => {
    const forbiddenPatterns: ReadonlyArray<{ name: string; pattern: RegExp }> = [
      { name: 'localStorage', pattern: /\blocalStorage\b/ },
      { name: 'sessionStorage', pattern: /\bsessionStorage\b/ },
      { name: 'document.cookie', pattern: /\bdocument\.cookie\b/ },
      { name: 'indexedDB', pattern: /\bindexedDB\b/ },
      { name: 'fetch(', pattern: /\bfetch\s*\(/ },
      { name: 'XMLHttpRequest', pattern: /\bXMLHttpRequest\b/ },
      { name: 'WebSocket', pattern: /\bWebSocket\b/ },
      { name: 'sendBeacon', pattern: /\bsendBeacon\b/ },
      { name: 'location.search', pattern: /\blocation\.search\b/ },
      { name: 'location.hash', pattern: /\blocation\.hash\b/ },
      { name: 'history.pushState', pattern: /\bhistory\.pushState\b/ },
      { name: 'history.replaceState', pattern: /\bhistory\.replaceState\b/ },
    ];

    const violations: string[] = [];

    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, 'utf8');
      const relPath = relative(PROJECT_ROOT, filePath);

      for (const { name, pattern } of forbiddenPatterns) {
        if (pattern.test(content)) {
          violations.push(`${relPath}: forbidden reference to "${name}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('contains no external http:// or https:// URLs in index.html, CSS, or src/ (no external fonts or analytics)', () => {
    const externalUrlPattern = /\bhttps?:\/\//i;
    const violations: string[] = [];

    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, 'utf8');
      if (externalUrlPattern.test(content)) {
        violations.push(`${relative(PROJECT_ROOT, filePath)}: external URL found`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('keeps src/engine/ pure TypeScript with zero React or DOM references', () => {
    const engineFiles = collectFilesRecursive(ENGINE_DIR);
    const forbiddenEnginePatterns: ReadonlyArray<{ name: string; pattern: RegExp }> = [
      { name: 'react import', pattern: /from\s+['"]react(?:-dom)?['"]/ },
      { name: 'window', pattern: /\bwindow\b/ },
      { name: 'document', pattern: /\bdocument\b/ },
    ];

    const violations: string[] = [];

    for (const filePath of engineFiles) {
      const content = readFileSync(filePath, 'utf8');
      const relPath = relative(PROJECT_ROOT, filePath);

      for (const { name, pattern } of forbiddenEnginePatterns) {
        if (pattern.test(content)) {
          violations.push(`${relPath}: forbidden reference to "${name}"`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
