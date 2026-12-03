package com.insightnest.funding.dto;

import com.insightnest.funding.DisclosureTier;
import com.insightnest.funding.FundingCampaignStatus;
import com.insightnest.user.dto.UserSummary;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record FundingCampaignDetailResponse(
        Long id,
        String title,
        String tagline,
        String field,
        String institution,
        String lab,
        UserSummary researcher,
        Long linkedProjectId,
        String linkedProjectTitle,
        BigDecimal goalAmountUsd,
        BigDecimal raisedAmountUsd,
        int progressPct,
        int backersCount,
        FundingCampaignStatus status,
        LocalDate deadline,
        String imageUrl,
        String publicSummary,
        String budgetBreakdownJson,
        List<BudgetItemDto> budgetItems,
        String milestonesJson,
        List<MilestoneItemDto> milestones,
        String methodologyDisclosure,
        String ethicsAndRisksDisclosure,
        String preliminaryFindings,
        String dataRepoUrl,
        boolean ndaRequiredForDeepDetails,
        boolean ndaUnlocked,
        boolean isOwner,
        String deepDetailsNotice,
        int disclosureScore,
        DisclosureTier disclosureTier,
        List<DisclosurePillarDto> disclosureBreakdown,
        List<FundingPledgeResponse> recentPledges,
        List<FundingLabUpdateResponse> labUpdates,
        Instant createdAt,
        Instant updatedAt,
        Instant ndaAcceptedAt
) {
}
