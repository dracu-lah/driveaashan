/**
 * Text rules. Findings carry a position and a rule name, never the matched
 * value, so that the report itself cannot leak a location into a log.
 */

export type Rule = 'coordinates' | 'osm-id' | 'photo-location' | 'banned-word';

interface Hit {
  rule: Rule;
  index: number;
  detail: string;
}

export interface Word {
  /** Line in the private list, used instead of the word in reports. */
  line: number;
  pattern: RegExp;
}

// The integer part may be missing (`-.498`), or a matrix would look like a pair.
const NUMBER = String.raw`[-+]?(?<![\d.])(?:\d{1,3})?\.\d+(?!\d|\.\d)`;
/** Between the two halves of a pair: comma, space, slash or `|`, maybe quoted. */
const SEPARATOR = String.raw`["']?(?:\s*[,;/|]\s*|\s+)["']?`;
const NUMBER_RUN = new RegExp(`${NUMBER}(?:${SEPARATOR}(?:${NUMBER}|[-+]?\\d+(?![\\d.])))*`, 'g');
/**
 * SVG geometry is full of precise number pairs that are not places. Only the
 * attributes of real SVG tags count: a variable called `d` or `points` does not.
 */
const SVG_TAG = /<(?:svg|path|polyline|polygon|g|symbol|use|rect|circle|ellipse|line|marker|pattern|text|clipPath|mask|linearGradient|radialGradient)\s[^<>]*>/g;
const SVG_GEOMETRY = /(?<![\w-])(?:d|points|viewBox|transform|gradientTransform)\s*=\s*\\?(["'])[^"'<>]*?\\?\1/g;

/** `x` with `y` or `z` as neighbouring object fields, the way raw degrees get stored. */
const AXIS = (name: string) => String.raw`${name}\\?["']?\s*[:=]\s*\\?["']?([-+]?\d{0,3}\.?\d+)\\?["']?`;
const XY_FIELDS = new RegExp(
  String.raw`(?<![\w$])${AXIS('x')}\s*,\s*\\?["']?(?:${AXIS('y')}\s*,\s*\\?["']?)?${AXIS('[yz]')}`,
  'g',
);

const KEY = /(?<![\w$])([A-Za-z_$][\w$-]*)(\\?["']?\s*(?:[:=]|>)\s*\\?["'[\s]*)([-+]?\d{1,3}\.\d{2,})/g;
const GEO_WORDS = new Set(
  ['lat', 'lats', 'lon', 'lons', 'lng', 'lngs', 'latitude', 'longitude', 'minlat', 'maxlat', 'minlon', 'maxlon'],
);

const TEXT_RULES: [Rule, string, RegExp][] = [
  ['coordinates', 'named coordinate field', /(?<![a-z])(?:coordinates|coords|latlng|lnglat|latlon|lonlat|geo|point|linestring)\\?["']?\s*[:=(>]?\s*[[(\s"']*[-+]?\d{1,3}\.\d{3,}/gi],
  ['coordinates', 'degrees and minutes', /\d{1,3}\s*(?:°|º|&deg;|\sdeg\s)\s*\d{1,2}(?:\.\d+)?\s*(?:'|′|’|\\'|&prime;|\smin\s)/g],
  ['coordinates', 'degrees with compass letter', /\d{1,3}\.\d{3,}\s*(?:°|º|&deg;)\s*[NSEW](?![a-z])/g],
  ['coordinates', 'ISO 6709 position', /[-+]\d{2}\.\d{3,}[-+]\d{3}\.\d{3,}/g],
  ['osm-id', 'OSM element reference', /(?<![a-z])(?:ways?|nodes?|relations?)\\?["']?\s*[/#:=(]\s*[[\s"']*\d{6,}/gi],
  ['osm-id', 'OSM element reference', /(?<![a-z])(?:way|node|relation)\s+(?:id\s*)?\d{7,}/gi],
  ['osm-id', 'OSM id field', /(?:osm[\w-]{0,12}|way[_-]?ids?)\\?["']?\s*[:=]\s*[[\s"']*\d{5,}/gi],
  ['osm-id', 'OSM XML element', /<(?:way|node|relation|nd|member)\s[^<>]*?\b(?:id|ref)\s*=\s*["']\d+/g],
  ['osm-id', 'Overpass element', /["']?type["']?\s*:\s*["'](?:way|node|relation)["']\s*,\s*["']?(?:id|ref)["']?\s*:\s*\d+/g],
  ['osm-id', 'Overpass element', /(?<![a-z])(?:id|ref)\\?["']?\s*:\s*\d+\s*,\s*\\?["']?type\\?["']?\s*:\s*\\?["'](?:way|node|relation)\\?["']/g],
  ['photo-location', 'XMP or EXIF GPS field', /GPS(?:Dest)?(?:Latitude|Longitude|Position|Coordinates)(?!Ref)(?:\s*=\s*["']|\s*>|["']?\s*:)\s*["']?[-+]?\d/g],
  ['photo-location', 'video location tag', /com\.apple\.quicktime\.location|©xyz/g],
];

function decodePercent(run: string): string {
  try {
    // Control characters would move line numbers.
    return decodeURIComponent(run).replace(/\p{Cc}/gu, ' ');
  } catch {
    return run;
  }
}

/** Undo the escapes of minifiers, JSON writers, URLs and HTML. */
export function unescapeText(text: string): string {
  return text
    .replace(/\\[nrt]/g, '  ')
    .replace(/(?:%[0-9a-fA-F]{2})+/g, decodePercent)
    .replace(/&(?:nbsp|#160|#32|#x20|#xa0);/gi, ' ')
    .replace(/\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})/g, (_, u, x) => String.fromCharCode(parseInt(u ?? x, 16)))
    .normalize('NFC');
}

export function wordPattern(word: string): RegExp {
  const parts = word.normalize('NFC').split(/[\s_-]+/).filter(Boolean);
  return new RegExp(parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s_-]*'), 'giu');
}

/** Two adjacent precise numbers, alone or with one more value, that fit latitude and longitude. */
function isPair(a: string, b: string): boolean {
  const precise = (n: string) => (n.split('.')[1]?.length ?? 0) >= 4;
  const x = Math.abs(Number(a));
  const y = Math.abs(Number(b));
  // Values under 1 are colour and matrix constants far more often than places.
  return precise(a) && precise(b) && x >= 1 && y >= 1 && Math.min(x, y) <= 90 && Math.max(x, y) <= 180;
}

/** Degrees with 4 or more decimals. */
function isDegrees(n: string): boolean {
  const v = Math.abs(Number(n));
  return (n.split('.')[1]?.length ?? 0) >= 4 && v >= 1 && v <= 180;
}

/**
 * A longer list in which every second value stays close together: one column of
 * latitudes or longitudes, or a flat lat, lon, lat, lon track.
 */
function isTrack(numbers: string[]): boolean {
  if (numbers.length < 4 || !numbers.every(isDegrees)) return false;
  return numbers.every((n, i) => Math.abs(Number(n) - Number(numbers[i % 2])) < 1);
}

const DECIMALS = 'numbers with 4 or more decimals; round local metres to 3 decimals';

function pairHits(text: string): Hit[] {
  const hits: Hit[] = [];
  // Blank out SVG geometry but keep the length, so positions stay right.
  const plain = text.replace(SVG_TAG, (tag) => tag.replace(SVG_GEOMETRY, (m) => m.replace(/[^\n]/g, '_')));
  for (const run of plain.matchAll(NUMBER_RUN)) {
    const values = run[0].match(/[-+]?(?:\d+(?:\.\d+)?|\.\d+)/g) ?? [];
    const short = values.length <= 3 && values.some((n, i) => i > 0 && isPair(values[i - 1], n));
    if (short || isTrack(values)) hits.push({ rule: 'coordinates', index: run.index, detail: DECIMALS });
  }
  for (const match of plain.matchAll(XY_FIELDS)) {
    if (isPair(match[1], match[3])) hits.push({ rule: 'coordinates', index: match.index, detail: DECIMALS });
  }
  return hits;
}

function keyHits(text: string): Hit[] {
  const hits: Hit[] = [];
  for (const match of text.matchAll(KEY)) {
    const words = match[1].replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().split(/[\s_$-]+/);
    if (!words.some((w) => GEO_WORDS.has(w)) || Math.abs(Number(match[3])) > 180) continue;
    hits.push({ rule: 'coordinates', index: match.index, detail: 'latitude or longitude field' });
  }
  return hits;
}

export function textHits(text: string, words: Word[]): Hit[] {
  const hits = [...pairHits(text), ...keyHits(text)];
  for (const [rule, detail, pattern] of TEXT_RULES) {
    for (const match of text.matchAll(pattern)) hits.push({ rule, index: match.index, detail });
  }
  for (const word of words) {
    for (const match of text.matchAll(word.pattern)) {
      hits.push({ rule: 'banned-word', index: match.index, detail: `private list line ${word.line}` });
    }
  }
  return hits;
}
