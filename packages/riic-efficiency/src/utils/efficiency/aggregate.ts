import type {
  CluePreference,
  DailyOutput,
  EfficiencyPlanResult,
  FacilityEfficiencyResult,
  ProductionValue,
} from "../../types/efficiency";
import type { ScheduleDocument } from "../../types/schedule";
import { CREDIT_BASE_DAILY, DAILY_OUTPUT_ORDER, EPSILON } from "./model";
import { DEFAULT_RULESET, type EfficiencyRuleset } from "./baseRules";
import { canonicalResourceKey } from "../schedule";

function cluePreferenceRank(preference: CluePreference): number {
  if (typeof preference === "number") return preference;
  return preference === "unowned" ? 8 : 9;
}

function sortedCluePreferences(
  preferences: Iterable<CluePreference>,
): CluePreference[] {
  return [...new Set(preferences)].sort(
    (left, right) => cluePreferenceRank(left) - cluePreferenceRank(right),
  );
}

interface ProductionTotals {
  first: FacilityEfficiencyResult;
  basePerCycle: number;
  actualPerCycle: number;
  effectivePerCycle: number;
  conversion?: ProductionValue["conversion"];
  cluePreferences: CluePreference[];
  baseMaterialsPerCycle: Record<string, number>;
  materialsPerCycle: Record<string, number>;
  effectiveMaterialsPerCycle: Record<string, number>;
}

function addMaterials(
  totals: Record<string, number>,
  rates: Record<string, number> | undefined,
  durationHours: number,
) {
  for (const [material, amount] of Object.entries(rates ?? {})) {
    const resource = canonicalResourceKey(material);
    totals[resource] = (totals[resource] ?? 0) + amount * durationHours;
  }
}

function addProduction(
  products: Map<string, ProductionTotals>,
  result: FacilityEfficiencyResult,
  durationHours: number,
) {
  const { production } = result;
  if (!production) return;
  const product = canonicalResourceKey(production.product);
  let totals = products.get(product);
  if (!totals) {
    totals = {
      first: result,
      basePerCycle: 0,
      actualPerCycle: 0,
      effectivePerCycle: 0,
      cluePreferences: [],
      baseMaterialsPerCycle: {},
      materialsPerCycle: {},
      effectiveMaterialsPerCycle: {},
    };
    products.set(product, totals);
  }
  totals.conversion ??= production.conversion;
  totals.cluePreferences.push(
    ...(production.cluePreferences ?? result.cluePreferences ?? []),
  );
  totals.basePerCycle += production.baseAmountPerHour * durationHours;
  totals.actualPerCycle += production.amountPerHour * durationHours;
  totals.effectivePerCycle +=
    (production.effectiveAmountPerHour ?? production.amountPerHour) *
    durationHours;
  addMaterials(
    totals.baseMaterialsPerCycle,
    production.baseMaterialPerHour ?? production.materialPerHour,
    durationHours,
  );
  addMaterials(
    totals.materialsPerCycle,
    production.materialPerHour,
    durationHours,
  );
  addMaterials(
    totals.effectiveMaterialsPerCycle,
    production.effectiveMaterialPerHour ?? production.materialPerHour,
    durationHours,
  );
}

function materialRates(
  totals: Record<string, number>,
  totalHours: number,
): Record<string, number> {
  return Object.fromEntries(
    Object.entries(totals).map(([material, amount]) => [
      material,
      amount / totalHours,
    ]),
  );
}

function dailyProduction(
  product: string,
  totals: ProductionTotals,
  totalHours: number,
  source?: ProductionValue,
): ProductionValue {
  const baseAmountPerHour = totals.basePerCycle / totalHours;
  const amountPerHour = totals.actualPerCycle / totalHours;
  const effectiveAmountPerHour = totals.effectivePerCycle / totalHours;
  const baseMaterialPerHour = materialRates(
    totals.baseMaterialsPerCycle,
    totalHours,
  );
  const materialPerHour = materialRates(totals.materialsPerCycle, totalHours);
  const effectiveMaterialPerHour = materialRates(
    totals.effectiveMaterialsPerCycle,
    totalHours,
  );
  const includeEffective =
    source?.effectiveAmountPerHour !== undefined ||
    Math.abs(effectiveAmountPerHour - amountPerHour) > EPSILON;
  return {
    ...source,
    product,
    ...(totals.cluePreferences.length > 0
      ? { cluePreferences: sortedCluePreferences(totals.cluePreferences) }
      : {}),
    ...(totals.conversion ? { conversion: totals.conversion } : {}),
    baseAmountPerHour,
    baseAmountPerDay: baseAmountPerHour * 24,
    ...(Object.keys(baseMaterialPerHour).length > 0
      ? { baseMaterialPerHour }
      : {}),
    amountPerHour,
    amountPerDay: amountPerHour * 24,
    ...(Object.keys(materialPerHour).length > 0 ? { materialPerHour } : {}),
    ...(includeEffective
      ? {
          effectiveAmountPerHour,
          effectiveAmountPerDay: effectiveAmountPerHour * 24,
          ...(Object.keys(effectiveMaterialPerHour).length > 0
            ? { effectiveMaterialPerHour }
            : {}),
        }
      : {}),
  };
}

export function aggregateDaily(
  plans: EfficiencyPlanResult[],
  totalHours: number,
): FacilityEfficiencyResult[] {
  if (totalHours <= EPSILON) return plans[0]?.facilities.slice() ?? [];

  const byFacility = new Map<
    string,
    { first: FacilityEfficiencyResult; products: Map<string, ProductionTotals> }
  >();
  for (const { facilities, durationHours } of plans) {
    for (const result of facilities) {
      const { id } = result.facility;
      let group = byFacility.get(id);
      if (!group) {
        group = { first: result, products: new Map() };
        byFacility.set(id, group);
      }
      addProduction(group.products, result, durationHours);
    }
  }
  return [...byFacility.values()].flatMap(({ first, products }) => {
    if (products.size === 0) return [first];
    return Array.from(products, ([product, totals]) => {
      const production = dailyProduction(
        product,
        totals,
        totalHours,
        totals.first.production,
      );
      return {
        ...totals.first,
        ...(production.cluePreferences
          ? { cluePreferences: production.cluePreferences }
          : {}),
        production,
      };
    });
  });
}

export function aggregateDailyProductions(
  plans: EfficiencyPlanResult[],
  totalHours: number,
): ProductionValue[] {
  if (totalHours <= EPSILON) return [];

  const products = new Map<string, ProductionTotals>();
  for (const { facilities, durationHours } of plans) {
    for (const result of facilities) {
      addProduction(products, result, durationHours);
    }
  }
  return Array.from(products, ([product, totals]) =>
    dailyProduction(product, totals, totalHours),
  );
}

function selectedDailyAmount(production: ProductionValue): number {
  return production.effectiveAmountPerDay ?? production.amountPerDay;
}

export function aggregateDailyOutputs(
  document: ScheduleDocument,
  productions: ProductionValue[],
  ruleset: EfficiencyRuleset = DEFAULT_RULESET,
): DailyOutput[] {
  const gross = new Map<string, number>();
  const materials = new Map<string, number>();
  productions.forEach((production) => {
    const product = canonicalResourceKey(production.product);
    if (product !== "线索") {
      gross.set(product, selectedDailyAmount(production));
    }
    const rates =
      production.effectiveMaterialPerHour ?? production.materialPerHour ?? {};
    Object.entries(rates).forEach(([material, rate]) => {
      const resource = canonicalResourceKey(material);
      materials.set(resource, (materials.get(resource) ?? 0) + rate * 24);
    });
  });
  const dormitoryCredit = document.layout
    .filter((entry) => entry.type === "dormitory")
    .reduce(
      (total, entry) => total + Math.floor(10 + (entry.level * 1000) / 125),
      0,
    );
  const clue = productions.find(
    (production) => canonicalResourceKey(production.product) === "线索",
  );
  gross.set(
    "信用",
    CREDIT_BASE_DAILY +
      dormitoryCredit +
      (clue ? selectedDailyAmount(clue) * ruleset.creditPerClue : 0),
  );

  const grossOutputs = DAILY_OUTPUT_ORDER.flatMap((product) => {
    const amountPerDay = gross.get(product);
    return amountPerDay === undefined || Math.abs(amountPerDay) <= EPSILON
      ? []
      : [{ product, kind: "production" as const, amountPerDay }];
  });
  const netOutputs = Array.from(materials, ([product, consumed]) => ({
    product,
    kind: "net" as const,
    amountPerDay: (gross.get(product) ?? 0) + consumed,
    consumed,
  }))
    .filter(
      (output) =>
        output.consumed < -EPSILON && Math.abs(output.amountPerDay) > EPSILON,
    )
    .sort(
      (left, right) =>
        (DAILY_OUTPUT_ORDER.indexOf(left.product) < 0
          ? DAILY_OUTPUT_ORDER.length
          : DAILY_OUTPUT_ORDER.indexOf(left.product)) -
          (DAILY_OUTPUT_ORDER.indexOf(right.product) < 0
            ? DAILY_OUTPUT_ORDER.length
            : DAILY_OUTPUT_ORDER.indexOf(right.product)) ||
        left.product.localeCompare(right.product),
    )
    .map(({ product, kind, amountPerDay }) => ({
      product,
      kind,
      amountPerDay,
    }));
  return [...grossOutputs, ...netOutputs];
}
