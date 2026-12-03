package com.insightnest.funding.dto;

import com.insightnest.funding.DisclosureTier;
import com.insightnest.funding.FundingCampaignStatus;
import com.insightnest.user.dto.UserSummary;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public record FundingCampaignSummaryResponse(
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
        boolean ndaRequiredForDeepDetails,
        int disclosureScore,
        DisclosureTier disclosureTier,
        int budgetItemCount,
        int milestoneCount,
        long updatesCount,
        Instant createdAt
) {
}
