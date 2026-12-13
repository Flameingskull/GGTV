import { describe, expect, it } from 'vitest';
import { parseXml } from './xml.js';

// The guide tests rely on this reader refusing XML that Jellyfin couldn't read (#14).

describe('parseXml', () => {
  it('reads elements, attributes, text and entities', () => {
    const root = parseXml('<?xml version="1.0" encoding="UTF-8"?>\n<tv a="1 &amp; 2"><t>x &lt; y</t><e/></tv>\n');
    expect(root.name).toBe('tv');
    expect(root.attributes).toEqual({ a: '1 & 2' });
    expect(root.children.map((child) => [child.name, child.text])).toEqual([
      ['t', 'x < y'],
      ['e', ''],
    ]);
  });

  it('refuses a bare ampersand, a tag closed out of turn, a tag never closed and text outside the root', () => {
    expect(() => parseXml('<tv>Show & Friends</tv>')).toThrow('a bare or unknown entity: &');
    expect(() => parseXml('<tv><a></tv></a>')).toThrow('</tv> does not close the open element');
    expect(() => parseXml('<tv><a></a>')).toThrow('<tv> is never closed');
    expect(() => parseXml('<tv></tv>extra')).toThrow('text outside the root element');
    expect(() => parseXml('<tv a="1" a="2"></tv>')).toThrow('tv has a twice');
  });

  it('refuses characters XML 1.0 does not allow, and keeps a tab and a character outside the BMP', () => {
    expect(() => parseXml('<tv>\u000B</tv>')).toThrow('a character XML 1.0 does not allow');
    expect(() => parseXml('<tv a="\u001B"></tv>')).toThrow('a character XML 1.0 does not allow');
    expect(() => parseXml('<tv>\uD800</tv>')).toThrow('a character XML 1.0 does not allow');
    expect(() => parseXml('<tv>\uDC00x</tv>')).toThrow('a character XML 1.0 does not allow');
    expect(parseXml('<tv>\t\u{1F4FA}</tv>').text).toBe('\t\u{1F4FA}');
  });

  it('refuses characters XML 1.0 does not allow, and keeps a tab and a character outside the BMP', () => {
    expect(() => parseXml('<tv>\u000B</tv>')).toThrow('a character XML 1.0 does not allow');
    expect(() => parseXml('<tv a="\u001B"></tv>')).toThrow('a character XML 1.0 does not allow');
    expect(() => parseXml('<tv>\uD800</tv>')).toThrow('a character XML 1.0 does not allow');
    expect(() => parseXml('<tv>\uDC00x</tv>')).toThrow('a character XML 1.0 does not allow');
    expect(parseXml('<tv>\t\u{1F4FA}</tv>').text).toBe('\t\u{1F4FA}');
  });
});
