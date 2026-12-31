import { z } from "zod";

export const StopCategorySchema = z.enum([
  "adventure",
  "sight",
  "nature",
  "culture",
  "food",
  "stay",
  "activity",
  "transit",
]);
export type StopCategory = z.infer<typeof StopCategorySchema>;

export const VerificationStatusSchema = z.enum([
  "verified",
  "guide_pick",
  "web_tip",
  "ai_estimate",
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const BudgetTierSchema = z.enum(["backpacker", "midrange", "comfort"]);
export type BudgetTier = z.infer<typeof BudgetTierSchema>;

export const PaceSchema = z.enum(["relaxed", "balanced", "packed"]);
export type Pace = z.infer<typeof PaceSchema>;

export const TransitLegSchema = z.object({
  mode: z.enum(["walk", "drive", "transit"]),
  durationMins: z.number().nonnegative(),
  distanceKm: z.number().nonnegative(),
  source: z.enum(["ors", "osrm", "estimate"]),
  geometry: z.array(z.tuple([z.number(), z.number()])).optional(),
});
export type TransitLeg = z.infer<typeof TransitLegSchema>;

export const WeatherSummarySchema = z.object({
  date: z.string(),
  tempMinC: z.number(),
  tempMaxC: z.number(),
  precipitationProb: z.number().min(0).max(100),
  weatherCode: z.number(),
  label: z.string(),
  isRainy: z.boolean(),
});
export type WeatherSummary = z.infer<typeof WeatherSummarySchema>;

export const TripStopSchema = z.object({
  id: z.string(),
  placeId: z.string().optional(),
  verificationStatus: VerificationStatusSchema,
  category: StopCategorySchema,
  slotLabel: z.enum(["morning", "midday", "afternoon", "evening"]).optional(),
  name: z.string(),
  lat: z.number(),
  lng: z.number(),
  address: z.string().optional(),
  area: z.string().optional(),
  startTime: z.string(), // HH:mm
  durationMins: z.number().int().positive(),
  estCostLocal: z.number().nonnegative(),
  travelHint: z.string().optional(), // e.g. "25 min cab" / "10 min auto"
  highlight: z.string().optional(), // Punchy 1-line "why go"
  proTip: z.string().optional(), // Insider guide tip (best time, booking, safety)
  notes: z.string().optional(),
  indoor: z.boolean().optional(),
  sourceUrl: z.string().optional(),
  backupNote: z.string().optional(),
  transitFromPrev: TransitLegSchema.optional(),
});
export type TripStop = z.infer<typeof TripStopSchema>;

export const TripDaySchema = z.object({
  id: z.string(),
  dayIndex: z.number().int().min(1),
  date: z.string(),
  themeTitle: z.string(),
  dayVibe: z.string().optional(),
  energyLevel: z.enum(["easy", "moderate", "active"]).optional(),
  weather: WeatherSummarySchema.optional(),
  stayAnchorLeg: TransitLegSchema.optional(),
  stops: z.array(TripStopSchema),
});
export type TripDay = z.infer<typeof TripDaySchema>;

export const StayHotelSampleSchema = z.object({
  id: z.string(),
  name: z.string(),
  lat: z.number(),
  lng: z.number(),
  address: z.string().optional(),
  pricePerNight: z.string().optional(), // hotel room price only, e.g. "₹1,200 – ₹1,800 / night"
  kind: z.enum(["hostel", "guesthouse", "hotel", "boutique"]).optional(),
  note: z.string().optional(),
  sourceUrl: z.string().optional(),
});
export type StayHotelSample = z.infer<typeof StayHotelSampleSchema>;

export const StayScoresSchema = z.object({
  walkability: z.number().int().min(1).max(5).default(3),
  buzz: z.number().int().min(1).max(5).default(3),
  calm: z.number().int().min(1).max(5).default(3),
  value: z.number().int().min(1).max(5).default(3),
});
export type StayScores = z.infer<typeof StayScoresSchema>;

export const StayBaseSchema = z.object({
  id: z.string().optional(),
  name: z.string(),
  tagline: z.string().optional(),
  vibe: z.string(),
  bestFor: z.string().optional(),
  pros: z.array(z.string()).default([]),
  cons: z.array(z.string()).default([]),
  scores: StayScoresSchema.optional(),
  safetyNote: z.string(),
  transitNote: z.string(),
  priceBand: z.string(),
  lat: z.number(),
  lng: z.number(),
  highlights: z.array(z.string()),
  nearbyHotels: z.array(StayHotelSampleSchema).default([]),
  nearbyCafes: z.array(z.string()).default([]),
  source: z.enum(["groq", "gemini", "grounded_heuristic", "sample"]).optional(),
});
export type StayBase = z.infer<typeof StayBaseSchema>;

export const BonusPickSchema = z.object({
  id: z.string(),
  kind: z.enum(["cafe", "dish", "viewpoint", "hidden_gem"]),
  name: z.string(),
  area: z.string().optional(),
  description: z.string(),
  mustTry: z.string().optional(),
  estCostLocal: z.number().nonnegative().default(0),
  lat: z.number(),
  lng: z.number(),
  indoor: z.boolean().default(true),
  verificationStatus: VerificationStatusSchema.default("guide_pick"),
  sourceUrl: z.string().optional(),
});
export type BonusPick = z.infer<typeof BonusPickSchema>;

export const BudgetLineItemSchema = z.object({
  label: z.string(),
  detail: z.string().optional(),
  min: z.number().nonnegative(),
  max: z.number().nonnegative(),
});
export type BudgetLineItem = z.infer<typeof BudgetLineItemSchema>;

export const BudgetSheetSchema = z.object({
  items: z.array(BudgetLineItemSchema),
  totalMin: z.number().nonnegative(),
  totalMax: z.number().nonnegative(),
  staySummary: z.string().optional(),
  notes: z.array(z.string()).default([]),
});
export type BudgetSheet = z.infer<typeof BudgetSheetSchema>;

export const WebSourceSchema = z.object({
  title: z.string(),
  url: z.string(),
});
export type WebSource = z.infer<typeof WebSourceSchema>;

export const ChecklistItemSchema = z.object({
  id: z.string(),
  category: z.enum(["documents", "packing", "local_essentials"]),
  label: z.string(),
  checked: z.boolean(),
});
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;

export const TripSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  summary: z.string().optional(),
  tripTag: z.string().optional(),
  destinationName: z.string(),
  countryCode: z.string().optional(),
  lat: z.number(),
  lng: z.number(),
  heroImageUrl: z.string().optional(),
  heroAttribution: z.string().optional(),
  startDate: z.string(),
  endDate: z.string(),
  daysCount: z.number().int().min(1).max(14),
  travelers: z.number().int().min(1).max(16),
  budgetTier: BudgetTierSchema,
  totalBudgetPerPerson: z.number().positive().optional(),
  dailyBudgetLocal: z.number().positive(),
  homeCurrency: z.string().length(3),
  localCurrency: z.string().length(3),
  fxRateToHome: z.number().positive(),
  pace: PaceSchema,
  interests: z.array(z.string()),
  stayBase: StayBaseSchema.optional(),
  stayOptions: z.array(StayBaseSchema).optional(),
  bonusPicks: z.array(BonusPickSchema).default([]),
  budgetSheet: BudgetSheetSchema.optional(),
  webSources: z.array(WebSourceSchema).optional(),
  days: z.array(TripDaySchema),
  checklist: z.array(ChecklistItemSchema),
  plannerSource: z.enum(["sample", "groq", "gemini", "grounded_heuristic"]),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Trip = z.infer<typeof TripSchema>;

export const GeocodeResultSchema = z.object({
  id: z.string(),
  name: z.string(),
  displayName: z.string(),
  country: z.string().optional(),
  countryCode: z.string().optional(),
  lat: z.number(),
  lng: z.number(),
  bbox: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  source: z.enum(["geoapify", "nominatim"]),
});
export type GeocodeResult = z.infer<typeof GeocodeResultSchema>;

export const PlaceCandidateSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: StopCategorySchema,
  lat: z.number(),
  lng: z.number(),
  address: z.string().optional(),
  indoor: z.boolean().optional(),
  tags: z.array(z.string()).default([]),
  sourceUrl: z.string().optional(),
  source: z.enum(["geoapify", "overpass"]),
});
export type PlaceCandidate = z.infer<typeof PlaceCandidateSchema>;

export const GenerateTripInputSchema = z.object({
  destinationName: z.string().min(2).max(120),
  lat: z.number(),
  lng: z.number(),
  countryCode: z.string().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  daysCount: z.number().int().min(1).max(10),
  travelers: z.number().int().min(1).max(12).default(2),
  budgetTier: BudgetTierSchema.default("midrange"),
  totalBudgetPerPerson: z.number().positive().optional(),
  dailyBudgetLocal: z.number().positive().optional(),
  homeCurrency: z.string().length(3).default("INR"),
  localCurrency: z.string().length(3).optional(),
  pace: PaceSchema.default("balanced"),
  interests: z.array(z.string()).max(8).default(["Adventure", "Sightseeing"]),
  chosenStayBase: StayBaseSchema.optional(),
  stayOptions: z.array(StayBaseSchema).optional(),
});
export type GenerateTripInput = z.infer<typeof GenerateTripInputSchema>;

export const StaySuggestRequestSchema = z.object({
  destinationName: z.string().min(2).max(120),
  lat: z.number(),
  lng: z.number(),
  countryCode: z.string().optional(),
  daysCount: z.number().int().min(1).max(10),
  travelers: z.number().int().min(1).max(12).default(2),
  budgetTier: BudgetTierSchema.default("midrange"),
  totalBudgetPerPerson: z.number().positive().optional(),
  dailyBudgetLocal: z.number().positive().optional(),
  localCurrency: z.string().length(3).optional(),
  interests: z.array(z.string()).max(8).default(["Adventure", "Sightseeing"]),
});
export type StaySuggestRequest = z.infer<typeof StaySuggestRequestSchema>;

export const CompanionActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("move_stop"),
    stopId: z.string(),
    fromDay: z.number().int().min(1),
    toDay: z.number().int().min(1),
    insertPosition: z.enum(["morning", "afternoon", "evening"]).optional(),
    targetTime: z.string().optional(),
  }),
  z.object({
    type: z.literal("swap_stops"),
    dayA: z.number().int().min(1),
    stopIdA: z.string(),
    dayB: z.number().int().min(1),
    stopIdB: z.string(),
  }),
  z.object({
    type: z.literal("swap_days"),
    dayA: z.number().int().min(1),
    dayB: z.number().int().min(1),
  }),
  z.object({
    type: z.literal("shift_day_times"),
    dayIndex: z.number().int().min(1),
    deltaMins: z.number().int().min(-360).max(360),
  }),
  z.object({
    type: z.literal("replace_stop"),
    dayIndex: z.number().int().min(1),
    stopId: z.string(),
    candidateId: z.string().optional(),
    name: z.string().optional(),
    category: StopCategorySchema.optional(),
    notes: z.string().optional(),
    estCostLocal: z.number().nonnegative().optional(),
    indoor: z.boolean().optional(),
  }),
  z.object({
    type: z.literal("add_bonus_pick"),
    pickId: z.string(),
    dayIndex: z.number().int().min(1),
    targetTime: z.string().optional(),
  }),
  z.object({
    type: z.literal("add_stop"),
    dayIndex: z.number().int().min(1),
    candidateId: z.string(),
    targetTime: z.string().optional(),
    notes: z.string().optional(),
    estCostLocal: z.number().nonnegative().optional(),
  }),
  z.object({
    type: z.literal("remove_stop"),
    dayIndex: z.number().int().min(1),
    stopId: z.string(),
  }),
  z.object({
    type: z.literal("update_budget"),
    dailyBudgetLocal: z.number().positive(),
  }),
]);
export type CompanionAction = z.infer<typeof CompanionActionSchema>;

export const CompanionMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string(),
});
export type CompanionMessage = z.infer<typeof CompanionMessageSchema>;

export const DayDiffSchema = z.object({
  dayIndex: z.number().int().min(1),
  beforeStops: z.array(TripStopSchema),
  afterStops: z.array(TripStopSchema),
});
export type DayDiff = z.infer<typeof DayDiffSchema>;

export const CopilotEditRequestSchema = z.object({
  trip: TripSchema,
  dayIndex: z.number().int().min(1),
  instruction: z.string().min(3).max(400),
  history: z.array(CompanionMessageSchema).max(10).default([]),
});
export type CopilotEditRequest = z.infer<typeof CopilotEditRequestSchema>;

export const CopilotEditProposalSchema = z.object({
  summary: z.string(),
  reason: z.string(),
  actions: z.array(CompanionActionSchema).default([]),
  diffs: z.array(DayDiffSchema),
  budgetDelta: z
    .object({
      before: z.number(),
      after: z.number(),
    })
    .optional(),
  updatedDailyBudget: z.number().positive().optional(),
  warnings: z.array(z.string()).default([]),
  source: z.enum(["groq", "gemini", "grounded_heuristic"]),
});
export type CopilotEditProposal = z.infer<typeof CopilotEditProposalSchema>;
