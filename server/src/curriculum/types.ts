/** Audited, versioned university requirements. Recommended plans never create prerequisites. */
export type Campus = "central" | "regional";
export type CurriculumCategory = "GE" | "CORE" | "PROFESSIONAL" | "MAJOR_REQ" | "MAJOR_ELEC" | "MINOR" | "FACULTY_ELEC" | "FREE" | "NON_CREDIT";
export type Source = { url: string; pages: number[]; note?: string };
export type CourseDefinition = { code: string; name_th: string; name_en: string | null; credits: number; source?: Source; /** Offering metadata alone does not establish eligibility for open degree pools. */ catalogueOnly?: boolean };
export type CourseFilter = { prefixes?: string[]; minLevel?: number; maxLevel?: number; exclude?: string[]; campus?: Campus; credits?: number[] };
export type Requirement = {
  id: string;
  name_th: string;
  name_en: string;
  category: CurriculumCategory;
  /** Minimum credits; zero-credit compulsory work is still required. */
  credits: number;
  kind: "required" | "pool" | "all" | "select" | "minor";
  codes?: string[];
  filter?: CourseFilter;
  minCourses?: number;
  maxCourses?: number;
  /** Explicit upper limit, where the source sets one. */
  maxCredits?: number;
  children?: Requirement[];
  /** One option, selected by the student. No silent selection of a minor/language. */
  options?: { id: string; name_th: string; name_en: string; requirements: Requirement[] }[];
  /** For a minor, draw from the shared source-defined minor registry. */
  allowedMinorIds?: string[];
  excludedMinorIds?: string[];
  source?: Source;
};
export type RuleExpression = { course: string } | { all: RuleExpression[] } | { any: RuleExpression[] } | { earnedCredits: number }
  | { concurrent: RuleExpression }
  | { atLeast: { count: number; of: RuleExpression[] } }
  | { registeredCredits: { credits: number; codes?: string[]; prefixes?: string[] } }
  | { curriculumCompleteExcept: string[] }
  | { approval: { id: string; name_th: string; name_en: string } };
export type CourseRule = {
  code: string;
  /** Applies only while this resolved requirement id (or an id/... leaf) is selected. */
  whenRequirement?: string;
  /** Unresolved source conflict: never an automatic suggestion or a self-confirmed waiver. */
  blockedReason?: { th: string; en: string };
  prerequisite?: RuleExpression;
  corequisite?: RuleExpression;
  /** Named faculty/placement approval the student must confirm; never inferred. */
  consent?: { id: string; name_th: string; name_en: string };
  /** Prerequisite credits within an explicit subject pool, separate from total earned credits. */
  subjectCredits?: { codes?: string[]; prefixes?: string[]; credits: number };
  offeredTerms?: ("1" | "2" | "S")[];
  /** Mandatory automatic-plan season; does not prohibit published manual registration. */
  plannedTerms?: ("1" | "2" | "S")[];
  finalTermOnly?: boolean;
  source?: Source;
};
export type PlanEntry = { year: number; semester: "1" | "2" | "S"; code?: string; requirementId?: string; credits?: number };
export type CurriculumTrack = {
  id: string; name_th: string; name_en: string;
  requirements: Requirement[];
  rules: CourseRule[];
  plan: PlanEntry[];
  notes?: { th: string; en: string }[];
};
export type CurriculumProgram = {
  id: string; facultyId: string; facultyName_th: string; facultyName_en: string;
  name_th: string; name_en: string; degree: string; campus: Campus; totalCredits: number;
  cohort: { entryFrom: number; entryTo?: number; entryFromTerm?: '1'|'2'|'S'; entryToTerm?: '1'|'2'|'S'; curriculumYear?: number; note?: string };
  sources: Source[];
  tracks: CurriculumTrack[];
  /** Verified historical definitions, selected by the student's actual entry year. */
  cohortVariants?: Omit<CurriculumProgram, 'cohortVariants'>[];
  /** Historical minor rules replace the corresponding current registry entries. */
  minorOverrides?: MinorDefinition[];
  globalRuleOverrides?: CourseRule[];
  /** Course metadata explicitly changed between curriculum revisions, never a global rewrite. */
  courseOverrides?: CourseDefinition[];
};
export type MinorDefinition = {
  cohortVariants?: { cohort: { entryFrom: number; entryTo?: number }; definition: Omit<MinorDefinition, 'cohortVariants'> }[];
  id: string; name_th: string; name_en: string; facultyId: string;
  campuses: Campus[]; requirements: Requirement[];
  rules?: CourseRule[];
  /** Same-field courses eligible to top up a smaller minor to the home degree's floor. */
  topUp?: { codes?: string[]; filter?: CourseFilter };
  excludedProgramIds?: string[];
  allowedFacultyIds?: string[];
  excludedFacultyIds?: string[];
  /** Explicit faculty rule replacing minor courses already compulsory in the home major. */
  overlapSubstitution?: { codes?: string[]; filter?: CourseFilter };
  homeMajorOverrides?: { allCompulsoryCodes: string[]; requirements: Requirement[] }[];
  /** Course metadata enabled only when this minor is selected (never widens unrelated degrees). */
  courseOverrides?: CourseDefinition[];
  source: Source;
};
export type CurriculumBundle = { programmes: CurriculumProgram[]; courses: CourseDefinition[]; minors?: MinorDefinition[]; globalRules?: CourseRule[] };
