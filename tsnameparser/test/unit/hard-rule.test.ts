import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { readdirSync, statSync } from 'node:fs';
import { split, compose } from '../../src/index';
import { OrderVerdict } from '../../src/enums';

const FORBIDDEN = /\b(confidence|probability|score)\b/i;

const here = dirname(fileURLToPath(import.meta.url));
const srcDir = join(here, '..', '..', 'src');

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out;
}

describe('hard rule: no numeric confidence anywhere', () => {
  it('no result object exposes confidence/probability/score keys', () => {
    const s = split('John Smith');
    const c = compose({ given: 'John', family: 'Smith' }, { order: OrderVerdict.GivenFirst });
    for (const obj of [s, c] as unknown as Array<Record<string, unknown>>) {
      for (const k of Object.keys(obj)) {
        expect(FORBIDDEN.test(k)).toBe(false);
      }
    }
  });

  it('no source or JSON data file declares a confidence/probability/score field', () => {
    for (const file of walk(srcDir)) {
      if (!/\.(ts|json)$/.test(file)) continue;
      const text = readFileSync(file, 'utf8');
      // Allow the words only inside comments that explicitly forbid them.
      const offending = text
        .split('\n')
        .filter((line) => FORBIDDEN.test(line))
        .filter((line) => !/NEVER|never|not a|no\b|forbid|HARD RULE|anti-pattern|uncalibrated|without/i.test(line));
      expect(offending, `forbidden token in ${file}:\n${offending.join('\n')}`).toEqual([]);
    }
  });
});
