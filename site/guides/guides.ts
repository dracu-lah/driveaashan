/**
 * What each guide says: the key of every fact's words (site/text/) and the
 * sources it rests on. A fact marked `open` is one the sources do not settle.
 */
import type { PageId } from '../pages.ts';
import type { SourceId } from './sources.ts';

export interface Fact {
  key: string;
  from: SourceId[];
  open?: true;
}

export interface Section {
  title: string;
  /** Two columns: the fact's words, then its `.v` words. */
  table?: true;
  facts: Fact[];
}

export interface Guide {
  sections: Section[];
  /** Offer the game, with this line about what it does and does not practise. */
  play?: string;
  related: PageId[];
}

const fact = (key: string, ...from: SourceId[]): Fact => ({ key: `g.${key}`, from });
const open = (key: string, ...from: SourceId[]): Fact => ({ ...fact(key, ...from), open: true });
const section = (title: string, ...facts: Fact[]): Section => ({ title: `g.h.${title}`, facts });
const table = (title: string, ...facts: Fact[]): Section => ({ ...section(title, ...facts), table: true });

export const GUIDES = {
  guideLearner: {
    sections: [
      section('apply', fact('learn.age', 'act4', 'act7'), fact('learn.age_transport', 'act4'), fact('learn.where', 'act8')),
      section('learner', fact('learn.test', 'rule11'), fact('learn.valid', 'act14')),
      section('on_road', fact('learn.instructor', 'rule3'), fact('learn.plate', 'rule3'), fact('learn.pillion', 'rule3')),
      section(
        'test',
        fact('learn.wait', 'rule15'),
        fact('learn.vehicle', 'act9'),
        fact('learn.school', 'act9'),
        fact('learn.again', 'act9'),
      ),
      section('online', fact('learn.sarathi', 'sarathi')),
    ],
    play: 'g.play.learner',
    related: ['guideDocuments', 'guideTest', 'keralaLicence', 'before'],
  },
  guideClasses: {
    sections: [
      section('in_law', fact('class.list', 'act10')),
      table(
        'by_vehicle',
        fact('class.scooter', 'act10'),
        fact('class.motorcycle', 'act10', 'act9'),
        fact('class.car', 'act2', 'act10'),
        fact('class.small', 'act2'),
        fact('class.auto', 'act10'),
        fact('class.bus', 'act10', 'act2'),
        fact('class.lorry', 'act10', 'act2'),
      ),
      section(
        'transport',
        fact('class.heavy', 'act2'),
        fact('class.first', 'act4', 'act7'),
        fact('class.years', 'act14'),
        open('class.badge', 'act2'),
        open('class.auto_year', 'act7', 'mvdFaq'),
      ),
    ],
    play: 'g.play.classes',
    related: ['guideLearner', 'guideDocuments'],
  },
  guideDocuments: {
    sections: [
      table('age', fact('doc.age16', 'act4', 'act7'), fact('doc.age18', 'act4'), fact('doc.age20', 'act4')),
      section(
        'to_apply',
        fact('doc.form', 'rule10'),
        fact('doc.proof', 'rule4'),
        fact('doc.medical', 'act8', 'rule5'),
        open('doc.school_class', 'act9', 'mvdFaq'),
      ),
      section(
        'carry',
        fact('doc.private', 'reg38'),
        fact('doc.transport', 'reg38'),
        fact('doc.show', 'act130'),
        fact('doc.registered', 'act39', 'act146'),
        fact('doc.helmet', 'act129'),
        fact('doc.phone', 'reg37'),
      ),
      table(
        'validity',
        fact('doc.valid_learner', 'act14'),
        fact('doc.valid_30', 'act14'),
        fact('doc.valid_49', 'act14'),
        fact('doc.valid_54', 'act14'),
        fact('doc.valid_55', 'act14'),
      ),
      section('expiry', fact('doc.grace', 'act14'), fact('doc.late', 'act15')),
    ],
    related: ['guideLearner', 'guideClasses', 'keralaLicence'],
  },
  guideTest: {
    sections: [
      section('when', fact('learn.wait', 'rule15'), fact('learn.vehicle', 'act9'), fact('learn.again', 'act9')),
      section(
        'show',
        fact('test.start', 'rule15'),
        fact('test.gears', 'rule15'),
        fact('test.hill', 'rule15'),
        fact('test.signals', 'rule15'),
        fact('test.reverse', 'rule15'),
        fact('test.signs', 'rule15'),
        fact('test.left', 'rule15'),
      ),
      section('states', fact('test.who', 'rule15'), fact('test.find', 'sarathi')),
    ],
    play: 'g.play.test',
    related: ['keralaTest', 'guideLearner', 'guideSigns'],
  },
  guideSigns: {
    sections: [
      section('shapes', fact('sign.warn', 'signDesign', 'mvdSigns'), fact('sign.order', 'act119', 'mvdSigns'), fact('sign.obey', 'act119')),
      table('in_game', fact('sign.curve', 'signCurve'), fact('sign.school', 'signSchool'), fact('sign.hump', 'signHump')),
    ],
    play: 'g.play.signs',
    related: ['guideTest', 'before'],
  },
  keralaLicence: {
    sections: [
      section('forms', fact('kl.form1', 'mvdForms'), fact('kl.form2', 'mvdForms'), open('kl.medical50', 'mvdForms', 'rule5')),
      section('learner', fact('kl.test', 'mvdLearner'), fact('kl.valid', 'mvdLearner'), open('kl.refee', 'mvdLearner', 'mvdFees')),
      section('office', fact('kl.office', 'mvdOffices')),
    ],
    related: ['keralaFees', 'keralaTest', 'guideLearner'],
  },
  keralaFees: {
    sections: [
      table(
        'new_licence',
        fact('fee.issue', 'mvdFees'),
        fact('fee.learner_test', 'mvdFees'),
        fact('fee.driving_test', 'mvdFees'),
        fact('fee.card', 'mvdFees'),
        fact('fee.licence', 'mvdFees'),
        fact('fee.total', 'mvdFees'),
      ),
      section('charge', open('fee.service', 'mvdFees')),
      table('repeat', fact('fee.redriving', 'mvdFees')),
      section('repeat_learner', open('kl.refee', 'mvdLearner', 'mvdFees')),
      table('add', fact('fee.add', 'mvdFees')),
      section('left_out', open('fee.renewal', 'mvdFees', 'act15')),
    ],
    related: ['keralaLicence', 'keralaTest'],
  },
  keralaTest: {
    sections: [
      section('when', fact('kt.wait', 'mvdTest'), fact('kt.bring', 'mvdTest')),
      section('parts', fact('kt.ground', 'mvdTest'), fact('kt.road', 'mvdTest'), fact('kt.after', 'mvdTest')),
      section('today', open('kt.today', 'mvdTest', 'mvdOffices')),
    ],
    play: 'g.play.test',
    related: ['guideTest', 'keralaLicence', 'keralaFees'],
  },
} satisfies Partial<Record<PageId, Guide>>;

export type GuideId = keyof typeof GUIDES;
export const GUIDE_IDS = Object.keys(GUIDES) as GuideId[];
