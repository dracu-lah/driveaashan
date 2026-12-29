/**
 * Government pages and documents the guides quote. `checked` moves only after
 * someone has opened the source again.
 */
export interface Source {
  /** In English in both languages: it is the name of a document. */
  name: string;
  url: string;
  checked: string;
  /** A copy without the later amendments; its guides say so. */
  old?: true;
}

/** The Act as India Code holds it, "as on the 15th August, 2026". */
const ACT = 'https://indiacode.gov.in/handle/123456789/619305';
/** India Code's copy of the Rules. It does not carry the later amendments. */
const RULES = 'https://indiacode.gov.in/handle/123456789/495887';
const REGULATIONS = 'https://indiacode.gov.in/handle/123456789/506849';
const MVD = 'https://mvd.kerala.gov.in/en/';

const source = (name: string, url: string): Source => ({ name, url, checked: '2026-12-27' });
const act = (where: string) => source(`Motor Vehicles Act 1988, ${where}`, ACT);
const rules = (where: string): Source => ({ ...source(`Central Motor Vehicles Rules 1989, ${where} (older copy)`, RULES), old: true });
const regulations = (where: string) => source(`Motor Vehicles (Driving) Regulations 2017, ${where}`, REGULATIONS);

export const SOURCES = {
  act2: act('section 2'),
  act4: act('section 4'),
  act7: act('section 7'),
  act8: act('section 8'),
  act9: act('section 9'),
  act10: act('section 10'),
  act14: act('section 14'),
  act15: act('section 15'),
  act39: act('section 39'),
  act119: act('section 119'),
  act129: act('section 129'),
  act130: act('section 130'),
  act146: act('section 146'),
  signDesign: act('First Schedule, sign C1, page 139'),
  signCurve: act('First Schedule, sign C2, page 139'),
  signSchool: act('First Schedule, sign C17, page 147'),
  signHump: act('First Schedule, sign C32, page 157'),
  rule3: rules('rule 3'),
  rule4: rules('rule 4'),
  rule5: rules('rule 5'),
  rule10: rules('rule 10'),
  rule11: rules('rule 11'),
  rule15: rules('rule 15'),
  reg37: regulations('regulation 37'),
  reg38: regulations('regulation 38'),
  sarathi: source('Sarathi portal, list of states', 'https://sarathi.parivahan.gov.in/sarathiservice/stateSelection.do'),
  mvdFaq: source('Kerala MVD, frequently asked questions', `${MVD}node/83`),
  mvdForms: source('Kerala MVD, forms and documents', `${MVD}node/84`),
  mvdTest: source('Kerala MVD, driving test', `${MVD}node/85`),
  mvdLearner: source('Kerala MVD, learner’s licence', `${MVD}node/86`),
  mvdFees: source('Kerala MVD, fees', `${MVD}fees-0`),
  mvdSigns: source('Kerala MVD, traffic signs', `${MVD}traffic-signs`),
  mvdOffices: source('Kerala MVD, office directory', `${MVD}directory`),
} satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;
