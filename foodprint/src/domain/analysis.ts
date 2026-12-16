import { literal } from '../i18n';
import {t, formatNumber } from '../i18n';
import { mealExposures, evidenceContext } from './patternEvidence';
import { addDays, isDateKey, localDateKey } from './dates';
import { getIngredientInfo, ingredientCatalog, ingredientDisplayName } from './ingredients';
import { benjaminiHochberg, differenceInterval, fisherExact } from './statistics';
import { BUILT_IN_SYMPTOMS } from './symptoms';
import { compareSeverity, isSeverityCandidate } from './severity';
import { AnalysisResult, AppData, ComparisonExclusionReason, DayCheckIn, ExposureWindow, PatternComparisonDay, PatternResult } from './types';

export const MINIMUM_COMPLETE_DAYS = 14;
export const MINIMUM_COMPARISON_DAYS = 6;
/** Essential carrier ingredients that are useful in the diary but not sensible trigger hypotheses. */
const NON_ANALYSABLE_INGREDIENT_IDS = new Set(['water']);
interface Day {
  date: string;
  checkIn?: DayCheckIn;
  ingredients: Map<string, { name: string; confirmed: boolean }>;
  symptoms: Set<string>;
  firstExposure: Map<string, number>;
  symptomEvents: Map<string, { time: number; severity: number }[]>;
  unresolvedMeal: boolean;
}
interface Observation { date: string; exposed: boolean; confirmed: boolean; outcome: boolean; peakSeverity?: number; stress?: number; sleep?: number; complete: boolean }

const pct = (value: number) => formatNumber(value, { style: 'percent', maximumFractionDigits: 0 });
const difference = (rows: Observation[]) => {
  const exposed = rows.filter(row => row.exposed), unexposed = rows.filter(row => !row.exposed);
  return exposed.length && unexposed.length
    ? exposed.filter(row => row.outcome).length / exposed.length - unexposed.filter(row => row.outcome).length / unexposed.length
    : undefined;
};

/** Analyze daily observations only; logging the same symptom repeatedly cannot inflate n. */
export function analyzePatterns(data: AppData, options: { now?: Date; window?: ExposureWindow; includeInferred?: boolean } = {}): AnalysisResult {
  const today = localDateKey(options.now ?? new Date());
  const days = new Map<string, Day>();
  // Last check-in wins, including an explicit reversal to incomplete.
  const checkIns = new Map(data.checkIns.map(checkIn => [checkIn.date, checkIn]));
  const ensureDay = (date: string) => {
    if (!isDateKey(date) || date >= today) return undefined;
    const existing = days.get(date);
    if (existing) return existing;
    const day: Day = { date, checkIn: checkIns.get(date), ingredients: new Map(), symptoms: new Set(), firstExposure: new Map(), symptomEvents: new Map(), unresolvedMeal: false };
    days.set(date, day);
    return day;
  };
  for (const checkIn of checkIns.values()) {
    if (checkIn.complete) ensureDay(checkIn.date);
  }
  for (const meal of data.meals) {
    const day = ensureDay(localDateKey(meal.eatenAt));
    if (!day) continue;
    const exposures = mealExposures(meal);
    if (!exposures.length || meal.ingredients.some(item => item.confidence === 'inferred' && item.id.startsWith('custom-'))) day.unresolvedMeal = true;
    for (const ingredient of exposures) {
      if (!ingredient.id) continue;
      const previous = day.ingredients.get(ingredient.id);
      day.ingredients.set(ingredient.id, { name: ingredient.name, confirmed: ingredient.confidence === 'confirmed' || Boolean(previous?.confirmed) });
      day.firstExposure.set(ingredient.id, Math.min(day.firstExposure.get(ingredient.id) ?? Infinity, Date.parse(meal.eatenAt)));
    }
  }
  for (const symptom of data.symptoms) {
    const day = ensureDay(localDateKey(symptom.occurredAt));
    if (!day) continue;
    day.symptoms.add(symptom.symptomId);
    day.symptomEvents.set(symptom.symptomId, [...(day.symptomEvents.get(symptom.symptomId) ?? []), { time: Date.parse(symptom.occurredAt), severity: symptom.severity }]);
  }
  const ordered = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
  const definitions = new Map([...BUILT_IN_SYMPTOMS, ...data.customSymptoms].map(symptom => [symptom.id, symptom]));
  // Positive feelings are separate outcomes and never stand in for symptom-free days.
  const symptomIds = [...new Set(ordered.flatMap(day => [...day.symptoms]))].filter(id => definitions.has(id));
  const ingredientIds = [...new Set(ordered.flatMap(day => [...day.ingredients.keys()]))]
    .filter(id => !NON_ANALYSABLE_INGREDIENT_IDS.has(id));
  const names = new Map(ingredientCatalog.map(item => [item.id, item.name]));
  for (const day of ordered) for (const [id, value] of day.ingredients) names.set(id, value.name);
  const rows: PatternResult[] = [];
  const windows: ExposureWindow[] = options.window ? [options.window] : ['same-day', 'next-day'];
  const details = new Map<string, { enough: boolean; repeated: boolean; confounded: boolean; confirmedDifference?: number; completeRiskDifference: number; completeIntervalLower: number; confirmedCompleteExposedDays: number; severityEvidence: ReturnType<typeof compareSeverity> }>();

  for (const ingredientId of ingredientIds) for (const symptomId of symptomIds) for (const window of windows) {
    const comparisonDays: PatternComparisonDay[] = [];
    const observations: Observation[] = ordered.flatMap(day => {
      const symptomDate = window === 'same-day' ? day.date : addDays(day.date, 1);
      const outcomeDay = window === 'same-day' ? day : days.get(symptomDate);
      const exposure = day.ingredients.get(ingredientId);
      const exclude = (...reasons: ComparisonExclusionReason[]): Observation[] => {
        comparisonDays.push({ date: day.date, symptomDate, exposed: Boolean(exposure), symptom: false, included: false, reasons });
        return [];
      };
      if (!outcomeDay) return exclude(symptomDate >= today ? 'following-day-not-finished' : 'missing-following-day');
      if (day.unresolvedMeal || outcomeDay.unresolvedMeal) return exclude(...(day.unresolvedMeal ? ['unresolved-food-day' as const] : []), ...(outcomeDay.unresolvedMeal && outcomeDay !== day ? ['unresolved-feeling-day' as const] : []));
      const events = (outcomeDay.symptomEvents.get(symptomId) ?? []).filter(event => window !== 'same-day' || !exposure || event.time >= (day.firstExposure.get(ingredientId) ?? Infinity));
      const outcome = events.length > 0;
      const peakSeverity = events.reduce<number | undefined>((peak, event) => Number.isInteger(event.severity) && event.severity >= 1 && event.severity <= 5 ? Math.max(peak ?? 0, event.severity) : peak, undefined);
      const exposureDayComplete = Boolean(day.checkIn?.complete);
      const outcomeDayComplete = Boolean(outcomeDay.checkIn?.complete && outcomeDay.checkIn.trackedSymptomIds?.includes(symptomId));
      // An explicitly logged symptom is usable even before the daily check-in.
      // Absence is usable only when the user confirmed that this feeling was tracked.
      if (!outcome && !outcomeDayComplete) return exclude(events.length === 0 && exposure && window === 'same-day' && (outcomeDay.symptomEvents.get(symptomId)?.length ?? 0) > 0 ? 'feeling-before-food-unreviewed' : 'feeling-unconfirmed');
      // Presence of an ingredient can be used from an unfinished day; absence cannot.
      if (!exposure && !exposureDayComplete) return exclude('food-day-unfinished');
      // An uncertain exposure cannot become an unexposed control in confirmed-only mode.
      if (options.includeInferred === false && exposure && !exposure.confirmed) return exclude('ingredient-unconfirmed');
      comparisonDays.push({ date: day.date, symptomDate, exposed: Boolean(exposure), symptom: outcome, included: true, reasons: [] });
      return [{ date: day.date, exposed: Boolean(exposure), confirmed: Boolean(exposure?.confirmed), outcome, peakSeverity, stress: outcomeDay.checkIn?.stress, sleep: outcomeDay.checkIn?.sleepHours, complete: exposureDayComplete && outcomeDayComplete }];
    });
    const exposed = observations.filter(row => row.exposed), unexposed = observations.filter(row => !row.exposed);
    // Still include sparse hypotheses in correction; do not select tests by their outcomes.
    if (!exposed.length || !unexposed.length) continue;
    const a = exposed.filter(row => row.outcome).length, c = unexposed.filter(row => row.outcome).length;
    const confirmedExposedDays = exposed.filter(row => row.confirmed).length;
    const exposedRate = a / exposed.length, unexposedRate = c / unexposed.length, riskDifference = exposedRate - unexposedRate;
    const interval = differenceInterval(a, exposed.length, c, unexposed.length);
    const lowStress = observations.filter(row => row.stress !== undefined && row.stress <= 3);
    const lowStressRiskDifference = lowStress.filter(row => row.exposed).length >= 3 && lowStress.filter(row => !row.exposed).length >= 3 ? difference(lowStress) : undefined;
    const stressKnownExposed = exposed.filter(row => row.stress !== undefined), stressKnownUnexposed = unexposed.filter(row => row.stress !== undefined);
    const stressDifference = stressKnownExposed.length && stressKnownUnexposed.length ? stressKnownExposed.filter(row => row.stress! >= 4).length / stressKnownExposed.length - stressKnownUnexposed.filter(row => row.stress! >= 4).length / stressKnownUnexposed.length : 0;
    const stressConfounded = Math.abs(stressDifference) >= 0.3 || (lowStressRiskDifference !== undefined && riskDifference - lowStressRiskDifference >= 0.2);
    // Sleep is the night before the outcome day, matching the daily check-in question.
    const sleepExposed = exposed.filter(row => row.sleep !== undefined), sleepUnexposed = unexposed.filter(row => row.sleep !== undefined);
    const rested = observations.filter(row => row.sleep !== undefined && row.sleep >= 7);
    const restedRiskDifference = rested.filter(row => row.exposed).length >= 3 && rested.filter(row => !row.exposed).length >= 3 ? difference(rested) : undefined;
    const mean = (rows: Observation[]) => rows.reduce((sum, row) => sum + row.sleep!, 0) / rows.length;
    const sleepImbalance = sleepExposed.length >= 3 && sleepUnexposed.length >= 3 && Math.abs(mean(sleepExposed) - mean(sleepUnexposed)) >= 1.5;
    const sleepConfounded = sleepImbalance || (restedRiskDifference !== undefined && riskDifference - restedRiskDifference >= 0.2);
    const confounded = stressConfounded || sleepConfounded;
    const completeObservations = observations.filter(row => row.complete);
    const completeExposed = completeObservations.filter(row => row.exposed), completeUnexposed = completeObservations.filter(row => !row.exposed);
    const completeA = completeExposed.filter(row => row.outcome).length, completeC = completeUnexposed.filter(row => row.outcome).length;
    const completeRiskDifference = completeExposed.length && completeUnexposed.length ? completeA / completeExposed.length - completeC / completeUnexposed.length : 0;
    const completeInterval = completeExposed.length && completeUnexposed.length ? differenceInterval(completeA, completeExposed.length, completeC, completeUnexposed.length) : [-1, 1] as [number, number];
    const confirmedCompleteExposedDays = completeExposed.filter(row => row.confirmed).length;
    const confirmedDifference = difference(completeObservations.filter(row => !row.exposed || row.confirmed));
    const severityEvidence = compareSeverity(observations);
    const severity = severityEvidence.comparison;
    const coOccursWith = ingredientIds.filter(otherId => {
      if (otherId === ingredientId) return false;
      const either = observations.filter(row => row.exposed || days.get(row.date)?.ingredients.has(otherId));
      const both = observations.filter(row => row.exposed && days.get(row.date)?.ingredients.has(otherId));
      return both.length >= 3 && either.length > 0 && both.length / either.length >= 0.8;
    }).map(id => ingredientDisplayName(id, names.get(id) ?? id));
    let exposureRuns = 0;
    let previousExposed = false;
    for (const row of completeObservations) {
      if (row.exposed && !previousExposed) exposureRuns++;
      previousExposed = row.exposed;
    }
    const repeated = exposureRuns >= 3;
    const enough = completeObservations.length >= MINIMUM_COMPLETE_DAYS && completeExposed.length >= MINIMUM_COMPARISON_DAYS && completeUnexposed.length >= MINIMUM_COMPARISON_DAYS;
    const symptom = definitions.get(symptomId)!;
    const ingredientName = ingredientDisplayName(ingredientId, names.get(ingredientId) ?? ingredientId);
    const id = `${ingredientId}:${symptomId}:${window}`;
    const cautions = ['An association cannot establish an intolerance or cause. Other foods, timing, illness, medication and menstrual changes can affect symptoms.'];
    const unfinishedRows = observations.filter(row => !row.complete).length;
    if (unfinishedRows) cautions.push(t("{0} comparison day{1} use explicitly logged food or symptoms from an unfinished day. Bellywise uses what was present but never assumes an unlogged ingredient or symptom was absent.", [unfinishedRows, unfinishedRows === 1 ? '' : 's']));
    if (ordered.some(day => day.unresolvedMeal)) cautions.push('Days containing unresolved meal names or meals with no ingredients are excluded. Review those entries so hidden ingredients are not treated as absent.');
    if (!enough) cautions.push(t("Keep logging: this comparison needs at least {0} complete days, including {1} with and {2} without this ingredient.", [MINIMUM_COMPLETE_DAYS, MINIMUM_COMPARISON_DAYS, MINIMUM_COMPARISON_DAYS]));
    if (confirmedExposedDays < exposed.length) cautions.push(t("{0} exposure days rely on recipe estimates or derived components. A label or recipe check can strengthen direct ingredient evidence; estimated component amounts remain uncertain.", [exposed.length - confirmedExposedDays]));
    if (coOccursWith.length) cautions.push(t("Usually logged together with {0}. These entries cannot separate their individual contributions.", [coOccursWith.slice(0, 4).join(', ')]));
    if (stressConfounded) cautions.push('Stress differs between the comparison groups, or the pattern weakens on lower-stress days. This may explain part of the association.');
    if (lowStressRiskDifference === undefined) cautions.push('There are not enough lower-stress days in both groups to check whether the pattern persists with similar stress.');
    if (sleepConfounded) cautions.push('Sleep differs substantially between the groups, or the link weakens after nights with at least seven hours of sleep. Confidence is reduced because sleep may explain part of the pattern.');
    if (restedRiskDifference === undefined) cautions.push('More recorded sleep is needed in both groups to check the pattern after similar nights. Missing sleep is never assumed to be normal.');
    if (severityEvidence.confounded && isSeverityCandidate(severity)) cautions.push('The intensity difference becomes smaller on lower-stress days or after nights with at least seven hours of sleep. These factors may explain some of the stronger feelings.');
    if (!repeated) cautions.push('Exposure is concentrated in fewer than three separate runs of days. A change over time could explain the pattern.');
    if (window === 'same-day') cautions.push('Same-day analysis counts this feeling only when it was logged at or after the first recorded exposure that day. Recorded times may be approximate, and the diary cannot tell whether a feeling was new, continuing, or caused by the food.');
    else cautions.push('Next-day analysis compares consecutive calendar days, not a fixed number of hours. Foods eaten on the symptom day may also contribute.');
    rows.push({
      id, ingredientId, ingredientName, symptomId, symptomName: symptom.name, symptomKind: symptom.kind,
      window, windowLabel: window === 'same-day' ? 'Later the same day' : 'Following calendar day',
      exposedDays: exposed.length, unexposedDays: unexposed.length, exposedSymptomDays: a, unexposedSymptomDays: c,
      comparisonDays,
      exposedRate, unexposedRate, riskDifference, interval,
      pValue: completeExposed.length && completeUnexposed.length ? fisherExact(completeA, completeExposed.length - completeA, completeC, completeUnexposed.length - completeC) : 1, adjustedPValue: 1,
      status: enough ? 'exploratory' : 'not-enough-data',
      severity,
      headline: t("{0} & {1}", [literal(ingredientName), symptom.name]),
      summary: t("{0} was logged on {1} of days with {2} and {3} of days without it{4}.", [symptom.name, pct(exposedRate), literal(ingredientName.toLowerCase()), pct(unexposedRate), window === 'next-day' ? ', looking at the following day' : '']),
      cautions, coOccursWith, inferredFraction: 1 - confirmedExposedDays / exposed.length, confirmedExposedDays, lowStressRiskDifference, restedRiskDifference,
      evidenceContext: symptom.kind === 'positive' ? 'This describes a positive feeling in your diary. It does not establish that a food improves health or is safe for an allergy.' : evidenceContext(ingredientId, ingredientName),
      interpretationConfidence: ingredientId.startsWith('food:') ? 'whole-product' : ['not-common', 'unknown'].includes(getIngredientInfo(ingredientId, ingredientName).triggerLevel) ? 'limited' : 'context-supported',
      contextSummary: 'Stress and sleep are checked as possible alternative explanations. Seven hours is a comparison threshold, not a personal sleep target. Notes remain available for you and your clinician; their wording does not silently change the calculations.',
    });
    details.set(id, { enough, repeated, confounded, confirmedDifference, completeRiskDifference, completeIntervalLower: completeInterval[0], confirmedCompleteExposedDays, severityEvidence });
  }
  // Both prespecified questions join one correction family before selection.
  // Missing rating comparisons have p=1; we don't remove tests by their outcome.
  const adjusted = benjaminiHochberg(rows.flatMap(row => [row.pValue, row.severity!.pValue]));
  rows.forEach((row, index) => {
    row.adjustedPValue = adjusted[index * 2];
    const severity = row.severity!;
    severity.adjustedPValue = adjusted[index * 2 + 1];
    const detail = details.get(row.id)!;
    if (detail.enough && detail.repeated && !detail.confounded && detail.confirmedCompleteExposedDays >= MINIMUM_COMPARISON_DAYS && detail.completeRiskDifference >= 0.2 && detail.completeIntervalLower > 0 && row.adjustedPValue <= 0.05 && (detail.confirmedDifference ?? 0) >= 0.2) row.status = 'emerging';
    row.frequencyStatus = row.status;
    const { complete, confirmed, confounded } = detail.severityEvidence;
    const severityEnough = detail.enough && complete.exposedDays >= MINIMUM_COMPARISON_DAYS && complete.unexposedDays >= MINIMUM_COMPARISON_DAYS;
    severity.status = severityEnough ? 'exploratory' : 'not-enough-data';
    if (isSeverityCandidate(severity) && severityEnough && detail.repeated && !detail.confounded && !confounded && confirmed.exposedDays >= MINIMUM_COMPARISON_DAYS && (complete.difference ?? 0) >= 1 && complete.probabilityOfHigher >= .65 && (confirmed.difference ?? 0) >= 1 && confirmed.probabilityOfHigher >= .65 && severity.adjustedPValue <= .05) severity.status = 'emerging';
    const frequencyCandidate = row.riskDifference > 0 && row.exposedSymptomDays >= 2;
    const severityCandidate = isSeverityCandidate(severity);
    row.signal = frequencyCandidate && severityCandidate ? 'both' : severityCandidate ? 'severity' : 'frequency';
    const strength = { 'not-enough-data': 0, exploratory: 1, emerging: 2 };
    if (severityCandidate && (!frequencyCandidate || strength[severity.status] > strength[row.status])) row.status = severity.status;
    if (severityCandidate) {
      const intensitySummary = t("On days {0} was logged, its strongest daily rating averaged {1}/5 with {2} and {3}/5 without it{4}.", [t(row.symptomName).toLowerCase(), formatNumber(severity.exposedAverage!, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), literal(row.ingredientName.toLowerCase()), formatNumber(severity.unexposedAverage!, { minimumFractionDigits: 1, maximumFractionDigits: 1 }), row.window === 'next-day' ? ', using ratings from the following day' : '']);
      row.summary = row.signal === 'both' ? `${row.summary} ${intensitySummary}` : intensitySummary;
    }
  });
  // Correction happens before window selection or display filtering.
  const best = new Map<string, PatternResult>();
  const rank = (row: PatternResult) => (row.status === 'emerging' ? 4 : row.status === 'exploratory' ? 2 : 0) + Math.max(0, row.riskDifference, isSeverityCandidate(row.severity) ? (row.severity!.difference ?? 0) / 4 : 0) + (1 - Math.min(row.adjustedPValue, isSeverityCandidate(row.severity) ? row.severity!.adjustedPValue : 1)) * .1;
  for (const row of rows) {
    if (!(row.riskDifference > 0 && row.exposedSymptomDays >= 2) && !isSeverityCandidate(row.severity)) continue;
    const key = `${row.ingredientId}:${row.symptomId}`, previous = best.get(key);
    if (!previous || rank(row) > rank(previous)) best.set(key, row);
  }
  // Decreased negative symptoms are not promoted as evidence that a food is protective.
  const patterns = [...best.values()].filter(row => (row.riskDifference > 0 && row.exposedSymptomDays >= 2) || isSeverityCandidate(row.severity)).sort((a, b) => rank(b) - rank(a));
  const completeDays = ordered.filter(day => day.checkIn?.complete).length;
  const legacyDays = ordered.filter(day => day.checkIn?.complete && !day.checkIn.trackedSymptomIds).length;
  return {
    patterns, completeDays, minimumDays: MINIMUM_COMPLETE_DAYS,
    message: legacyDays > 0 ? t("{0} complete day{1} need{2} review of which feelings were tracked. Re-save those daily check-ins to use them in patterns. A feeling that was not tracked never counts as absent.", [legacyDays, legacyDays === 1 ? '' : 's', legacyDays === 1 ? 's' : '']) : completeDays < MINIMUM_COMPLETE_DAYS
      ? t("{0} of {1} complete past days logged. Logged food-and-symptom events from unfinished days can still contribute, but only a completed check-in can confirm that a symptom was absent.", [completeDays, MINIMUM_COMPLETE_DAYS])
      : 'Patterns use logged food-and-symptom events and completed check-ins. Only completed days can provide symptom-free comparisons; consider every observation with a qualified clinician.',
  };
}
