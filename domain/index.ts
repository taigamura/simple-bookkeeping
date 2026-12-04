/** Domain layer public surface — types, formatting, aggregation, input rules. */
export type {
  TxType,
  Repeat,
  WeekendShift,
  Transaction,
  RecurrenceDate,
  RecurrenceOccurrence,
  RecurrenceRule,
  Ledger,
  Currency,
  YM,
} from './types';
export {
  DEFAULT_EXP_CATS,
  DEFAULT_INC_CATS,
  DEFAULT_CURRENCY,
} from './defaults';
export { yen, signed, code, stamp, MINUS } from './format';
export { emojiFor, FALLBACK_EMOJI } from './emoji';
export {
  monthEntries,
  dayEntries,
  dayNet,
  income,
  expense,
  net,
  signedAmount,
  makeEntry,
  updateEntry,
  removeEntry,
  uid,
  type EntryDraft,
} from './entries';
export {
  daysInMonth,
  firstWeekday,
  shiftMonth,
  clampDay,
  WEEKDAYS,
  WEEKDAY_ABBR,
  MONTH_NAMES,
  dayLabel,
  CALENDAR_VIEWS,
  isCalendarView,
  type CalendarView,
} from './calendar';
export {
  categoryBreakdown,
  splitProportions,
  SUMMARY_GRANULARITIES,
  isSummaryGranularity,
  periodEntries,
  periodKey,
  periodLabel,
  periodMonths,
  shiftPeriod,
  type CategorySlice,
  type Split,
  type SummaryGranularity,
} from './summary';
export {
  activeRecurrences,
  saveLedgerItem,
  entriesForMonth,
  deleteLedgerItem,
  entriesThrough,
  type ActiveRecurrence,
} from './recurrence';
export {
  CURRENCIES,
  addCategory,
  removeCategory,
  moveCategory,
  promoteCategory,
} from './categories';
export {
  setBudget,
  clearBudget,
  hasAnyBudget,
  budgetRemaining,
  pruneBudgets,
  isBudgetActive,
  getRemainingBudget,
  type Budgets,
} from './budgets';
export {
  decodeZaimBytes,
  parseZaimCsv,
  serializeZaimCsv,
  zaimImportAdapter,
  type ZaimExisting,
  type ZaimImportResult,
  type ZaimSkipReason,
  type ZaimSkipTally,
} from './zaim';
export {
  validateFinancialRow,
  type FinancialRow,
  type FinancialRowInvalidReason,
  type FinancialRowValidation,
} from './financialRow';
export {
  previewImport,
  previewImportBytes,
  applyImport,
  applyImportPreview,
  sourceFingerprint,
  type ImportAdapter,
  type ImportDetection,
  type NormalizedImportRow,
  type AdapterParseResult,
  type ImportPreview,
  type ImportState,
  type ImportSkipReason,
  type ImportSkipTally,
} from './importPipeline';
export {
  decodeMoneyforwardMeBytes,
  moneyforwardMeImportAdapter,
} from './moneyforward';
export {
  decodeOkaneRecoBytes,
  okaneRecoImportAdapter,
} from './okaneReco';
export {
  pressKey,
  amountValue,
  AMOUNT_MAX_DIGITS,
  type KeypadKey,
} from './keypad';
export {
  sampleLedger,
  SAMPLE_MONTH,
  SAMPLE_SELECTED_DAY,
  type SampleLedger,
} from './sampleData';
export {
  DEFAULT_MOMENTS,
  FIRST_ENTRY_KEY,
  STREAK_DAYS,
  detectOpenMilestones,
  detectSaveMilestones,
  monthKey,
  normalizeMoments,
  streakEndingOn,
  type Milestone,
  type MomentsState,
} from './milestones';
