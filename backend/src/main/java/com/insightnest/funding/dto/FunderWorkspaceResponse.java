package com.insightnest.funding.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record FunderWorkspaceResponse(
        BigDecimal totalCommittedUsd,
        int activeGrantsCount,
        int pledgesCount,
        int completedMilestonesFundedCount,
        int weightedDisclosureAvg,
        int unlockedNdaCount,
        int shortlistedCount,
        List<MyFundingPortfolioResponse.MyPledgeItem> pledges,
        List<NdaVaultItem> ndaVault,
        List<LabReportFeedItem> labReportsFeed,
        List<FundingCampaignSummaryResponse> shortlistedCampaigns
) {
    public record NdaVaultItem(
            Long campaignId,
            String campaignTitle,
            String institution,
            String lab,
            String researcherName,
            Long researcherId,
            int disclosureScore,
            Instant acceptedAt
    ) {
    }

    public record LabReportFeedItem(
            Long id,
            Long campaignId,
            String campaignTitle,
            String institution,
            String authorName,
            String title,
            String summary,
            String findings,
            String spendSummary,
            String nextMilestone,
            String relation,
            Instant createdAt
    ) {
    }
}
