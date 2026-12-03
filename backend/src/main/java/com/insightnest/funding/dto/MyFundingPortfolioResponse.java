package com.insightnest.funding.dto;

import com.insightnest.funding.DisclosureTier;
import com.insightnest.funding.FundingCampaignStatus;
import com.insightnest.funding.FundingType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record MyFundingPortfolioResponse(
        BigDecimal totalFundedUsd,
        int pledgesCount,
        int campaignsSupportedCount,
        List<MyPledgeItem> pledges
) {
    public record MyPledgeItem(
            Long pledgeId,
            Long campaignId,
            String campaignTitle,
            String institution,
            String field,
            String researcherName,
            FundingCampaignStatus campaignStatus,
            int disclosureScore,
            DisclosureTier disclosureTier,
            BigDecimal campaignGoalUsd,
            BigDecimal campaignRaisedUsd,
            BigDecimal amountUsd,
            FundingType fundingType,
            String milestoneLabel,
            boolean anonymous,
            String note,
            Instant createdAt,
            String grantRef,
            String labName,
            Long researcherId,
            boolean ndaUnlocked
    ) {
    }
}
