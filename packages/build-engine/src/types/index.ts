import type { BuildConfiguration } from "@cephalon-forge/shared";

/** Input to every engine calculation (master plan §10.4). */
export interface BuildEngineInput {
  warframeId: string;
  gameDataVersion: string;
  configuration: BuildConfiguration;
}

export interface BuildIssue {
  code: string;
  message: string;
  slotId?: string;
}

/** Whether the engine has code for an effect. */
export type ImplementationStatus = "implemented" | "partial" | "not_implemented";

/** Whether that code has been checked against known in-game reference values. */
export type VerificationStatus = "verified" | "unverified";

export interface EffectCoverage {
  effectId: string;
  implementation: ImplementationStatus;
  verification: VerificationStatus;
}

/** Output of the engine (master plan §10.5), with coverage split into two axes. */
export interface BuildCalculationResult {
  valid: boolean;
  capacity: {
    used: number;
    maximum: number;
    remaining: number;
  };
  stats: Record<string, number>;
  errors: BuildIssue[];
  warnings: BuildIssue[];
  coverage: EffectCoverage[];
  calculationVersion: string;
}
