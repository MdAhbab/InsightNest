import { apiGet, apiPost } from "./client";

export type FundingCampaignStatus = "ACTIVE" | "FUNDED" | "PAUSED";
export type DisclosureTier = "BASIC" | "STRUCTURED" | "VERIFIED" | "OPEN_SCIENCE";
export type FundingType = "MICRO_GRANT" | "MILESTONE_TRANCHE" | "LAB_SPONSORSHIP";
export type FundingSort = "disclosure" | "raised" | "deadline" | "newest";

export interface FundingUserSummaryDto {
  id: number;
  fullName: string;
  roles: string[];
}

export interface BudgetItemDto {
  category: string;
  amountUsd: number;
  rationale: string;
}

export interface MilestoneItemDto {
  phase: string;
  title: string;
  targetAmountUsd: number;
  deliverable: string;
  completed: boolean;
}

export interface DisclosurePillarDto {
  key: string;
  level: number;
  label: string;
  maxPoints: number;
  earnedPoints: number;
  disclosed: boolean;
  ndaProtected: boolean;
  detail: string;
}

export interface FundingPledgeDto {
  id: number;
  campaignId: number;
  funderId: number | null;
  funderName: string;
  anonymous: boolean;
  amountUsd: number;
  fundingType: FundingType;
  milestoneLabel: string | null;
  note: string | null;
  createdAt: string | null;
  updatedRaisedAmountUsd: number | null;
  updatedBackersCount: number;
  campaignStatus: FundingCampaignStatus | null;
}

export interface FundingLabUpdateDto {
  id: number;
  campaignId: number;
  author: FundingUserSummaryDto | null;
  title: string;
  whatWeDid: string;
  findings: string | null;
  spendSummary: string | null;
  nextMilestone: string | null;
  createdAt: string | null;
}

export interface FundingCampaignSummaryDto {
  id: number;
  title: string;
  tagline: string | null;
  field: string | null;
  institution: string | null;
  lab: string | null;
  researcher: FundingUserSummaryDto | null;
  linkedProjectId: number | null;
  linkedProjectTitle: string | null;
  goalAmountUsd: number;
  raisedAmountUsd: number;
  progressPct: number;
  backersCount: number;
  status: FundingCampaignStatus;
  deadline: string | null;
  imageUrl: string | null;
  publicSummary: string | null;
  ndaRequiredForDeepDetails: boolean;
  disclosureScore: number;
  disclosureTier: DisclosureTier;
  budgetItemCount: number;
  milestoneCount: number;
  updatesCount: number;
  createdAt: string | null;
}

export interface FundingCampaignDetailDto {
  id: number;
  title: string;
  tagline: string | null;
  field: string | null;
  institution: string | null;
  lab: string | null;
  researcher: FundingUserSummaryDto | null;
  linkedProjectId: number | null;
  linkedProjectTitle: string | null;
  goalAmountUsd: number;
  raisedAmountUsd: number;
  progressPct: number;
  backersCount: number;
  status: FundingCampaignStatus;
  deadline: string | null;
  imageUrl: string | null;
  publicSummary: string | null;
  budgetBreakdownJson: string | null;
  budgetItems: BudgetItemDto[];
  milestonesJson: string | null;
  milestones: MilestoneItemDto[];
  methodologyDisclosure: string | null;
  ethicsAndRisksDisclosure: string | null;
  preliminaryFindings: string | null;
  dataRepoUrl: string | null;
  ndaRequiredForDeepDetails: boolean;
  ndaUnlocked: boolean;
  isOwner: boolean;
  deepDetailsNotice: string | null;
  disclosureScore: number;
  disclosureTier: DisclosureTier;
  disclosureBreakdown: DisclosurePillarDto[];
  recentPledges: FundingPledgeDto[];
  labUpdates: FundingLabUpdateDto[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MyPledgeItemDto {
  pledgeId: number;
  campaignId: number;
  campaignTitle: string;
  institution: string | null;
  field: string | null;
  researcherName: string | null;
  campaignStatus: FundingCampaignStatus | null;
  disclosureScore: number;
  disclosureTier: DisclosureTier;
  campaignGoalUsd: number;
  campaignRaisedUsd: number;
  amountUsd: number;
  fundingType: FundingType;
  milestoneLabel: string | null;
  anonymous: boolean;
  note: string | null;
  createdAt: string | null;
}

export interface MyFundingPortfolioDto {
  totalFundedUsd: number;
  pledgesCount: number;
  campaignsSupportedCount: number;
  pledges: MyPledgeItemDto[];
}

export interface CreateFundingCampaignPayload {
  title: string;
  tagline?: string;
  field?: string;
  institution?: string;
  lab?: string;
  linkedProjectId?: number | null;
  goalAmountUsd: number;
  deadline?: string;
  imageUrl?: string;
  publicSummary?: string;
  budgetItems?: BudgetItemDto[];
  budgetBreakdownJson?: string;
  milestones?: MilestoneItemDto[];
  milestonesJson?: string;
  methodologyDisclosure?: string;
  ethicsAndRisksDisclosure?: string;
  preliminaryFindings?: string;
  dataRepoUrl?: string;
  ndaRequiredForDeepDetails?: boolean;
}

export interface CreateFundingPledgePayload {
  amountUsd: number;
  fundingType: FundingType;
  milestoneLabel?: string;
  anonymous?: boolean;
  note?: string;
}

export interface CreateLabUpdatePayload {
  title: string;
  whatWeDid: string;
  findings?: string;
  spendSummary?: string;
  nextMilestone?: string;
}

export function fundingListCampaigns(params?: {
  q?: string;
  field?: string;
  minDisclosure?: number;
  sort?: FundingSort;
}): Promise<FundingCampaignSummaryDto[]> {
  const sp = new URLSearchParams();
  if (params?.q?.trim()) sp.set("q", params.q.trim());
  if (params?.field && params.field !== "ALL") sp.set("field", params.field);
  if (params?.minDisclosure != null && params.minDisclosure > 0) {
    sp.set("minDisclosure", String(params.minDisclosure));
  }
  if (params?.sort) sp.set("sort", params.sort);
  const qs = sp.toString();
  return apiGet<FundingCampaignSummaryDto[]>(`/funding/campaigns${qs ? `?${qs}` : ""}`);
}

export function fundingGetCampaign(id: number): Promise<FundingCampaignDetailDto> {
  return apiGet<FundingCampaignDetailDto>(`/funding/campaigns/${id}`);
}

export function fundingCreateCampaign(
  payload: CreateFundingCampaignPayload
): Promise<FundingCampaignDetailDto> {
  return apiPost<FundingCampaignDetailDto>("/funding/campaigns", payload);
}

export function fundingCreatePledge(
  campaignId: number,
  payload: CreateFundingPledgePayload
): Promise<FundingPledgeDto> {
  return apiPost<FundingPledgeDto>(`/funding/campaigns/${campaignId}/pledge`, payload);
}

export function fundingUnlockNda(campaignId: number): Promise<FundingCampaignDetailDto> {
  return apiPost<FundingCampaignDetailDto>(`/funding/campaigns/${campaignId}/unlock-nda`);
}

export function fundingPublishLabUpdate(
  campaignId: number,
  payload: CreateLabUpdatePayload
): Promise<FundingLabUpdateDto> {
  return apiPost<FundingLabUpdateDto>(`/funding/campaigns/${campaignId}/updates`, payload);
}

export function fundingMyPortfolio(): Promise<MyFundingPortfolioDto> {
  return apiGet<MyFundingPortfolioDto>("/funding/pledges/me");
}

export function tierLabel(tier: DisclosureTier): string {
  switch (tier) {
    case "OPEN_SCIENCE":
      return "OPEN SCIENCE";
    case "VERIFIED":
      return "VERIFIED";
    case "STRUCTURED":
      return "STRUCTURED";
    default:
      return "BASIC";
  }
}

export function fundingTypeLabel(type: FundingType): string {
  switch (type) {
    case "MILESTONE_TRANCHE":
      return "Milestone Tranche";
    case "LAB_SPONSORSHIP":
      return "Lab Sponsorship";
    default:
      return "Micro-Grant";
  }
}
