export type CppStandardFilter =
  | 'all'
  | 'cxx98'
  | 'cxx11'
  | 'cxx14'
  | 'cxx17'
  | 'cxx20'
  | 'cxx23'
  | 'cxx26';

export interface SearchEntry {
  /** Canonical slug, e.g. "cpp/container/vector" */
  s: string;
  /** Display title */
  t: string;
  /** Track: cpp | c | meta */
  l: 'cpp' | 'c' | 'meta';
  /** Domain category */
  c: string;
  /** Defining header, e.g. "<vector>" */
  h?: string;
  /** Earliest introduced standard badge */
  v?: string;
  /** Short Chinese summary */
  d?: string;
  /** Asset path relative to /data/pages/ */
  p: string;
}

export interface NavMenuItem {
  label: string;
  slug: string;
  since?: string;
  until?: string;
}

export interface NavMenuSection {
  heading?: string;
  items: NavMenuItem[];
}

export interface NavMenu {
  id: string;
  title: string;
  sections: NavMenuSection[];
}

export interface DocHeading {
  id: string;
  text: string;
  level: 2 | 3 | 4;
}

export interface DocBreadcrumb {
  label: string;
  slug?: string;
  menuId?: string;
}

export interface DocPage {
  slug: string;
  title: string;
  lang: 'cpp' | 'c' | 'meta';
  category: string;
  header?: string;
  standards: string[];
  breadcrumbs: DocBreadcrumb[];
  activeMenuId?: string;
  headings: DocHeading[];
  html: string;
  sourceUrl: string;
  prev?: { label: string; slug: string };
  next?: { label: string; slug: string };
}

export interface StandardGrowthPoint {
  standard: string;
  year: number;
  coreFeatures: number;
  libFeatures: number;
  docPages: number;
  headersAdded: number;
}

export interface CompilerScore {
  compiler: string;
  supported: number;
  partial: number;
  total: number;
  pct: number;
}

export interface CompilerFeatureRow {
  standard: string;
  kind: 'core' | 'lib';
  name: string;
  docSlug?: string;
  paper?: string;
  paperUrl?: string;
  gcc: string;
  clang: string;
  msvc: string;
  appleClang: string;
}

export interface DomainStat {
  id: string;
  label: string;
  enLabel: string;
  pages: number;
  color: string;
  slug: string;
}

export interface AnalyticsData {
  generatedAt: string;
  archiveDate: string;
  totals: {
    totalPages: number;
    cppPages: number;
    cPages: number;
    headersCount: number;
    glossaryTerms: number;
    totalFeaturesTracked: number;
  };
  standardGrowth: StandardGrowthPoint[];
  compilerSupportByStandard: Record<
    string,
    {
      coreTotal: number;
      libTotal: number;
      compilers: CompilerScore[];
    }
  >;
  domains: DomainStat[];
  corpusBreakdown: {
    id: string;
    label: string;
    count: number;
    pct: number;
  }[];
  featuredProposals: CompilerFeatureRow[];
}

export interface GlossaryTerm {
  en: string;
  zh: string;
  explanation: string;
  usage?: string;
  reference?: string;
  links?: { label: string; slug: string }[];
}

export interface HeaderEntry {
  name: string;
  slug: string;
  lang: 'cpp' | 'c';
  group: string;
  since?: string;
  deprecated?: string;
  description: string;
}
