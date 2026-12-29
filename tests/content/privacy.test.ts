/**
 * Every place-like value here is invented and points into the open ocean.
 * Image samples are built from bytes.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { brotliCompressSync, deflateSync, gzipSync } from 'node:zlib';
import { build, minifySync } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { DEFAULT_LIST, parseWords, run, scan } from '../../tools/privacy/check.ts';

const made: string[] = [];
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

function tree(files: Record<string, string | Buffer>): string {
  const root = mkdtempSync(join(tmpdir(), 'privacy-'));
  made.push(root);
  for (const [name, data] of Object.entries(files)) {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), data);
  }
  return root;
}

const words = parseWords('# comment\n\nZorbleton\nQuux Harbour\nകകകക\n');
const rules = (name: string, data: string | Buffer) => [...new Set(scan(tree({ [name]: data }), words).map((f) => f.rule))];

const LAT = '-48.87654';
const LON = '-123.39321';

/** A TIFF block whose first directory points to a GPS directory. */
function tiff(little: boolean, gpsTag: number): Buffer {
  const b = Buffer.alloc(44);
  const u16 = (v: number, at: number) => (little ? b.writeUInt16LE(v, at) : b.writeUInt16BE(v, at));
  const u32 = (v: number, at: number) => (little ? b.writeUInt32LE(v, at) : b.writeUInt32BE(v, at));
  b.write(little ? 'II' : 'MM', 0, 'latin1');
  u16(42, 2);
  u32(8, 4);
  u16(1, 8);
  u16(0x8825, 10);
  u16(4, 12);
  u32(1, 14);
  u32(26, 18);
  u16(1, 26);
  u16(gpsTag, 28);
  u16(5, 30);
  u32(3, 32);
  return b;
}

const jpeg = (exif: Buffer) =>
  Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 8]), Buffer.from('Exif\0\0'), exif, Buffer.from([0xff, 0xd9])]);

function png(type: string, body: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(body.length);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), length, Buffer.from(type), body, Buffer.alloc(4)]);
}

const xmp = `<x:xmpmeta><rdf:Description exif:GPSLatitude="48,52.59S" exif:GPSLongitude="123,23.59W"/></x:xmpmeta>`;

describe('planted samples fail', () => {
  it.each([
    ['lat, lon pair', `const p = [${LAT}, ${LON}];`],
    ['lon, lat pair', `[[${LON},${LAT}],[${LON},${LAT}]]`],
    ['pair with height', `[${LON},${LAT},12]`],
    ['minified call', `var a=1,b=f(${LAT},${LON});g(b)`],
    ['text', `Meet at ${LAT} ${LON} today`],
    ['map URL', `https://maps.invalid/#map=15/${LAT}/${LON}`],
    ['encoded URL', `https://maps.invalid/?q=${LAT}%2C${LON}`],
    ['flat list', `[${LAT},${LON},-48.87699,-123.39388]`],
    ['lat key', `{"lat": ${LAT}}`],
    ['lon key, minified', `{a:1,lon:${LON}}`],
    ['camel key', `centreLat=-48.87`],
    ['escaped JSON', `JSON.parse('{\\"lng\\":\\"${LON}\\"}')`],
    ['XML attributes', `<trkpt lat="${LAT}" lon="${LON}">`],
    ['coordinates field', `"coordinates":[${LON.slice(0, 8)},${LAT.slice(0, 7)}]`],
    ['degrees minutes seconds', `48°52'35.5"S 123°23'35"W`],
    ['escaped degree sign', `"48\\u00b052\\u203235\\u2033S"`],
    ['decimal degrees', `48.87654° S`],
    ['ISO 6709', `-48.8765-123.3932/`],
    ['sentence-final dot', `// Meet at ${LAT}, ${LON}.`],
    ['raw degrees as columns', `{"x":[${LON},-123.39331,-123.39341,-123.39351],"z":[${LAT},-48.87664,-48.87674,-48.87684]}`],
    ['4-decimal column', '[-123.3933,-123.3934,-123.3935,-123.3936,-123.3937]'],
    ['x and y object', `{"x":${LON},"y":${LAT}}`],
    ['x and z object, minified', `{x:${LON},y:12,z:${LAT}}`],
    ['4-decimal flat track', '[-48.8765,-123.3933,-48.8769,-123.3938]'],
    ['variable named d', `const d="${LAT},${LON}";`],
    ['variable named points', `let points='[[${LAT},${LON}]]'`],
  ])('coordinates: %s', (_, sample) => {
    expect(rules('dist/assets/a.js', sample)).toContain('coordinates');
  });

  it.each([
    'https://www.openstreetmap.org/way/999999999',
    '{"wayId":999999999}',
    '{osm_id:"999999999"}',
    '{"ways":[999999999,999999998]}',
    'from way 999999999',
    '<way id="999999999">',
    '<nd ref="999999999"/>',
    '{"type":"way","id":999999999}',
    '{"id":999999999,"type":"way"}',
    '{ref:999999999,type:"node"}',
  ])('OSM id: %s', (sample) => {
    expect(rules('roads/p.json', sample)).toContain('osm-id');
  });

  it.each([
    ['JPEG, little endian', 'public/a.jpg', jpeg(tiff(true, 2))],
    ['JPEG, big endian', 'public/a.jpg', jpeg(tiff(false, 4))],
    ['PNG eXIf', 'public/a.png', png('eXIf', tiff(true, 2))],
    ['PNG compressed XMP', 'public/a.png', png('zTXt', Buffer.concat([Buffer.from('XML:com.adobe.xmp\0\0'), deflateSync(xmp)]))],
    [
      'PNG raw profile',
      'public/a.png',
      png('zTXt', Buffer.concat([Buffer.from('Raw profile type exif\0\0'), deflateSync(`\nexif\n44\n${tiff(true, 2).toString('hex')}\n`)])),
    ],
    ['inlined base64 image', 'dist/assets/a.js', `const i="data:image/jpeg;base64,${jpeg(tiff(true, 2)).toString('base64')}"`],
    ['XMP sidecar', 'public/a.xmp', xmp],
  ])('photo location: %s', (_, name, data) => {
    expect(rules(name, data)).toContain('photo-location');
  });

  it.each([
    ['any case', 'welcome to ZORBLETON'],
    ['joined phrase', 'const quuxHarbour=1'],
    ['hyphenated phrase', 'quux-harbour.png'],
    ['escaped Malayalam', '"\\u0d15\\u0d15\\u0d15\\u0d15"'],
    ['percent-encoded space', 'https://maps.invalid/Quux%20Harbour'],
    ['HTML space entity', '<p>Quux&nbsp;Harbour</p>'],
  ])('banned word: %s', (_, sample) => {
    expect(rules('content/a.json', sample)).toContain('banned-word');
  });

  it('looks in file names and packed files', () => {
    expect(rules('public/zorbleton.txt', 'x')).toEqual(['banned-word']);
    expect(rules('dist/a.js.gz', gzipSync(`lat:${LAT}`))).toContain('coordinates');
    expect(rules('dist/a.js.br', brotliCompressSync(`lat:${LAT}`))).toEqual(['coordinates']);
  });

  it('looks in encoded file names', () => {
    expect(rules('public/quux%20harbour.txt', 'x')).toEqual(['banned-word']);
  });

  it('finds coordinates in a file name and does not print them', () => {
    const root = tree({ [`public/${LAT},${LON}.txt`]: 'x', [DEFAULT_LIST]: 'Zorbleton', 'dist/a.js': '1' });
    const { code, output } = run(root, true);
    expect(code).toBe(1);
    expect(output).toContain('coordinates');
    expect(output.split('\n').slice(1).join('\n')).not.toMatch(/48|87654|123|39321/);
  });

  it('tells how to fix a decimal pair', () => {
    expect(scan(tree({ 'src/a.ts': `[${LAT},${LON}]` }), words)[0].detail).toContain('3 decimals');
  });

  it('fails on what it cannot inspect', () => {
    expect(rules('public/roads.zip', 'PK')).toEqual(['unreadable']);
  });

  it('never prints the matched value or word', () => {
    const root = tree({ 'dist/zorbleton.js': `lat:${LAT} // Zorbleton`, [DEFAULT_LIST]: 'Zorbleton' });
    const { code, output } = run(root, true);
    expect(code).toBe(1);
    expect(output).toContain('dist/***.js:1 coordinates');
    const findings = output.split('\n').slice(1).join('\n');
    expect(findings).not.toMatch(/zorbleton|48\.87/i);
  });
});

describe('clean input passes', () => {
  it.each([
    ['road arrays', '{"x":[0,12.3456,24.69134,37.03701,49.38268],"z":[-1.25,-13.59561,-25.94122,-38.28683,-50.63244]}'],
    ['rounded local points', '{"points":[[12.345,-67.891],[23.456,-78.912]]}'],
    ['shader constants', 'vec3( 0.2126, 0.7152, 0.0722 ); mat2(1.6605, - 0.5876)'],
    ['vectors', 'new Vector3(1.5,-2.25,10.125);const flat=1.25,template=0.5,plate:12.75'],
    ['SVG path', '<svg viewBox="0 0 24 24"><path d="M12.3456 7.8912L4.5678 9.1234Z"/></svg>'],
    ['credits', 'Map data (c) OpenStreetMap contributors, https://www.openstreetmap.org/copyright'],
    ['angles and ways', 'Turn 90° on the highway. All the way, 2 nodes.'],
    ['game name', 'DriveAashan'],
  ])('%s', (_, sample) => {
    expect(rules('src/a.ts', sample)).toEqual([]);
  });

  it('passes on stripped images', () => {
    expect(rules('public/a.jpg', jpeg(tiff(true, 0)))).toEqual([]);
  });

  it('passes on three.js, plain and minified', () => {
    const files: Record<string, string> = {};
    for (const name of ['core', 'module', 'webgpu', 'tsl', 'nodes']) {
      const source = readFileSync(`node_modules/three/build/three.${name}.js`, 'utf8');
      files[`dist/${name}.js`] = source;
      files[`dist/${name}.min.js`] = minifySync(`${name}.js`, source).code;
    }
    expect(scan(tree(files), words)).toEqual([]);
  });

  it('passes a release check on a real build of the game', async () => {
    const root = tree({ [DEFAULT_LIST]: 'Zorbleton' });
    await build({ logLevel: 'silent', build: { outDir: join(root, 'dist'), emptyOutDir: true } });
    expect(run(root, true)).toMatchObject({ code: 0 });
  });
});

describe('private word list', () => {
  const clean = { 'dist/a.js': '1' };

  it('fails a release check when missing or empty, and says where it goes', () => {
    for (const files of [clean, { ...clean, [DEFAULT_LIST]: '# nothing\n' }]) {
      const { code, output } = run(tree(files), true);
      expect(code).toBe(1);
      expect(output).toContain(DEFAULT_LIST);
      expect(output).toMatch(/MISSING|empty/);
    }
  });

  it('only warns in a dev run', () => {
    const { code, output } = run(tree(clean), false);
    expect(code).toBe(0);
    expect(output).toContain('WARNING');
  });

  it('rejects a list that is not UTF-8', () => {
    const root = tree({ ...clean, [DEFAULT_LIST]: Buffer.from('\ufeffZorbleton\n', 'utf16le') });
    for (const release of [true, false]) {
      const { code, output } = run(root, release);
      expect(code).toBe(1);
      expect(output).toContain('UTF-8');
    }
  });

  it('ignores a note after a word', () => {
    const root = tree({ 'dist/a.js': 'zorbleton', [DEFAULT_LIST]: 'Zorbleton # a note' });
    expect(run(root, true).output).toContain('banned-word');
  });

  it('can be named by path', () => {
    const root = tree({ 'dist/a.js': 'zorbleton', 'elsewhere.txt': 'Zorbleton' });
    expect(run(root, true, join(root, 'elsewhere.txt')).output).toContain('banned-word');
  });

  it('release check needs a build', () => {
    expect(run(tree({ [DEFAULT_LIST]: 'Zorbleton' }), true).output).toContain('no build');
  });

  it('commits only the neutral example', () => {
    expect(readFileSync('.gitignore', 'utf8')).toContain(DEFAULT_LIST);
    expect(parseWords(readFileSync('tools/privacy/words.example.txt', 'utf8'))).toHaveLength(2);
  });
});
