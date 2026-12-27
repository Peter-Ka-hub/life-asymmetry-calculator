export type OptionMode = 'certain' | 'scenarios';
export type SafetyFlag = 'ok' | 'unacceptableHarm' | 'needsVerification';
export type Reversibility = 'easy' | 'costly' | 'hard';

export interface ScenarioInput {
  id: string;
  label: string;
  outcome: number;
  probability: string | null;
}

export interface OptionInput {
  id: string;
  name: string;
  isBase: boolean;
  isSelectable: boolean;
  upfrontCost: number;
  mode: OptionMode;
  scenarios: ScenarioInput[];
  safetyFlag?: SafetyFlag;
  reversibility?: Reversibility | null;
  nonMonetaryNote?: string;
}

export interface DecisionInput {
  title?: string;
  horizonMonths: number | null;
  maxBudget: number | null;
  maxAcceptableLoss: number | null;
  options: OptionInput[];
}

export type ValidationErrorCode =
  | 'INVALID_OPTIONS_COUNT'
  | 'INVALID_BASE_COUNT'
  | 'NON_SELECTABLE_ALTERNATIVE'
  | 'EMPTY_OPTION_ID'
  | 'DUPLICATE_OPTION_ID'
  | 'EMPTY_OPTION_NAME'
  | 'DUPLICATE_OPTION_NAME'
  | 'INVALID_OPTION_MODE'
  | 'INVALID_SAFETY_FLAG'
  | 'INVALID_REVERSIBILITY'
  | 'INVALID_SCENARIOS_COUNT'
  | 'EMPTY_SCENARIO_ID'
  | 'DUPLICATE_SCENARIO_ID'
  | 'INVALID_NUMBER'
  | 'NON_INTEGER_PLN'
  | 'NEGATIVE_VALUE'
  | 'OUT_OF_RANGE_PLN'
  | 'INVALID_HORIZON_MONTHS'
  | 'INVALID_PROBABILITY'
  | 'PROBABILITY_OUT_OF_RANGE'
  | 'MIXED_PROBABILITIES'
  | 'PROBABILITY_SUM_NOT_100';

export interface ValidationError {
  code: ValidationErrorCode;
  path: string;
  message: string;
}

export type WarningCode = 'LONG_HORIZON' | 'NO_SHARED_STATES';

export interface DecisionWarning {
  code: WarningCode;
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: DecisionWarning[];
}

export type OptionStatus = 'feasible' | 'needsVerification' | 'excluded';
export type ExclusionReason = 'budget' | 'lossLimit' | 'unacceptableHarm';
export type GlRatioStatus = 'ok' | 'notDefined' | 'notApplicable';
export type OpportunityCostStatus = 'computed' | 'notApplicable' | 'unknown';
export type NearThresholdReason = 'deltaRoundsToZero' | 'probabilityWithinTwoPoints';

export interface GlRatioResult {
  status: GlRatioStatus;
  value: string | null;
}

export interface ScenarioEvaluation {
  id: string;
  label: string;
  outcome: string;
  net: string;
  relativeToReference: string;
  probability: string | null;
  isReachable: boolean;
  isTinyPositiveProbability: boolean;
}

export type ThresholdDomainStatus = 'inDomain' | 'outOfDomain';
export type ProbabilityAdvantageDirection = 'above' | 'below';
export type OutOfDomainDominance = 'optionAlwaysBetter' | 'targetAlwaysBetter';

export interface ProbabilityThreshold {
  targetOptionId: string;
  targetOptionName: string;
  targetOptionIds: string[];
  targetOptionNames: string[];
  targetEv: string;
  scenarioId: string;
  scenarioLabel: string;
  complementScenarioId: string;
  complementScenarioLabel: string;
  status: ThresholdDomainStatus;
  thresholdPercent: string | null;
  complementThresholdPercent: string | null;
  advantageDirection: ProbabilityAdvantageDirection;
  outOfDomainDominance: OutOfDomainDominance | null;
}

export interface UpfrontCostThreshold {
  targetOptionId: string;
  targetOptionName: string;
  targetOptionIds: string[];
  targetOptionNames: string[];
  targetEv: string;
  algebraicTiePln: string;
  tieStatus: ThresholdDomainStatus;
  firstStrictAdvantagePln: string | null;
  strictAdvantageStatus: ThresholdDomainStatus;
}

export interface LimitThreshold {
  currentLimit: string;
  requiredLimit: string;
  deficit: string;
}

export interface OptionThresholds {
  probabilityVsBase: ProbabilityThreshold | null;
  probabilityVsBestCompetitor: ProbabilityThreshold | null;
  upfrontCostVsBestCompetitor: UpfrontCostThreshold | null;
  budgetLimit: LimitThreshold | null;
  lossLimit: LimitThreshold | null;
}

export interface OptionEvaluation {
  id: string;
  name: string;
  isBase: boolean;
  isSelectable: boolean;
  mode: OptionMode;
  upfrontCost: string;
  safetyFlag: SafetyFlag;
  reversibility: Reversibility | null;
  nonMonetaryNote: string;
  status: OptionStatus;
  isFeasibleConfirmed: boolean;
  exclusionReasons: ExclusionReason[];
  requiredCash: string;
  budgetDeficit: string | null;
  worstNetLoss: string;
  lossLimitDeficit: string | null;
  hasProbabilities: boolean;
  isUncertain: boolean;
  scenarios: ScenarioEvaluation[];
  ev: string | null;
  evVsBase: string | null;
  minNet: string;
  maxNet: string;
  worstAbsoluteNet: string;
  lossProbability: string | null;
  hasTinyPositiveLossProb: boolean;
  maxRelativeLoss: string;
  maxRelativeGain: string;
  glRatio: GlRatioResult;
  opportunityCostStatus: OpportunityCostStatus;
  opportunityCost: string | null;
  opportunityCostVsBase: string | null;
  advantageDelta: string | null;
  bestCompetitorIds: string[];
  bestCompetitorNames: string[];
  isNearThreshold: boolean;
  nearThresholdReasons: NearThresholdReason[];
  thresholds: OptionThresholds;
}

export type LossProfileReference =
  | {
      mode: 'certainBase';
      baseOptionId: string;
      baseOptionName: string;
      baseValue: string;
    }
  | {
      mode: 'zeroAbsolute';
      baseOptionId: string;
      baseOptionName: string;
      reason: 'uncertainBase';
    };

export type VerdictType =
  | 'leadsInEv'
  | 'tieInEv'
  | 'singleOrNoFeasible'
  | 'undecidedMissingProbabilities';

export interface DecisionVerdict {
  type: VerdictType;
  feasibleConfirmedCount: number;
  leaderOptionIds: string[];
  leaderOptionNames: string[];
  isNearThreshold: boolean;
  headline: string;
  detail: string;
}

export interface ValidDecisionEvaluation {
  ok: true;
  title: string;
  errors: [];
  warnings: DecisionWarning[];
  baseOptionId: string;
  lossProfileReference: LossProfileReference;
  options: OptionEvaluation[];
  feasibleConfirmedIds: string[];
  verdict: DecisionVerdict;
  thresholds: Record<string, OptionThresholds>;
}

export interface InvalidDecisionEvaluation {
  ok: false;
  title: string;
  errors: ValidationError[];
  warnings: DecisionWarning[];
  baseOptionId: string | null;
  lossProfileReference: null;
  options: [];
  feasibleConfirmedIds: [];
  verdict: null;
  thresholds: null;
}

export type DecisionEvaluation = ValidDecisionEvaluation | InvalidDecisionEvaluation;

export type SimulationPatch =
  | {
      kind: 'upfrontCost';
      optionId: string;
      upfrontCost: number;
    }
  | {
      kind: 'probability';
      optionId: string;
      scenarioId: string;
      probability: string;
    };

export type SimulationErrorCode =
  | ValidationErrorCode
  | 'SIMULATION_OPTION_NOT_FOUND'
  | 'SIMULATION_REQUIRES_TWO_SCENARIOS'
  | 'SIMULATION_SCENARIO_NOT_FOUND';

export interface SimulationError {
  code: SimulationErrorCode;
  path: string;
  message: string;
}

export interface SimulationResult {
  base: DecisionEvaluation;
  simulated: DecisionEvaluation | null;
  verdictChanged: boolean;
  error: SimulationError | null;
}

export interface FormatPlnOptions {
  signed?: boolean;
  exactWhenSubUnit?: boolean;
  preserveFraction?: boolean;
}

export interface FormatPercentOptions {
  maxFractionDigits?: number;
}
