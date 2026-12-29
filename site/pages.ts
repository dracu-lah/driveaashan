/** Every page of the site. The builder, the sitemap and the menus read this list. */
export const PAGES = {
  home: { slug: '', key: 'home', changed: '2026-12-28' },
  before: { slug: 'before-first-lesson/', key: 'before', changed: '2026-12-27' },
  guides: { slug: 'guides/', key: 'guides', changed: '2026-12-27' },
  guideLearner: { slug: 'guides/learners-licence/', key: 'guideLearner', changed: '2026-12-27' },
  guideClasses: { slug: 'guides/licence-classes/', key: 'guideClasses', changed: '2026-12-27' },
  guideDocuments: { slug: 'guides/documents-and-age/', key: 'guideDocuments', changed: '2026-12-27' },
  guideTest: { slug: 'guides/driving-test/', key: 'guideTest', changed: '2026-12-27' },
  guideSigns: { slug: 'guides/road-signs/', key: 'guideSigns', changed: '2026-12-28' },
  keralaLicence: { slug: 'guides/kerala/licence/', key: 'keralaLicence', changed: '2026-12-27' },
  keralaFees: { slug: 'guides/kerala/fees/', key: 'keralaFees', changed: '2026-12-27' },
  keralaTest: { slug: 'guides/kerala/driving-test/', key: 'keralaTest', changed: '2026-12-27' },
  about: { slug: 'about/', key: 'about', changed: '2026-12-28' },
  corrections: { slug: 'corrections/', key: 'corrections', changed: '2026-12-27' },
  privacy: { slug: 'privacy/', key: 'privacy', changed: '2026-12-27' },
  credits: { slug: 'credits/', key: 'credits', changed: '2026-12-27' },
} as const;

export type PageId = keyof typeof PAGES;
export const PAGE_IDS = Object.keys(PAGES) as PageId[];
/** The footer lists these; each guide is reached from the guides page. */
export const MENU_IDS: PageId[] = ['home', 'before', 'guides', 'about', 'corrections', 'privacy', 'credits'];
