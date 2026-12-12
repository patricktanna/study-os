import type { Lang } from '../i18n.tsx';

export type StatsCopy = {
  eyebrow: string;
  title: string;
  subtitle: string;
  filtersAria: string;
  dateRange: string;
  chooseDateRange: string;
  quickRangesAria: string;
  last24h: string;
  today: string;
  last7d: string;
  last30d: string;
  last90d: string;
  startDate: string;
  endDate: string;
  calendarSuffix: string;
  prevMonth: string;
  nextMonth: string;
  weekdays: readonly string[];
  popoverFooter: string;
  done: string;
  timeInterval: string;
  intervals: Record<'hourly' | 'daily' | 'weekly' | 'monthly', string>;
  major: string;
  course: string;
  appFeature: string;
  all: string;
  clear: string;
  refresh: string;
  signInRequired: string;
  ownerOnly: string;
  couldNotLoad: string;
  signInToApp: string;
  thenReturnStats: string;
  loadingStats: string;
  notCollected: string;
  // Tabs & new insight sections
  tabsAria: string;
  tabUserStats: string;
  tabSupport: string;
  tabSitePerf: string;
  tabSystem: string;
  // Customer Support tab
  supportTitle: string;
  supportDesc: string;
  supportScopeRange: string;
  supportScopeAllTime: string;
  supportEmpty: string;
  supportContactCount: string;
  supportContactNote: (followUp: string, open: string, inbound: string, replies: string) => string;
  supportResolutionRate: string;
  supportResolutionNote: (resolved: string, total: string, handled: string, singleTurn: string) => string;
  supportAvgResolution: string;
  supportAvgResolutionNote: (median: string, turns: string, sla5m: string) => string;
  supportAvgFirstReply: string;
  supportAvgFirstReplyNote: (median: string, sla1m: string) => string;
  supportEscalations: string;
  supportEscalationsAllClear: string;
  supportEscalationsNote: (followUp: string, staleOpen: string, review: string) => string;
  supportDeployments: string;
  supportDeploymentsNote: (done: string, queued: string, review: string, avgDeploy: string) => string;
  supportDeploymentsEmpty: string;
  supportVolumeChartTitle: string;
  supportVolumeChartNote: (inbound: string, turns: string) => string;
  supportSpeedChartTitle: string;
  supportSpeedChartNote: (firstReply: string, resTime: string) => string;
  supportStatusTitle: string;
  supportStatusDesc: string;
  supportStatusContacts: string;
  supportStatusResolved: string;
  supportStatusReplied: string;
  supportStatusOpen: string;
  supportFcrFooter: (singleTurn: string, multiTurn: string) => string;
  supportSpeedDistTitle: string;
  supportSpeedDistDesc: string;
  supportSpeedBuckets: { under1m: string; m1to5: string; m5to15: string; m15to60: string; over60m: string };
  supportSpeedFooter: (under1m: string, under5m: string) => string;
  supportPeakHoursTitle: string;
  supportPeakHoursDesc: string;
  supportPeakHoursHover: string;
  supportPeakHoursSummary: (peakHour: string, peakCount: string) => string;
  supportHourDetail: (hourLabel: string, count: string, pct: string) => string;
  supportQualityTitle: string;
  supportQualityDesc: string;
  supportMsgMixHeading: string;
  supportMsgTypes: { text: string; image: string; sticker: string; video: string; other: string };
  supportSignalsHeading: string;
  supportSignalSingleTurn: string;
  supportSignalMultiTurn: string;
  supportSignalMsgsPerContact: string;
  supportSignalAutoAck: string;
  supportSignalDeployShare: string;
  supportDeployKindsHeading: string;
  supportDeployKindLabels: Record<string, string>;
  supportSeriesTable: string;
  supportColContacts: string;
  supportColInbound: string;
  supportColTurns: string;
  supportColFirstReply: string;
  supportColResolution: string;
  requestsLatencyTitle: string;
  requestsLatencyNote: (lat: string, clientErrs: string) => string;
  kpiHoverHint: string;
  majorsTitle: string;
  majorsDesc: string;
  majorsViewTop: string;
  majorsViewFaculty: string;
  majorsViewCampus: string;
  majorsOther: (n: number) => string;
  majorsOtherSub: string;
  majorsUnsetFooter: (unset: string, total: string) => string;
  majorsViewAll: (n: number) => string;
  majorsColMajor: string;
  majorsColFaculty: string;
  majorsColCampus: string;
  majorsColUsers: string;
  campusCentral: string;
  campusRegional: string;
  campusCentralFull: string;
  campusRegionalFull: string;
  campusUnset: string;
  majorsCountLabel: (n: number) => string;
  adoptionTitle: string;
  adoptionDesc: string;
  adoptionSteps: {
    total: string;
    onboarded: string;
    courses: string;
    passed: string;
    retakes: string;
    studyPlan: string;
    calendar: string;
    push: string;
    etesting: string;
  };
  cohortsTitle: string;
  cohortsDesc: string;
  cohortPrefix: string;
  cohortUnset: string;
  platformsTitle: string;
  platformsDesc: string;
  platformsRange: string;
  platformsAllTime: string;
  platformsSignIns: string;
  platformsIosApp: string;
  platformsIosAppSub: (google: string, apple: string) => string;
  platformsIosWeb: string;
  platformsAndroidApp: string;
  platformsAndroidWeb: string;
  platformsDesktop: string;
  platformsLinkedFooter: (apple: string, google: string, total: string) => string;
  platformsEmpty: string;
  platformsTrendTitle: string;
  platformsTrendDesc: string;
  platformsModeShare: string;
  platformsModeVolume: string;
  platformsTrendHover: string;
  platformsDailyTable: string;
  platformsColDate: string;
  platformsColTotal: string;
  topCoursesTitle: string;
  topCoursesDesc: string;
  topCoursesAll: string;
  topCoursesMissing: string;
  topCoursesStudents: string;
  topCoursesSummaries: string;
  topCoursesQuizzes: string;
  topCoursesEmpty: string;
  missingBadge: string;
  viewExactUserSeries: string;
  totalAccountsCol: string;
  active24hCol: string;
  signupsCol: string;
  loggedInCol: string;
  // Top account & adoption cards
  totalAccounts: string;
  onboardedNote: (n: string, pct: string) => string;
  newSignupsRange: string;
  newLast24hNote: (n: string) => string;
  loggedInUsersTitle: string;
  activeSessionsNote: (n: string) => string;
  dauMauTitle: string;
  dauMauNote: (ratio: string, sessions: string) => string;
  newSignupsSubNote: (n24: string, courses: string) => string;
  pickedCoursesTitle: string;
  ofAllAccountsNote: (pct: string) => string;
  studyPlanCalTitle: string;
  studyPlanCalNote: (sp: string, cal: string) => string;
  // Top KPI cards
  signedInVisitors: string;
  accountsLastSignedInNote: (n: string) => string;
  estimatedVisitorsNote: string;
  aiCallsTitle: string;
  tokensNote: (inp: string, out: string) => string;
  estApiCost: string;
  estApiCostNote: string;
  serverErrorRate: string;
  serverErrorRateNote: (errs: string, reqs: string) => string;
  // Cloudflare section
  cfTitle: string;
  cfDesc: string;
  metric: string;
  cfLoading: string;
  cfLoadFailed: string;
  cfNo5xx: string;
  cfEdgeUniques: string;
  cfEdgeUniquesNote: string;
  cfTotalRequests: string;
  cfTotalRequestsNote: (cachePct: string, pageViews: string) => string;
  cfBandwidth: string;
  cfBandwidthNote: (s2xx: string, s3xx: string) => string;
  cfErrors: string;
  cfChartHover: string;
  cfStatusBreakdown: (codes: number) => string;
  httpStatus: string;
  requests: string;
  share: string;
  cfViewExact: string;
  periodBkk: string;
  uniqueIps: string;
  pageViews: string;
  cached: string;
  bandwidth: string;
  // Privacy notice
  collectionOffNotice: string;
  // Server health
  sysAria: string;
  sysTitle: string;
  sysStatus: Record<'healthy' | 'degraded' | 'critical', string>;
  sysSubtitleDefault: string;
  sysSubtitle: (host: string, plat: string, arch: string, nodeVer: string, nodeUp: string, hostUp: string) => string;
  autoRefreshOn: string;
  autoRefreshOff: string;
  checkNow: string;
  sysLoading: string;
  sysLoadFailed: string;
  since: string;
  sysNodeCpu: string;
  sysEventLoopNote: (p50: number, p95: number, max: number) => string;
  sysHostCpu: string;
  sysHostCpuNote: (cores: number, l1: number, l5: number, l15: number) => string;
  sysMemory: string;
  sysMemoryNote: (used: string, total: string, avail: string, rss: string) => string;
  sysStorage: string;
  sysStorageNote: (avail: string, total: string, db: string, backups: string, logs: string, purgeable?: string) => string;
  sysLast15m: (reqs15: string, reqs1: string, p50: number, p95: number, err5: string, slow: string) => string;
  sysWatchdog: (status: string, time: string) => string;
  trend: string;
  bkk: string;
  minutesRecorded: (n: number) => string;
  sysSnapshotHover: string;
  sysSnapshotDetail: (label: string, cpu: number, lag: number, ram: number, rpm: number, p95: number) => string;
  slowestRoutesSummary: (n: number) => string;
  route: string;
  avg: string;
  max: string;
  server5xxSummary: (live: number, log: number) => string;
  no5xxRecorded: string;
  status: string;
  code: string;
  latency: string;
  timeBkk: string;
  loggedErrorCol: string;
  fileCol: string;
  recentAlertsSummary: (n: number) => string;
  alertCol: string;
  severityCol: string;
  startedCol: string;
  resolvedCol: string;
  activeLabel: string;
  // Over time
  overTime: string;
  noMeasuredData: string;
  chartHover: string;
  viewExactSeries: string;
  // Zero-result searches
  zeroSearchTitle: string;
  zeroSearchDesc: string;
  searchBox: string;
  allSearchBoxes: string;
  searchedTerm: string;
  affectedEst: string;
  searchesCol: string;
  lastSeenBkk: string;
  noZeroSearches: string;
  collectionOffShort: string;
  // Missing data
  missingDataTitle: string;
  missingDataDesc: string;
  gapType: string;
  allGapTypes: string;
  missingDataCol: string;
  hitsCol: string;
  noMissingData: string;
  // Error hotspots
  errorHotspotsTitle: string;
  errorHotspotsDescPre: string;
  errorHotspotsDescMid: string;
  errorHotspotsDescPost: string;
  severityFilter: string;
  all4xx5xx: string;
  only5xx: string;
  only4xx: string;
  errorCodeCol: string;
  featureCol: string;
  countCol: string;
  noErrors: string;
  // Client crashes
  crashesTitle: string;
  crashesDescPre: string;
  crashesDescMid: string;
  platform: string;
  allPlatforms: string;
  errorCol: string;
  kindCol: string;
  screenCol: string;
  locationCol: string;
  noCrashes: string;
  // Breakdown
  breakdownTitle: string;
  groupBy: string;
  breakdownNote: string;
  // Metric table
  visitorsCol: string;
  errors5xxCol: string;
  errorRateCol: string;
  aiCallsCol: string;
  inputTokensCol: string;
  outputTokensCol: string;
  estUsdCol: string;
  plusUnpriced: string;
  noRecordsMatch: string;
  // Notes
  notesTitle: string;
  note1: string;
  note2: (clientErrors: string, latency: string) => string;
  notAvailable: string;
  note3: string;
  note4: string;
  note5Pre: string;
  note5Link: string;
  note5Mid: (checked: string, unpriced: string) => string;
  note6: (started: string) => string;
  notYet: string;
  note7: (accounts: string) => string;
  updatedAt: (ts: string) => string;
  // Option maps
  metricOptions: readonly (readonly [string, string])[];
  cfMetricOptions: readonly (readonly [string, string])[];
  sysMetricOptions: readonly (readonly [string, string])[];
  gapLabels: Record<string, string>;
  surfaceLabels: Record<string, string>;
  crashKindLabels: Record<string, string>;
  platformLabels: Record<string, string>;
  featureLabels: Record<string, string>;
  breakdownLabels: Record<string, string>;
};

const EN: StatsCopy = {
  eyebrow: 'OWNER DASHBOARD · BANGKOK TIME',
  title: 'Site performance',
  subtitle: 'Traffic, AI usage, missing course data and sitewide bug triage in one place.',
  filtersAria: 'Date range and filters',
  dateRange: 'Date range',
  chooseDateRange: 'Choose date range',
  quickRangesAria: 'Quick select time ranges',
  last24h: 'Last 24 hours',
  today: 'Today',
  last7d: 'Last 7 days',
  last30d: 'Last 30 days',
  last90d: 'Last 90 days',
  startDate: 'Start date',
  endDate: 'End date',
  calendarSuffix: 'calendar',
  prevMonth: 'previous month',
  nextMonth: 'next month',
  weekdays: ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
  popoverFooter: 'Inclusive dates · up to 90 days · weeks start Monday',
  done: 'Done',
  timeInterval: 'Time interval',
  intervals: { hourly: 'Hourly', daily: 'Daily', weekly: 'Weekly', monthly: 'Monthly' },
  major: 'Major',
  course: 'Course',
  appFeature: 'App feature',
  all: 'All',
  clear: 'Clear',
  refresh: 'Refresh',
  signInRequired: 'Sign in required',
  ownerOnly: 'Owner access only',
  couldNotLoad: 'Could not load statistics',
  signInToApp: 'Sign in',
  thenReturnStats: ', then return to /stats.',
  loadingStats: 'Loading statistics…',
  notCollected: 'Not collected',
  tabsAria: 'Dashboard sections',
  tabUserStats: 'User stats',
  tabSupport: 'Customer support',
  tabSitePerf: 'Site performance',
  tabSystem: 'System',
  supportTitle: 'LINE customer support',
  supportDesc: 'Aggregate Nong Termie & LINE OA support volume, response speed, escalations, deployments, and improvement signals (zero PII).',
  supportScopeRange: 'In range',
  supportScopeAllTime: 'All time',
  supportEmpty: 'No LINE support activity in this window.',
  supportContactCount: 'Contact count',
  supportContactNote: (followUp, open, inbound, replies) => `${followUp} follow-up · ${open} open · ${inbound} inbound · ${replies} replies`,
  supportResolutionRate: 'Resolution rate',
  supportResolutionNote: (resolved, total, handled, singleTurn) => `${resolved} / ${total} resolved · ${handled} handled · ${singleTurn} 1-turn`,
  supportAvgResolution: 'Avg time to resolution',
  supportAvgResolutionNote: (median, turns, sla5m) => `Median ${median} · ${turns} turns · ${sla5m} under 5m`,
  supportAvgFirstReply: 'Avg time to first response',
  supportAvgFirstReplyNote: (median, sla1m) => `Median ${median} · ${sla1m} under 1m (excl. auto-ack)`,
  supportEscalations: 'Issues needing escalation',
  supportEscalationsAllClear: 'All clear · 0 open >15m · 0 review queue · 0 stuck builds',
  supportEscalationsNote: (staleOpen, review, stuck) => `${staleOpen} open >15m · ${review} review queue · ${stuck} stuck build (>45m)`,
  supportDeployments: 'Responses needing deployment',
  supportDeploymentsNote: (done, queued, review, avgDeploy) => `${done} deployed · ${queued} queued · ${review} needs review${avgDeploy ? ` · avg ${avgDeploy}` : ''}`,
  supportDeploymentsEmpty: 'No tickets routed to Lane 2 Engineering yet.',
  supportVolumeChartTitle: 'Support contacts over time',
  supportVolumeChartNote: (inbound, turns) => `${inbound} inbound messages · ${turns} resolved turns in range`,
  supportSpeedChartTitle: 'Avg resolution speed over time',
  supportSpeedChartNote: (firstReply, resTime) => `In-range avg first reply ${firstReply} · avg resolution ${resTime}`,
  supportStatusTitle: 'Ticket status breakdown',
  supportStatusDesc: 'Current status across contacts in this view (aggregate counts only).',
  supportStatusContacts: 'contacts',
  supportStatusResolved: 'Resolved',
  supportStatusReplied: 'Replied / Follow-up',
  supportStatusOpen: 'Open',
  supportFcrFooter: (singleTurn, multiTurn) => `Single-turn resolution: ${singleTurn} · Multi-turn contacts: ${multiTurn}`,
  supportSpeedDistTitle: 'Resolution speed distribution',
  supportSpeedDistDesc: 'How quickly student turns reach a final answer — spot slow tail cases to tighten automation.',
  supportSpeedBuckets: { under1m: '< 1 min', m1to5: '1–5 min', m5to15: '5–15 min', m15to60: '15–60 min', over60m: '> 60 min' },
  supportSpeedFooter: (under1m, under5m) => `First reply < 1m: ${under1m} · Resolved < 5m: ${under5m}`,
  supportPeakHoursTitle: 'Peak support hours (Bangkok time)',
  supportPeakHoursDesc: 'Inbound student message volume by hour of day (00:00–23:00 BKK) — plan quiet maintenance windows and staffing.',
  supportPeakHoursHover: 'Hover or tap an hour bar for its exact inbound volume.',
  supportPeakHoursSummary: (peakHour, peakCount) => `Busiest hour: ${peakHour} BKK (${peakCount} msgs)`,
  supportHourDetail: (hourLabel, count, pct) => `${hourLabel} BKK: ${count} inbound messages (${pct})`,
  supportQualityTitle: 'Support quality & improvement signals',
  supportQualityDesc: 'Message formats, conversation friction, and engineering ticket mix to guide where to improve UX and docs.',
  supportMsgMixHeading: 'Inbound message mix',
  supportMsgTypes: { text: 'Text', image: 'Screenshots / Images', sticker: 'Stickers', video: 'Videos', other: 'Other' },
  supportSignalsHeading: 'Improvement indicators',
  supportSignalSingleTurn: 'First-contact resolution (1 turn)',
  supportSignalMultiTurn: 'Returning / multi-turn contacts',
  supportSignalMsgsPerContact: 'Avg inbound msgs / contact',
  supportSignalAutoAck: '30s fallback auto-acks sent',
  supportSignalDeployShare: 'Contacts needing a deploy',
  supportDeployKindsHeading: 'Deployment tickets by type',
  supportDeployKindLabels: { bug: 'Bug fix', feature: 'Feature / UX', data: 'Course / Data', other: 'Other' },
  supportSeriesTable: 'View support metrics by period',
  supportColContacts: 'Contacts',
  supportColInbound: 'Inbound',
  supportColTurns: 'Resolved turns',
  supportColFirstReply: 'Avg first reply',
  supportColResolution: 'Avg resolution',
  requestsLatencyTitle: 'App server requests & latency',
  requestsLatencyNote: (lat, ce) => `Avg latency ${lat} · ${ce} 4xx responses`,
  kpiHoverHint: 'Hover or tap a point for exact value',
  majorsTitle: 'Distribution of majors',
  majorsDesc: 'Live account breakdown across RU majors, faculties, and campuses (aggregate counts only).',
  majorsViewTop: 'Top 10 majors',
  majorsViewFaculty: 'By faculty',
  majorsViewCampus: 'Campus',
  majorsOther: (n) => `Other ${n} majors`,
  majorsOtherSub: 'Remaining majors combined',
  majorsUnsetFooter: (unset, total) => `Excludes ${unset} accounts without a major selected yet (${total} total profiles)`,
  majorsViewAll: (n) => `View all ${n} majors`,
  majorsColMajor: 'Major',
  majorsColFaculty: 'Faculty',
  majorsColCampus: 'Campus',
  majorsColUsers: 'Users',
  campusCentral: 'Central',
  campusRegional: 'Regional',
  campusCentralFull: 'Central Campus (Hua Mak)',
  campusRegionalFull: 'Regional Campuses',
  campusUnset: 'Not selected yet',
  majorsCountLabel: (n) => `${n} ${n === 1 ? 'major' : 'majors'}`,
  adoptionTitle: 'Feature adoption funnel',
  adoptionDesc: 'How far accounts progress through core features — spots drop-offs and under-discovered tools.',
  adoptionSteps: {
    total: 'Total accounts',
    onboarded: 'Completed onboarding',
    courses: 'Picked term courses',
    passed: 'Recorded passed courses',
    retakes: 'Added retake exams',
    studyPlan: 'Created study plan',
    calendar: 'Calendar sync subscribed',
    push: 'Push notifications enabled',
    etesting: 'e-Testing bookings',
  },
  cohortsTitle: 'Students by entry year',
  cohortsDesc: 'Distribution of RU entry cohorts (รหัส) to prioritize historical curriculum support.',
  cohortPrefix: 'Cohort ',
  cohortUnset: 'Not set',
  platformsTitle: 'Sign-ins by platform',
  platformsDesc: 'Completed sign-ins across native apps and browsers (from non-PII server sign-in logs).',
  platformsRange: 'In range',
  platformsAllTime: 'All time',
  platformsSignIns: 'sign-ins',
  platformsIosApp: 'iOS App',
  platformsIosAppSub: (g, a) => `Google ${g} · Apple ${a}`,
  platformsIosWeb: 'iOS Web',
  platformsAndroidApp: 'Android App',
  platformsAndroidWeb: 'Android Web',
  platformsDesktop: 'Desktop Web',
  platformsLinkedFooter: (apple, google, total) => `Linked accounts: ${apple} Apple · ${google} Google (${total} total)`,
  platformsEmpty: 'No sign-in log entries in this window.',
  platformsTrendTitle: 'Daily platform mix',
  platformsTrendDesc: 'Watch native app adoption grow against mobile web and desktop day by day (Bangkok time).',
  platformsModeShare: '100% share',
  platformsModeVolume: 'Volume',
  platformsTrendHover: 'Hover or tap a day for its exact breakdown.',
  platformsDailyTable: 'View daily platform sign-in counts',
  platformsColDate: 'Date (BKK)',
  platformsColTotal: 'Total',
  topCoursesTitle: 'Top enrolled courses & content coverage',
  topCoursesDesc: 'Most-enrolled courses right now alongside live lecture summary and quiz bank counts — filter for 0 summaries to spot high-impact content gaps.',
  topCoursesAll: 'All top courses',
  topCoursesMissing: 'Missing summaries (0)',
  topCoursesStudents: 'Enrolled students',
  topCoursesSummaries: 'Lecture summaries',
  topCoursesQuizzes: 'Quiz banks',
  topCoursesEmpty: 'No courses match this filter.',
  missingBadge: '0 summaries',
  viewExactUserSeries: 'View exact user time-series values',
  totalAccountsCol: 'Total accounts',
  active24hCol: 'Active (24h)',
  signupsCol: 'New sign-ups',
  loggedInCol: 'Logged-in users',
  totalAccounts: 'Total accounts',
  onboardedNote: (n, pct) => `${n} completed onboarding (${pct})`,
  newSignupsRange: 'New sign-ups (in range)',
  newLast24hNote: (n) => `+${n} new accounts in last 24h`,
  loggedInUsersTitle: 'Logged-in users (in range)',
  activeSessionsNote: (n) => `${n} active sessions right now`,
  dauMauTitle: 'DAU / MAU',
  dauMauNote: (ratio, sessions) => `DAU/MAU ${ratio} · ${sessions} active sessions`,
  newSignupsSubNote: (n24, courses) => `+${n24} in last 24h · ${courses} picked courses`,
  pickedCoursesTitle: 'Picked courses',
  ofAllAccountsNote: (pct) => `${pct} of all accounts`,
  studyPlanCalTitle: 'Study Plan / Calendar Sync',
  studyPlanCalNote: (sp, cal) => `${sp} Study Plan · ${cal} Calendar Sync`,
  signedInVisitors: 'Signed-in visitors',
  accountsLastSignedInNote: (n) => `${n} accounts last signed in during this range (non-historical snapshot)`,
  estimatedVisitorsNote: 'Estimated distinct accounts; anonymous visitors unmeasured',
  aiCallsTitle: 'In-app DeepSeek calls',
  tokensNote: (inp, out) => `${inp} input · ${out} output tokens`,
  estApiCost: 'Estimated API cost',
  estApiCostNote: 'Current-rate range, not a billed invoice',
  serverErrorRate: 'Server error rate',
  serverErrorRateNote: (errs, reqs) => `${errs} HTTP 5xx / ${reqs} measured requests`,
  cfTitle: 'Cloudflare edge traffic (all visitors)',
  cfDesc: 'Zone-level HTTP traffic already observed by Cloudflare (includes anonymous visitors, landing page, static assets, bots and CDN/tunnel errors; Cloudflare Web Analytics stays off; not filtered by major/course).',
  metric: 'Metric',
  cfLoading: 'Loading Cloudflare edge traffic…',
  cfLoadFailed: 'Cloudflare edge traffic could not be loaded right now.',
  cfNo5xx: 'No 5xx errors in range',
  cfEdgeUniques: 'Edge unique visitors',
  cfEdgeUniquesNote: 'IP-based across the domain (includes anonymous & bots)',
  cfTotalRequests: 'Total edge requests',
  cfTotalRequestsNote: (cachePct, pv) => `${cachePct} cached · ${pv} page views`,
  cfBandwidth: 'Bandwidth served',
  cfBandwidthNote: (s2, s3) => `${s2} 2xx · ${s3} 3xx`,
  cfErrors: 'Edge 500 / 5xx / 4xx',
  cfChartHover: 'Hover or tap a bar for its value. Exact values are in the table below.',
  cfStatusBreakdown: (codes) => `Cloudflare HTTP status code breakdown (${codes} codes)`,
  httpStatus: 'HTTP status',
  requests: 'Requests',
  share: 'Share',
  cfViewExact: 'View exact Cloudflare edge values',
  periodBkk: 'Period (Bangkok)',
  uniqueIps: 'Unique IPs',
  pageViews: 'Page views',
  cached: 'Cached',
  bandwidth: 'Bandwidth',
  collectionOffNotice: 'New visitor, crash, error-hotspot, missing-course and zero-result search tracking is off pending review and activation of the updated privacy disclosures. Historical AI usage is available; missing tracking history is not zero traffic.',
  sysAria: 'Mac mini server health',
  sysTitle: 'Server health (Mac mini)',
  sysStatus: { healthy: 'HEALTHY', degraded: 'DEGRADED', critical: 'CRITICAL' },
  sysSubtitleDefault: 'Live CPU, event-loop lag, memory, disk usage and slowest API routes.',
  sysSubtitle: (host, plat, arch, nodeVer, nodeUp, hostUp) => `${host} (${plat}/${arch}, ${nodeVer}) · Node up ${nodeUp} · Host up ${hostUp} · Zero student data`,
  autoRefreshOn: 'Auto-refresh: ON (15s)',
  autoRefreshOff: 'Auto-refresh: OFF',
  checkNow: 'Check now',
  sysLoading: 'Loading server health…',
  sysLoadFailed: 'Server health metrics could not be loaded.',
  since: 'since',
  sysNodeCpu: 'Node CPU & event loop',
  sysEventLoopNote: (p50, p95, max) => `Event-loop lag: ${p50} ms p50 · ${p95} ms p95 · ${max} ms max`,
  sysHostCpu: 'Mac mini CPU & load',
  sysHostCpuNote: (cores, l1, l5, l15) => `${cores} cores · load avg ${l1} / ${l5} / ${l15}`,
  sysMemory: 'Mac mini memory',
  sysMemoryNote: (used, total, avail, rss) => `${used} / ${total} (${avail} avail) · Node RSS ${rss}`,
  sysStorage: 'Storage & app data',
  sysStorageNote: (avail, total, db, backups, logs, purgeable) => `${avail} free of ${total}${purgeable ? ` (incl. ${purgeable} purgeable)` : ''} · DB ${db} · Backups ${backups} · Logs ${logs}`,
  sysLast15m: (r15, r1, p50, p95, err5, slow) => `Last 15 min: ${r15} API reqs (${r1}/min) · p50 ${p50} ms · p95 ${p95} ms · 5xx: ${err5} · slow (≥500ms): ${slow}`,
  sysWatchdog: (status, time) => ` · External watchdog: ${status} (${time})`,
  trend: 'Trend',
  bkk: 'BKK',
  minutesRecorded: (n) => `${n}m recorded`,
  sysSnapshotHover: 'Hover or tap a minute bar for its snapshot.',
  sysSnapshotDetail: (label, cpu, lag, ram, rpm, p95) => `${label} BKK: Node CPU ${cpu}% · Lag p95 ${lag} ms · Host RAM ${ram}% · ${rpm} req/min (p95 ${p95} ms)`,
  slowestRoutesSummary: (n) => `Slowest API routes (last 15 minutes · top ${n})`,
  route: 'Route',
  avg: 'Avg',
  max: 'Max',
  server5xxSummary: (live, log) => `Server 500 / 5xx errors (${live} live since restart · ${log} in today's error log)`,
  no5xxRecorded: "No origin 5xx errors recorded since restart or in today's error log.",
  status: 'Status',
  code: 'Code',
  latency: 'Latency',
  timeBkk: 'Time (Bangkok)',
  loggedErrorCol: "Logged server error (today's log)",
  fileCol: 'File',
  recentAlertsSummary: (n) => `Recent health alerts since restart (${n})`,
  alertCol: 'Alert',
  severityCol: 'Severity',
  startedCol: 'Started',
  resolvedCol: 'Resolved',
  activeLabel: 'Active',
  overTime: 'Over time',
  noMeasuredData: 'No measured data for this metric yet.',
  chartHover: 'Hover or tap a bar for its value. Exact values are in the table below.',
  viewExactSeries: 'View exact time-series values',
  zeroSearchTitle: 'Zero-result course searches',
  zeroSearchDesc: 'What students typed into a course picker and got 0 matches for — ranked by affected accounts to spot missing courses early.',
  searchBox: 'Search box',
  allSearchBoxes: 'All course pickers',
  searchedTerm: 'Searched term',
  affectedEst: 'Affected (est.)',
  searchesCol: 'Searches',
  lastSeenBkk: 'Last seen (Bangkok)',
  noZeroSearches: 'No zero-result course searches in this range.',
  collectionOffShort: 'Collection is off pending updated privacy disclosures.',
  missingDataTitle: 'Missing course & content data (prioritization)',
  missingDataDesc: 'Requests where students got empty or missing course summaries, recordings, quizzes, mocks, schedules or curricula — ranked by affected accounts.',
  gapType: 'Gap type',
  allGapTypes: 'All gap types',
  missingDataCol: 'Missing data',
  hitsCol: 'Hits',
  noMissingData: 'No missing-data gaps recorded in this range.',
  errorHotspotsTitle: 'Error hotspots (sitewide bug triage)',
  errorHotspotsDescPre: 'Aggregate HTTP 5xx and 4xx errors by normalized route and machine error code. Match 5xx spikes with ',
  errorHotspotsDescMid: ' entries in ',
  errorHotspotsDescPost: ' for stack traces.',
  severityFilter: 'Severity',
  all4xx5xx: 'All 4xx & 5xx',
  only5xx: '5xx server errors only',
  only4xx: '4xx client errors only',
  errorCodeCol: 'Error code',
  featureCol: 'Feature',
  countCol: 'Count',
  noErrors: 'No 4xx/5xx errors recorded in this range.',
  crashesTitle: 'Client & app crashes',
  crashesDescPre: 'Aggregate React UI crashes, uncaught errors and unhandled promise rejections across Web, iOS and Android (no third-party SDKs, no PII). Full sanitized lines also appear as ',
  crashesDescMid: ' in ',
  platform: 'Platform',
  allPlatforms: 'All platforms',
  errorCol: 'Error',
  kindCol: 'Kind',
  screenCol: 'Screen',
  locationCol: 'Location',
  noCrashes: 'No client/app crashes recorded in this range.',
  breakdownTitle: 'Breakdown',
  groupBy: 'Group by',
  breakdownNote: 'A visitor can use several groups; group visitor counts must not be added together. All counts use aggregate estimates, not student records. Unattributed means the original record has no verified dimension.',
  visitorsCol: 'Visitors',
  errors5xxCol: '5xx errors',
  errorRateCol: 'Error rate',
  aiCallsCol: 'AI calls',
  inputTokensCol: 'Input tokens',
  outputTokensCol: 'Output tokens',
  estUsdCol: 'Est. USD range',
  plusUnpriced: ' + unpriced',
  noRecordsMatch: 'No records match this range and filters.',
  notesTitle: 'How to read these numbers',
  note1: 'Visitors are estimated distinct signed-in accounts, using aggregate counting sketches (about 3% typical statistical error). One account on multiple devices counts once. Anonymous visitors are unmeasured. No individual visitor identifiers, emails, IPs or tracking cookies are stored by this measurement.',
  note2: (ce, lat) => `Request/error metrics cover traffic reaching this app server, excluding assets, uploads, health checks and this dashboard. 5xx responses are server errors; ${ce} 4xx responses are shown separately. Error hotspots use parameterized route templates and machine codes only (never raw query strings or student payloads). Browser crashes, CDN failures and errors inside successful streaming responses are not included. Average measured response time: ${lat}.`,
  notAvailable: 'not available',
  note3: 'Zero-result course searches come only from public course-catalogue pickers (never personal note or annotation searches), with emails, URLs and long numbers stripped before aggregation.',
  note4: 'AI calls are usage records reported by the provider, not all attempted calls. Offline transcription/summary/quiz jobs and unlogged failures are not included. Older AI rows have task types but no major/course attribution. No historical attribution is guessed.',
  note5Pre: 'USD estimates apply the ',
  note5Link: 'current DeepSeek rates',
  note5Mid: (checked, unpriced) => ` checked ${checked}. The range covers cache and peak/off-peak uncertainty, not historical price changes, credits or taxes. ${unpriced} calls use unrecognised models and are excluded from the cost estimate.`,
  note6: (started) => `Tracking began: ${started}. Earlier periods lack visitor/error data. Data retention is 90 days. Partial first/last weeks and months include only the selected date range.`,
  notYet: 'not yet',
  note7: (accounts) => `${accounts} accounts currently have their last sign-in within this range (unfiltered). This is not historical visitor activity: a later sign-in moves an account into a newer period.`,
  updatedAt: (ts) => `Updated ${ts} Bangkok time.`,
  metricOptions: [
    ['loggedInUsers', 'Logged-in users (peak hours)'],
    ['signups', 'New sign-ups'],
    ['totalAccounts', 'Total accounts (cumulative)'],
    ['active24h', 'Rolling 24h active users'],
    ['requests', 'Requests'],
    ['aiCalls', 'AI calls'],
    ['inputTokens', 'Input tokens'],
    ['outputTokens', 'Output tokens'],
    ['costHigh', 'Estimated cost ceiling (USD)'],
    ['errorRate', 'Server error rate'],
  ],
  cfMetricOptions: [
    ['uniques', 'Edge unique visitors (IP)'],
    ['requests', 'Edge total requests'],
    ['status500', 'Edge 500 errors'],
    ['status5xx', 'Edge 5xx errors (all)'],
    ['status4xx', 'Edge 4xx errors'],
    ['bytes', 'Bandwidth'],
  ],
  sysMetricOptions: [
    ['nodeCpuPct', 'Node CPU (%)'],
    ['eventLoopP95Ms', 'Event-loop lag p95 (ms)'],
    ['hostCpuPct', 'Mac mini CPU (%)'],
    ['hostMemUsedPct', 'Mac mini RAM (%)'],
    ['reqPerMin', 'API requests / min'],
    ['p95Ms', 'API latency p95 (ms)'],
  ],
  gapLabels: {
    missing_lecture_recordings: 'Missing lecture recordings',
    missing_lecture_summary: 'Missing lecture summary',
    missing_ondemand_video: 'Missing RU On-Demand video',
    missing_study_notes: 'Missing official study notes',
    missing_retake_offering: 'Missing retake exam schedule',
    missing_exam_schedule: 'Missing regular exam schedule',
    missing_term_offerings: 'Empty term course catalogue',
    missing_curriculum: 'Unverified / missing curriculum',
    missing_lecture_quizzes: 'Missing lecture quizzes',
    missing_course_mock: 'Missing course mock exam',
    missing_course_lookup: 'Course lookup returned 404',
  },
  surfaceLabels: {
    term_courses: 'This term courses',
    passed_courses: 'Passed courses',
    study_notes: 'Official study notes',
  },
  crashKindLabels: {
    react_boundary: 'UI crash (React)',
    window_error: 'Uncaught JS error',
    unhandled_rejection: 'Unhandled promise rejection',
  },
  platformLabels: {
    ios: 'iOS app',
    android: 'Android app',
    web: 'Web browser',
  },
  featureLabels: {},
  breakdownLabels: {
    major: 'Major',
    course: 'Course',
    feature: 'App feature',
  },
};

const TH: StatsCopy = {
  eyebrow: 'แดชบอร์ดผู้ดูแลระบบ · เวลาไทย (กรุงเทพฯ)',
  title: 'สถิติและประสิทธิภาพระบบ',
  subtitle: 'ภาพรวมการใช้งาน การเรียกใช้ AI ข้อมูลรายวิชาที่ยังขาด และปัญหาที่พบทั่วทั้งระบบในหน้าเดียว',
  filtersAria: 'ตัวกรองช่วงเวลาและข้อมูล',
  dateRange: 'ช่วงวันที่',
  chooseDateRange: 'เลือกช่วงวันที่',
  quickRangesAria: 'เลือกช่วงเวลาด่วน',
  last24h: '24 ชั่วโมงล่าสุด',
  today: 'วันนี้',
  last7d: '7 วันล่าสุด',
  last30d: '30 วันล่าสุด',
  last90d: '90 วันล่าสุด',
  startDate: 'วันเริ่มต้น',
  endDate: 'วันสิ้นสุด',
  calendarSuffix: 'ปฏิทิน',
  prevMonth: 'เดือนก่อนหน้า',
  nextMonth: 'เดือนถัดไป',
  weekdays: ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'],
  popoverFooter: 'นับรวมวันเริ่มต้นและวันสิ้นสุด · สูงสุด 90 วัน · สัปดาห์เริ่มวันจันทร์',
  done: 'เสร็จสิ้น',
  timeInterval: 'ความละเอียดเวลา',
  intervals: { hourly: 'รายชั่วโมง', daily: 'รายวัน', weekly: 'รายสัปดาห์', monthly: 'รายเดือน' },
  major: 'สาขาวิชา',
  course: 'รายวิชา',
  appFeature: 'ฟีเจอร์ในแอป',
  all: 'ทั้งหมด',
  clear: 'ล้างตัวกรอง',
  refresh: 'รีเฟรช',
  signInRequired: 'กรุณาเข้าสู่ระบบก่อน',
  ownerOnly: 'สำหรับผู้ดูแลระบบเท่านั้น',
  couldNotLoad: 'ไม่สามารถโหลดข้อมูลสถิติได้',
  signInToApp: 'เข้าสู่ระบบ',
  thenReturnStats: ' แล้วกลับมาเปิดหน้า /stats อีกครั้ง',
  loadingStats: 'กำลังโหลดสถิติ…',
  notCollected: 'ยังไม่เก็บข้อมูล',
  tabsAria: 'หมวดหมู่แดชบอร์ด',
  tabUserStats: 'สถิติผู้ใช้',
  tabSupport: 'บริการลูกค้า',
  tabSitePerf: 'ประสิทธิภาพระบบ',
  tabSystem: 'ระบบ (System)',
  supportTitle: 'บริการลูกค้าน้องเทอมมี่ (LINE OA)',
  supportDesc: 'ภาพรวมจำนวนผู้ติดต่อ ความเร็วในการตอบกลับและการแก้ปัญหา เคสที่ต้องส่งต่อ งานที่ต้อง Deploy และสัญญาณพัฒนาบริการ (ไม่เก็บข้อมูลส่วนบุคคล)',
  supportScopeRange: 'ช่วงที่เลือก',
  supportScopeAllTime: 'ทั้งหมด',
  supportEmpty: 'ยังไม่มีการติดต่อผ่าน LINE ในช่วงเวลานี้',
  supportContactCount: 'จำนวนผู้ติดต่อ',
  supportContactNote: (followUp, open, inbound, replies) => `รอติดตาม ${followUp} · เปิดอยู่ ${open} · ข้อความเข้า ${inbound} · ตอบกลับ ${replies}`,
  supportResolutionRate: 'อัตราการแก้ไขสำเร็จ',
  supportResolutionNote: (resolved, total, handled, singleTurn) => `ปิดเคส ${resolved} / ${total} · ดูแลแล้ว ${handled} · จบในรอบเดียว ${singleTurn}`,
  supportAvgResolution: 'เวลาเฉลี่ยในการปิดเคส',
  supportAvgResolutionNote: (median, turns, sla5m) => `ค่ากลาง ${median} · ${turns} รอบ · จบใน 5 นาที ${sla5m}`,
  supportAvgFirstReply: 'เวลาเฉลี่ยในการตอบครั้งแรก',
  supportAvgFirstReplyNote: (median, sla1m) => `ค่ากลาง ${median} · ตอบใน 1 นาที ${sla1m} (ไม่นับข้อความรับเรื่องอัตโนมัติ)`,
  supportEscalations: 'เคสที่ต้องส่งต่อ / ดูแลเพิ่มเติม',
  supportEscalationsAllClear: 'เรียบร้อยดี · ไม่มีเคสค้าง >15 นาที · ไม่มีคิวรอตรวจ · ไม่มีงานค้าง',
  supportEscalationsNote: (staleOpen, review, stuck) => `ค้างเปิด >15 นาที ${staleOpen} · คิวรอตรวจ ${review} · งานค้าง >45 นาที ${stuck}`,
  supportDeployments: 'เคสที่ต้องแก้โค้ดและ Deploy',
  supportDeploymentsNote: (done, queued, review, avgDeploy) => `Deploy แล้ว ${done} · รอคิว ${queued} · รอตรวจ ${review}${avgDeploy ? ` · เฉลี่ย ${avgDeploy}` : ''}`,
  supportDeploymentsEmpty: 'ยังไม่มีรายการส่งเข้าคิว Lane 2 Engineering',
  supportVolumeChartTitle: 'จำนวนผู้ติดต่อตามช่วงเวลา',
  supportVolumeChartNote: (inbound, turns) => `ข้อความเข้า ${inbound} ข้อความ · ปิดรอบแล้ว ${turns} รอบในช่วงนี้`,
  supportSpeedChartTitle: 'ความเร็วในการปิดเคสตามช่วงเวลา',
  supportSpeedChartNote: (firstReply, resTime) => `ตอบครั้งแรกเฉลี่ย ${firstReply} · ปิดเคสเฉลี่ย ${resTime}`,
  supportStatusTitle: 'สัดส่วนสถานะเคส',
  supportStatusDesc: 'สถานะปัจจุบันของผู้ติดต่อในช่วงที่เลือก (นับรวมกลุ่มเท่านั้น)',
  supportStatusContacts: 'ผู้ติดต่อ',
  supportStatusResolved: 'แก้ไขเรียบร้อย',
  supportStatusReplied: 'ตอบแล้ว / รอติดตาม',
  supportStatusOpen: 'เปิดค้างอยู่',
  supportFcrFooter: (singleTurn, multiTurn) => `จบในรอบเดียว: ${singleTurn} · ติดต่อหลายรอบ: ${multiTurn}`,
  supportSpeedDistTitle: 'การกระจายเวลาที่ใช้ปิดเคส',
  supportSpeedDistDesc: 'ดูว่าคำถามส่วนใหญ่จบได้เร็วแค่ไหน และมีเคสที่ใช้เวลานานผิดปกติกี่เคส',
  supportSpeedBuckets: { under1m: '< 1 นาที', m1to5: '1–5 นาที', m5to15: '5–15 นาที', m15to60: '15–60 นาที', over60m: '> 60 นาที' },
  supportSpeedFooter: (under1m, under5m) => `ตอบครั้งแรก < 1 นาที: ${under1m} · ปิดเคส < 5 นาที: ${under5m}`,
  supportPeakHoursTitle: 'ช่วงเวลาที่นักศึกษาทักมามากที่สุด (เวลาไทย)',
  supportPeakHoursDesc: 'ปริมาณข้อความเข้าแยกตามชั่วโมง (00:00–23:00 น.) เพื่อวางแผนช่วงปรับปรุงระบบและดูแลช่วงพีค',
  supportPeakHoursHover: 'วางเมาส์หรือแตะที่แท่งชั่วโมงเพื่อดูจำนวนข้อความ',
  supportPeakHoursSummary: (peakHour, peakCount) => `ช่วงพีคที่สุด: ${peakHour} น. (${peakCount} ข้อความ)`,
  supportHourDetail: (hourLabel, count, pct) => `${hourLabel} น.: ข้อความเข้า ${count} ข้อความ (${pct})`,
  supportQualityTitle: 'สัญญาณคุณภาพและจุดพัฒนาบริการ',
  supportQualityDesc: 'ประเภทข้อความที่นักศึกษาส่ง อัตราการจบในรอบเดียว และสัดส่วนงานวิศวกรรม เพื่อหาจุดปรับปรุงแอปและคู่มือ',
  supportMsgMixHeading: 'สัดส่วนประเภทข้อความขาเข้า',
  supportMsgTypes: { text: 'ข้อความ', image: 'ภาพหน้าจอ / รูปภาพ', sticker: 'สติกเกอร์', video: 'วิดีโอ', other: 'อื่น ๆ' },
  supportSignalsHeading: 'ตัวชี้วัดเพื่อปรับปรุงบริการ',
  supportSignalSingleTurn: 'จบเคสในรอบเดียว (First-contact)',
  supportSignalMultiTurn: 'ผู้ติดต่อที่ทักซ้ำหลายรอบ',
  supportSignalMsgsPerContact: 'ข้อความเข้าเฉลี่ยต่อคน',
  supportSignalAutoAck: 'ข้อความรับเรื่องอัตโนมัติ (30 วิ)',
  supportSignalDeployShare: 'สัดส่วนเคสที่ต้อง Deploy',
  supportDeployKindsHeading: 'ประเภทงานที่ต้อง Deploy',
  supportDeployKindLabels: { bug: 'แก้บั๊ก', feature: 'ฟีเจอร์ / UX', data: 'ข้อมูลรายวิชา', other: 'อื่น ๆ' },
  supportSeriesTable: 'ดูตารางสถิติบริการลูกค้าตามช่วงเวลา',
  supportColContacts: 'ผู้ติดต่อ',
  supportColInbound: 'ข้อความเข้า',
  supportColTurns: 'รอบที่ปิดได้',
  supportColFirstReply: 'ตอบครั้งแรกเฉลี่ย',
  supportColResolution: 'ปิดเคสเฉลี่ย',
  requestsLatencyTitle: 'คำขอและความหน่วงเซิร์ฟเวอร์',
  requestsLatencyNote: (lat, ce) => `เวลาตอบกลับเฉลี่ย ${lat} · 4xx ${ce} ครั้ง`,
  kpiHoverHint: 'วางเมาส์หรือแตะบนกราฟเพื่อดูตัวเลข',
  majorsTitle: 'การกระจายตามสาขาวิชา',
  majorsDesc: 'จำนวนบัญชีนักศึกษาแยกตามสาขาวิชา คณะ และส่วนกลาง/ส่วนภูมิภาคแบบเรียลไทม์ (นับรวมกลุ่มเท่านั้น)',
  majorsViewTop: '10 สาขายอดนิยม',
  majorsViewFaculty: 'แยกตามคณะ',
  majorsViewCampus: 'ส่วนกลาง / ภูมิภาค',
  majorsOther: (n) => `อีก ${n} สาขา`,
  majorsOtherSub: 'รวมสาขาอื่น ๆ ที่เหลือ',
  majorsUnsetFooter: (unset, total) => `ยังไม่รวม ${unset} บัญชีที่ยังไม่ได้เลือกสาขา (ทั้งหมด ${total} โปรไฟล์)`,
  majorsViewAll: (n) => `ดูครบทั้ง ${n} สาขา`,
  majorsColMajor: 'สาขาวิชา',
  majorsColFaculty: 'คณะ',
  majorsColCampus: 'วิทยาเขต',
  majorsColUsers: 'จำนวนผู้ใช้',
  campusCentral: 'ส่วนกลาง',
  campusRegional: 'ภูมิภาค',
  campusCentralFull: 'ส่วนกลาง (หัวหมาก)',
  campusRegionalFull: 'ส่วนภูมิภาค',
  campusUnset: 'ยังไม่เลือกสาขา',
  majorsCountLabel: (n) => `${n} สาขา`,
  adoptionTitle: 'อัตราการใช้งานแต่ละฟีเจอร์',
  adoptionDesc: 'สัดส่วนบัญชีที่ใช้งานแต่ละฟีเจอร์หลัก เพื่อดูจุดที่ผู้ใช้หลุดหรือยังไม่เจอฟีเจอร์',
  adoptionSteps: {
    total: 'บัญชีทั้งหมด',
    onboarded: 'ตั้งค่าเริ่มต้นเสร็จแล้ว',
    courses: 'เลือกวิชาที่เรียนเทอมนี้',
    passed: 'บันทึกวิชาที่ผ่านแล้ว',
    retakes: 'เพิ่มรายการสอบซ่อม',
    studyPlan: 'สร้างแผนอ่านหนังสือ',
    calendar: 'ซิงก์ปฏิทิน',
    push: 'เปิดแจ้งเตือน Push',
    etesting: 'จองสอบ e-Testing',
  },
  cohortsTitle: 'นักศึกษาแยกตามปีที่เข้าศึกษา',
  cohortsDesc: 'จำนวนผู้ใช้ตามรหัสปีเข้าศึกษา เพื่อจัดลำดับการทำหลักสูตรย้อนหลัง',
  cohortPrefix: 'รหัส ',
  cohortUnset: 'ยังไม่ระบุ',
  platformsTitle: 'สัดส่วนการเข้าสู่ระบบตามแพลตฟอร์ม',
  platformsDesc: 'จำนวนครั้งที่ล็อกอินสำเร็จแยกตามแอปและเว็บเบราว์เซอร์ (จากบันทึกการล็อกอินที่ไม่เก็บข้อมูลส่วนบุคคล)',
  platformsRange: 'ช่วงที่เลือก',
  platformsAllTime: 'ทั้งหมด',
  platformsSignIns: 'ครั้ง',
  platformsIosApp: 'แอป iOS',
  platformsIosAppSub: (g, a) => `Google ${g} · Apple ${a}`,
  platformsIosWeb: 'เว็บ iOS',
  platformsAndroidApp: 'แอป Android',
  platformsAndroidWeb: 'เว็บ Android',
  platformsDesktop: 'เว็บคอมพิวเตอร์',
  platformsLinkedFooter: (apple, google, total) => `บัญชีที่เชื่อมไว้: Apple ${apple} · Google ${google} (รวม ${total} บัญชี)`,
  platformsEmpty: 'ยังไม่มีข้อมูลการเข้าสู่ระบบในช่วงเวลานี้',
  platformsTrendTitle: 'แนวโน้มแพลตฟอร์มรายวัน',
  platformsTrendDesc: 'ติดตามการเติบโตของแอปเทียบกับเว็บมือถือและคอมพิวเตอร์แบบรายวัน (เวลาไทย)',
  platformsModeShare: 'สัดส่วน %',
  platformsModeVolume: 'จำนวนครั้ง',
  platformsTrendHover: 'วางเมาส์หรือแตะที่แท่งของแต่ละวันเพื่อดูตัวเลขละเอียด',
  platformsDailyTable: 'ดูตารางจำนวนการล็อกอินแยกแพลตฟอร์มรายวัน',
  platformsColDate: 'วันที่ (ไทย)',
  platformsColTotal: 'รวม',
  topCoursesTitle: 'รายวิชายอดนิยมและความพร้อมของสรุปคำบรรยาย',
  topCoursesDesc: 'รายวิชาที่มีนักศึกษาเลือกเรียนมากที่สุดเทียบกับจำนวนสรุปคำบรรยายและคลังแบบทดสอบที่มีในระบบ — กรองเฉพาะ 0 สรุปเพื่อดูวิชาที่ควรทำเพิ่มก่อน',
  topCoursesAll: 'ทุกวิชายอดนิยม',
  topCoursesMissing: 'ยังไม่มีสรุป (0)',
  topCoursesStudents: 'นักศึกษาที่ลงเรียน',
  topCoursesSummaries: 'สรุปคำบรรยาย',
  topCoursesQuizzes: 'ชุดแบบทดสอบ',
  topCoursesEmpty: 'ไม่มีรายวิชาที่ตรงกับตัวกรองนี้',
  missingBadge: 'ยังไม่มีสรุป',
  viewExactUserSeries: 'ดูตารางข้อมูลผู้ใช้ตามช่วงเวลาแบบละเอียด',
  totalAccountsCol: 'บัญชีสะสม',
  active24hCol: 'ใช้งาน 24 ชม.',
  signupsCol: 'สมัครใหม่',
  loggedInCol: 'ล็อกอินในช่วง',
  totalAccounts: 'บัญชีผู้ใช้ทั้งหมด',
  onboardedNote: (n, pct) => `ตั้งค่าเริ่มต้นแล้ว ${n} บัญชี (${pct})`,
  newSignupsRange: 'สมัครใหม่ (ในช่วงที่เลือก)',
  newLast24hNote: (n) => `สมัครใหม่ +${n} บัญชีใน 24 ชม. ล่าสุด`,
  loggedInUsersTitle: 'ผู้ใช้ที่ล็อกอิน (ในช่วงที่เลือก)',
  activeSessionsNote: (n) => `เซสชันที่ล็อกอินอยู่ตอนนี้ ${n} เซสชัน`,
  dauMauTitle: 'DAU / MAU (รายวัน / รายเดือน)',
  dauMauNote: (ratio, sessions) => `สัดส่วน DAU/MAU ${ratio} · ล็อกอินค้างอยู่ ${sessions} เซสชัน`,
  newSignupsSubNote: (n24, courses) => `24 ชม. ล่าสุด +${n24} · เลือกวิชาแล้ว ${courses} บัญชี`,
  pickedCoursesTitle: 'เลือกวิชาเรียนแล้ว',
  ofAllAccountsNote: (pct) => `คิดเป็น ${pct} ของบัญชีทั้งหมด`,
  studyPlanCalTitle: 'แผนอ่าน / ซิงก์ปฏิทิน',
  studyPlanCalNote: (sp, cal) => `สร้างแผนอ่าน ${sp} · ซิงก์ปฏิทิน ${cal} บัญชี`,
  signedInVisitors: 'ผู้เข้าใช้งานที่ล็อกอิน',
  accountsLastSignedInNote: (n) => `มี ${n} บัญชีที่เข้าสู่ระบบครั้งล่าสุดในช่วงเวลานี้ (ภาพรวมปัจจุบัน ไม่ใช่ย้อนหลัง)`,
  estimatedVisitorsNote: 'จำนวนบัญชีไม่ซ้ำโดยประมาณ (ไม่รวมผู้เข้าชมที่ยังไม่ล็อกอิน)',
  aiCallsTitle: 'การเรียกใช้ DeepSeek ในแอป',
  tokensNote: (inp, out) => `ขาเข้า ${inp} · ขาออก ${out} โทเค็น`,
  estApiCost: 'ค่าใช้จ่าย API โดยประมาณ',
  estApiCostNote: 'ประเมินจากอัตราปัจจุบัน ไม่ใช่ใบแจ้งหนี้จริง',
  serverErrorRate: 'อัตราข้อผิดพลาดเซิร์ฟเวอร์',
  serverErrorRateNote: (errs, reqs) => `HTTP 5xx ${errs} ครั้ง / คำขอที่วัดได้ ${reqs} ครั้ง`,
  cfTitle: 'ทราฟฟิกผ่าน Cloudflare (ผู้เข้าชมทั้งหมด)',
  cfDesc: 'สถิติ HTTP ระดับโดเมนที่ Cloudflare เก็บอยู่แล้ว (รวมผู้เข้าชมที่ยังไม่ล็อกอิน หน้าแรก ไฟล์ภาพ/สคริปต์ บอท และข้อผิดพลาดจาก CDN/Tunnel โดยไม่เปิด Cloudflare Web Analytics และไม่ได้กรองตามสาขา/รายวิชา)',
  metric: 'ตัวชี้วัด',
  cfLoading: 'กำลังโหลดข้อมูล Cloudflare…',
  cfLoadFailed: 'ไม่สามารถโหลดข้อมูล Cloudflare ได้ในขณะนี้',
  cfNo5xx: 'ไม่มีข้อผิดพลาด 5xx ในช่วงนี้',
  cfEdgeUniques: 'ผู้เข้าชมไม่ซ้ำ (ตาม IP)',
  cfEdgeUniquesNote: 'นับตาม IP ทั่วทั้งโดเมน (รวมผู้ไม่ล็อกอินและบอท)',
  cfTotalRequests: 'คำขอทั้งหมดผ่าน Edge',
  cfTotalRequestsNote: (cachePct, pv) => `แคชได้ ${cachePct} · เปิดดูหน้า ${pv} ครั้ง`,
  cfBandwidth: 'ปริมาณข้อมูลที่ส่งออก',
  cfBandwidthNote: (s2, s3) => `2xx: ${s2} · 3xx: ${s3}`,
  cfErrors: 'ข้อผิดพลาด 500 / 5xx / 4xx',
  cfChartHover: 'วางเมาส์หรือแตะที่แท่งกราฟเพื่อดูค่า (ดูตัวเลขละเอียดได้ในตารางด้านล่าง)',
  cfStatusBreakdown: (codes) => `สรุปรหัสสถานะ HTTP จาก Cloudflare (${codes} รหัส)`,
  httpStatus: 'สถานะ HTTP',
  requests: 'จำนวนคำขอ',
  share: 'สัดส่วน',
  cfViewExact: 'ดูตารางตัวเลข Cloudflare แบบละเอียด',
  periodBkk: 'ช่วงเวลา (ไทย)',
  uniqueIps: 'IP ไม่ซ้ำ',
  pageViews: 'เปิดดูหน้า',
  cached: 'จากแคช',
  bandwidth: 'ปริมาณข้อมูล',
  collectionOffNotice: 'การเก็บสถิติผู้เข้าชม แครช ข้อผิดพลาด ข้อมูลรายวิชาที่ขาด และการค้นหาไม่พบ ถูกปิดชั่วคราวระหว่างรอเปิดใช้ประกาศความเป็นส่วนตัวฉบับปรับปรุง (ข้อมูล AI ย้อนหลังยังดูได้ตามปกติ การไม่แสดงตัวเลขไม่ได้แปลว่าไม่มีผู้ใช้งาน)',
  sysAria: 'สถานะเครื่องเซิร์ฟเวอร์ Mac mini',
  sysTitle: 'สถานะเซิร์ฟเวอร์ (Mac mini)',
  sysStatus: { healthy: 'ปกติ', degraded: 'ทำงานหนัก/ช้าลง', critical: 'วิกฤต' },
  sysSubtitleDefault: 'CPU, ความหน่วง Event-loop, หน่วยความจำ, พื้นที่ดิสก์ และ API ที่ช้าที่สุดแบบเรียลไทม์',
  sysSubtitle: (host, plat, arch, nodeVer, nodeUp, hostUp) => `${host} (${plat}/${arch}, ${nodeVer}) · Node เปิดมาแล้ว ${nodeUp} · เครื่องเปิดมาแล้ว ${hostUp} · ไม่มีข้อมูลส่วนตัวนักศึกษา`,
  autoRefreshOn: 'รีเฟรชอัตโนมัติ: เปิด (15 วิ)',
  autoRefreshOff: 'รีเฟรชอัตโนมัติ: ปิด',
  checkNow: 'ตรวจสอบตอนนี้',
  sysLoading: 'กำลังโหลดสถานะเซิร์ฟเวอร์…',
  sysLoadFailed: 'ไม่สามารถโหลดสถานะเซิร์ฟเวอร์ได้',
  since: 'ตั้งแต่',
  sysNodeCpu: 'Node CPU และ Event-loop',
  sysEventLoopNote: (p50, p95, max) => `ความหน่วง Event-loop: p50 ${p50} ms · p95 ${p95} ms · สูงสุด ${max} ms`,
  sysHostCpu: 'CPU และโหลดของ Mac mini',
  sysHostCpuNote: (cores, l1, l5, l15) => `${cores} คอร์ · โหลดเฉลี่ย ${l1} / ${l5} / ${l15}`,
  sysMemory: 'หน่วยความจำ (RAM) Mac mini',
  sysMemoryNote: (used, total, avail, rss) => `ใช้ไป ${used} / ${total} (ว่าง ${avail}) · Node RSS ${rss}`,
  sysStorage: 'พื้นที่จัดเก็บและข้อมูลระบบ',
  sysStorageNote: (avail, total, db, backups, logs, purgeable) => `ว่าง ${avail} จาก ${total}${purgeable ? ` (รวมพื้นที่ล้างได้ ${purgeable})` : ''} · ฐานข้อมูล ${db} · สำรองข้อมูล ${backups} · บันทึก ${logs}`,
  sysLast15m: (r15, r1, p50, p95, err5, slow) => `15 นาทีล่าสุด: ${r15} คำขอ API (${r1}/นาที) · p50 ${p50} ms · p95 ${p95} ms · 5xx: ${err5} · ช้า (≥500ms): ${slow}`,
  sysWatchdog: (status, time) => ` · ระบบเฝ้าระวังภายนอก: ${status} (${time})`,
  trend: 'แนวโน้ม',
  bkk: 'น.',
  minutesRecorded: (n) => `บันทึกไว้ ${n} นาที`,
  sysSnapshotHover: 'วางเมาส์หรือแตะที่แท่งกราฟเพื่อดูสถานะในนาทีนั้น',
  sysSnapshotDetail: (label, cpu, lag, ram, rpm, p95) => `${label} น.: Node CPU ${cpu}% · Lag p95 ${lag} ms · RAM เครื่อง ${ram}% · ${rpm} คำขอ/นาที (p95 ${p95} ms)`,
  slowestRoutesSummary: (n) => `เส้นทาง API ที่ช้าที่สุด (15 นาทีล่าสุด · ${n} อันดับแรก)`,
  route: 'เส้นทาง API',
  avg: 'เฉลี่ย',
  max: 'สูงสุด',
  server5xxSummary: (live, log) => `ข้อผิดพลาดเซิร์ฟเวอร์ 500 / 5xx (${live} ครั้งตั้งแต่รีสตาร์ต · ${log} รายการในล็อกวันนี้)`,
  no5xxRecorded: 'ไม่พบข้อผิดพลาด 5xx ตั้งแต่รีสตาร์ตและในล็อกข้อผิดพลาดของวันนี้',
  status: 'สถานะ',
  code: 'รหัส',
  latency: 'เวลาตอบกลับ',
  timeBkk: 'เวลา (ไทย)',
  loggedErrorCol: 'ข้อผิดพลาดที่บันทึกในล็อกวันนี้',
  fileCol: 'ไฟล์',
  recentAlertsSummary: (n) => `การแจ้งเตือนสุขภาพระบบตั้งแต่รีสตาร์ต (${n} รายการ)`,
  alertCol: 'การแจ้งเตือน',
  severityCol: 'ระดับความรุนแรง',
  startedCol: 'เริ่มเมื่อ',
  resolvedCol: 'หายเมื่อ',
  activeLabel: 'กำลังเกิดอยู่',
  overTime: 'แนวโน้มตามช่วงเวลา',
  noMeasuredData: 'ยังไม่มีข้อมูลที่วัดได้สำหรับตัวชี้วัดนี้',
  chartHover: 'วางเมาส์หรือแตะที่แท่งกราฟเพื่อดูค่า (ดูตัวเลขละเอียดได้ในตารางด้านล่าง)',
  viewExactSeries: 'ดูตารางข้อมูลตามช่วงเวลาแบบละเอียด',
  zeroSearchTitle: 'คำค้นหารายวิชาที่ไม่พบผลลัพธ์',
  zeroSearchDesc: 'คำที่นักศึกษาพิมพ์ค้นหาในตัวเลือกวิชาแล้วได้ 0 ผลลัพธ์ เรียงตามจำนวนบัญชีที่ได้รับผลกระทบ เพื่อเติมรายวิชาที่ขาดได้เร็วขึ้น',
  searchBox: 'ช่องค้นหา',
  allSearchBoxes: 'ทุกตัวเลือกวิชา',
  searchedTerm: 'คำที่ค้นหา',
  affectedEst: 'ผู้ได้รับผลกระทบ (ประมาณ)',
  searchesCol: 'จำนวนครั้ง',
  lastSeenBkk: 'พบล่าสุด (ไทย)',
  noZeroSearches: 'ไม่มีการค้นหารายวิชาที่ไม่พบผลลัพธ์ในช่วงนี้',
  collectionOffShort: 'ปิดการเก็บข้อมูลชั่วคราวระหว่างรอประกาศความเป็นส่วนตัวฉบับปรับปรุง',
  missingDataTitle: 'ข้อมูลรายวิชาและเนื้อหาที่ยังขาด (จัดลำดับความสำคัญ)',
  missingDataDesc: 'คำขอที่นักศึกษาเปิดแล้วไม่พบสรุปคำบรรยาย คลิปบรรยาย แบบทดสอบ ข้อสอบจำลอง ตารางสอบ หรือหลักสูตร เรียงตามจำนวนบัญชีที่พบ',
  gapType: 'ประเภทข้อมูลที่ขาด',
  allGapTypes: 'ทุกประเภท',
  missingDataCol: 'ข้อมูลที่ขาด',
  hitsCol: 'จำนวนครั้ง',
  noMissingData: 'ไม่มีรายการข้อมูลที่ขาดในช่วงเวลานี้',
  errorHotspotsTitle: 'จุดที่เกิดข้อผิดพลาดบ่อย (สำหรับไล่แก้บั๊ก)',
  errorHotspotsDescPre: 'สรุปข้อผิดพลาด HTTP 5xx และ 4xx แยกตามเส้นทางและรหัสข้อผิดพลาด เทียบช่วง 5xx พุ่งกับรายการ ',
  errorHotspotsDescMid: ' ในไฟล์ ',
  errorHotspotsDescPost: ' เพื่อดู stack trace',
  severityFilter: 'ระดับข้อผิดพลาด',
  all4xx5xx: 'ทั้งหมด 4xx และ 5xx',
  only5xx: 'เฉพาะ 5xx (ฝั่งเซิร์ฟเวอร์)',
  only4xx: 'เฉพาะ 4xx (ฝั่งผู้ใช้/คำขอ)',
  errorCodeCol: 'รหัสข้อผิดพลาด',
  featureCol: 'ฟีเจอร์',
  countCol: 'จำนวนครั้ง',
  noErrors: 'ไม่พบข้อผิดพลาด 4xx/5xx ในช่วงเวลานี้',
  crashesTitle: 'การแครชฝั่งเว็บและแอป',
  crashesDescPre: 'สรุปอาการหน้าจอค้าง/แครชของ React และ JS error บนเว็บ iOS และ Android (ไม่ใช้ SDK ภายนอก ไม่มีข้อมูลส่วนตัว) ดูรายละเอียดใน ',
  crashesDescMid: ' ของไฟล์ ',
  platform: 'แพลตฟอร์ม',
  allPlatforms: 'ทุกแพลตฟอร์ม',
  errorCol: 'ข้อผิดพลาด',
  kindCol: 'ประเภท',
  screenCol: 'หน้าจอ',
  locationCol: 'ตำแหน่งโค้ด',
  noCrashes: 'ไม่พบอาการแครชฝั่งเว็บหรือแอปในช่วงเวลานี้',
  breakdownTitle: 'สรุปแยกตามหมวดหมู่',
  groupBy: 'จัดกลุ่มตาม',
  breakdownNote: 'ผู้ใช้ 1 คนอาจใช้งานหลายกลุ่ม จึงไม่ควรนำจำนวนผู้ใช้แต่ละแถวมาบวกกัน ตัวเลขทั้งหมดเป็นค่าประมาณแบบรวมกลุ่มไม่ใช่ข้อมูลรายบุคคล ส่วน "Unattributed" คือรายการที่ไม่มีหมวดหมู่ระบุไว้',
  visitorsCol: 'ผู้ใช้',
  errors5xxCol: '5xx',
  errorRateCol: 'อัตรา Error',
  aiCallsCol: 'เรียก AI',
  inputTokensCol: 'โทเค็นเข้า',
  outputTokensCol: 'โทเค็นออก',
  estUsdCol: 'ประมาณการ (USD)',
  plusUnpriced: ' + ยังไม่คิดราคา',
  noRecordsMatch: 'ไม่พบข้อมูลที่ตรงกับช่วงเวลาและตัวกรองนี้',
  notesTitle: 'วิธีอ่านตัวเลขในหน้านี้',
  note1: 'จำนวนผู้เข้าใช้งานเป็นค่าประมาณจำนวนบัญชีที่ล็อกอินแบบไม่ซ้ำ โดยใช้โครงสร้างนับแบบรวมกลุ่ม (คลาดเคลื่อนทางสถิติราว 3%) บัญชีเดียวเปิดหลายอุปกรณ์นับเป็น 1 และไม่นับผู้ไม่ล็อกอิน ระบบไม่เก็บอีเมล IP หรือคุกกี้ติดตามรายบุคคลในการวัดนี้',
  note2: (ce, lat) => `สถิติคำขอและข้อผิดพลาดนับเฉพาะทราฟฟิกที่ถึงเซิร์ฟเวอร์แอป (ไม่รวมไฟล์ภาพ/สคริปต์ ไฟล์อัปโหลด health check และหน้าสถิตินี้) 5xx คือข้อผิดพลาดฝั่งเซิร์ฟเวอร์ ส่วน 4xx (${ce} ครั้ง) แยกนับต่างหาก จุด Error เก็บเฉพาะรูปแบบเส้นทางและรหัสเครื่อง ไม่เก็บพารามิเตอร์หรือข้อมูลนักศึกษา เวลาตอบกลับเฉลี่ย: ${lat}`,
  notAvailable: 'ยังไม่มีข้อมูล',
  note3: 'คำค้นหารายวิชาที่ไม่พบผลลัพธ์เก็บเฉพาะจากตัวเลือกรายวิชาสาธารณะ (ไม่เก็บคำค้นในโน้ตส่วนตัว) โดยตัดอีเมล ลิงก์ และตัวเลขยาวออกก่อนสรุปรวม',
  note4: 'จำนวนการเรียก AI อ้างอิงจากบันทึกการใช้งานที่ผู้ให้บริการรายงาน ไม่รวมงานถอดเสียง/สรุปออฟไลน์หรือคำขอที่ล้มเหลวก่อนบันทึก ข้อมูล AI เก่าบางรายการระบุเฉพาะประเภทงานโดยไม่มีสาขา/รายวิชา',
  note5Pre: 'ค่าใช้จ่าย USD ประเมินจาก ',
  note5Link: 'อัตราค่าบริการ DeepSeek ปัจจุบัน',
  note5Mid: (checked, unpriced) => ` (ตรวจสอบเมื่อ ${checked}) ช่วงราคาครอบคลุมความต่างของแคชและช่วงเวลา Peak/Off-peak ไม่รวมการปรับราคาย้อนหลัง เครดิต หรือภาษี มี ${unpriced} คำขอที่ใช้ชื่อโมเดลที่ไม่รู้จักจึงยังไม่รวมในประมาณการ`,
  note6: (started) => `เริ่มเก็บสถิติเมื่อ: ${started} ช่วงเวลาก่อนหน้าจะไม่มีข้อมูลผู้เข้าชม/ข้อผิดพลาด ระบบเก็บข้อมูลย้อนหลัง 90 วัน สัปดาห์และเดือนแรก/สุดท้ายที่ตัดไม่เต็มช่วงจะนับเฉพาะวันที่เลือก`,
  notYet: 'ยังไม่เริ่ม',
  note7: (accounts) => `มี ${accounts} บัญชีที่เข้าสู่ระบบครั้งล่าสุดในช่วงเวลานี้ (ไม่ได้กรองตามตัวกรอง) ตัวเลขนี้ไม่ใช่สถิติย้อนหลัง หากบัญชีนั้นล็อกอินใหม่ในวันถัดไปจะย้ายไปนับในวันใหม่`,
  updatedAt: (ts) => `อัปเดตล่าสุด ${ts} (เวลาไทย)`,
  metricOptions: [
    ['loggedInUsers', 'ผู้ใช้ที่ล็อกอิน (ช่วงเวลาพีค)'],
    ['signups', 'บัญชีสมัครใหม่'],
    ['totalAccounts', 'บัญชีผู้ใช้ทั้งหมด (สะสม)'],
    ['active24h', 'ผู้ใช้งานรอบ 24 ชม.'],
    ['requests', 'จำนวนคำขอ'],
    ['aiCalls', 'การเรียกใช้ AI'],
    ['inputTokens', 'โทเค็นขาเข้า'],
    ['outputTokens', 'โทเค็นขาออก'],
    ['costHigh', 'เพดานค่าใช้จ่ายโดยประมาณ (USD)'],
    ['errorRate', 'อัตราข้อผิดพลาดเซิร์ฟเวอร์'],
  ],
  cfMetricOptions: [
    ['uniques', 'ผู้เข้าชมไม่ซ้ำผ่าน Edge (IP)'],
    ['requests', 'คำขอทั้งหมดผ่าน Edge'],
    ['status500', 'ข้อผิดพลาด Edge 500'],
    ['status5xx', 'ข้อผิดพลาด Edge 5xx ทั้งหมด'],
    ['status4xx', 'ข้อผิดพลาด Edge 4xx'],
    ['bytes', 'ปริมาณข้อมูล (Bandwidth)'],
  ],
  sysMetricOptions: [
    ['nodeCpuPct', 'Node CPU (%)'],
    ['eventLoopP95Ms', 'ความหน่วง Event-loop p95 (ms)'],
    ['hostCpuPct', 'Mac mini CPU (%)'],
    ['hostMemUsedPct', 'Mac mini RAM (%)'],
    ['reqPerMin', 'คำขอ API / นาที'],
    ['p95Ms', 'ความเร็วตอบกลับ API p95 (ms)'],
  ],
  gapLabels: {
    missing_lecture_recordings: 'ยังไม่มีคลิปบรรยาย',
    missing_lecture_summary: 'ยังไม่มีสรุปคำบรรยาย',
    missing_ondemand_video: 'ยังไม่มีลิงก์ RU On-Demand',
    missing_study_notes: 'ยังไม่มีเอกสารประกอบทางการ',
    missing_retake_offering: 'ยังไม่มีตารางสอบซ่อม',
    missing_exam_schedule: 'ยังไม่มีตารางสอบไล่ปกติ',
    missing_term_offerings: 'รายวิชาเปิดสอนในภาคนี้ว่าง',
    missing_curriculum: 'หลักสูตรยังไม่ยืนยัน/ยังไม่มีข้อมูล',
    missing_lecture_quizzes: 'ยังไม่มีแบบทดสอบจากคำบรรยาย',
    missing_course_mock: 'ยังไม่มีข้อสอบจำลองรายวิชา',
    missing_course_lookup: 'ค้นหารหัสวิชาไม่พบ (404)',
  },
  surfaceLabels: {
    term_courses: 'เลือกวิชาที่เรียนเทอมนี้',
    passed_courses: 'เพิ่มวิชาที่ผ่านแล้ว',
    study_notes: 'เอกสารประกอบทางการ',
  },
  crashKindLabels: {
    react_boundary: 'หน้าจอแครช (React UI)',
    window_error: 'ข้อผิดพลาด JS ที่ไม่ได้ดักจับ',
    unhandled_rejection: 'Promise rejection ที่ไม่ได้จัดการ',
  },
  platformLabels: {
    ios: 'แอป iOS',
    android: 'แอป Android',
    web: 'เว็บเบราว์เซอร์',
  },
  featureLabels: {
    'Trail & curriculum': 'เส้นทางสู่ปริญญาและหลักสูตร',
    'Courses & exams': 'รายวิชา ตารางเรียน และตารางสอบ',
    'Lectures & study notes': 'คำบรรยายและสรุปบทเรียน',
    'Study plan': 'แผนอ่านหนังสือ',
    'Materials & notes': 'คลังเอกสารและโน้ตส่วนตัว',
    'Quizzes & flashcards': 'ทดสอบและแฟลชการ์ด',
    'Mock exams': 'ข้อสอบจำลอง',
    'Reminders & calendar': 'เตือนความจำและปฏิทิน',
    'Account & settings': 'บัญชีและการตั้งค่า',
    'AI assistant': 'ผู้ช่วย AI',
    'Other': 'อื่น ๆ',
    'Unattributed': 'ไม่ระบุหมวดหมู่',
  },
  breakdownLabels: {
    major: 'สาขาวิชา',
    course: 'รายวิชา',
    feature: 'ฟีเจอร์ในแอป',
  },
};

export function statsCopy(lang: Lang): StatsCopy {
  return lang === 'th' ? TH : EN;
}
