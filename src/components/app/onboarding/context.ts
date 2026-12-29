import { createContext, useContext } from "react";
import type { athleteService } from "@/lib/app/athlete";
import type { WeeklyBand } from "@/lib/app/rating";

export type OnboardingData = Awaited<ReturnType<typeof athleteService.loadAll>>;
export type Draft = {
  username?: string | undefined; dob?: string | undefined; gender?: string | undefined; cityId?: string | undefined; cityLabel?: string | undefined;
  /** The version of Terms and Privacy already saved with accept_legal during the sign-up. */
  legal?: string | undefined;
  runKm?: 5 | 10 | undefined; runMin?: string | undefined; runSec?: string | undefined; wkg?: string | undefined; bibInput?: string | undefined;
  /** «Non lo so» on the pace question: the km done in a week instead of a time or W/kg (see PerfInput). */
  runUnknown?: boolean | undefined; runBand?: WeeklyBand | undefined; bikeUnknown?: boolean | undefined; bikeBand?: WeeklyBand | undefined;
};

export type Ctx = {
  userId: string;
  data: OnboardingData;
  /** The version of Terms and Privacy ticked at sign-up (`legalAtSignup`), null when unknown: step 1 saves only the current one. */
  legalAtSignup?: string | null | undefined;
  draft: Draft;
  setDraft: (patch: Partial<Draft>) => void;
  /** Persists progress, then moves to the given step. */
  goTo: (step: number) => Promise<void>;
  back: () => void;
  refresh: () => Promise<unknown>;
};

export const OnboardingCtx = createContext<Ctx | null>(null);
export const useOb = () => useContext(OnboardingCtx)!;

/** The rating row of the athlete's own sport (running for who does both): the one the bib and the tutorial show. */
export const ownRating = (data: OnboardingData) =>
  data.ratings.find((r) => r.discipline === (data.profile?.discipline === "bike" ? "bike" : "run")) ?? data.ratings[0];
