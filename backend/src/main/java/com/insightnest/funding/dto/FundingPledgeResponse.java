package com.insightnest.funding.dto;

import com.insightnest.funding.FundingCampaignStatus;
import com.insightnest.funding.FundingPledge;
import com.insightnest.funding.FundingType;

import java.math.BigDecimal;
import java.time.Instant;

public record FundingPledgeResponse(
        Long id,
        Long campaignId,
        Long funderId,
        String funderName,
        boolean anonymous,
        BigDecimal amountUsd,
        FundingType fundingType,
        String milestoneLabel,
        String note,
        Instant createdAt,
        BigDecimal updatedRaisedAmountUsd,
        int updatedBackersCount,
        FundingCampaignStatus campaignStatus
) {
    public static FundingPledgeResponse fromPublic(FundingPledge pledge) {
        Long funderId = pledge.isAnonymous() ? null : (pledge.getFunder() != null ? pledge.getFunder().getId() : null);
        String funderName = pledge.isAnonymous()
                ? "Anonymous Funder"
                : (pledge.getFunder() != null ? pledge.getFunder().getFullName() : "Research Backer");
        return new FundingPledgeResponse(
                pledge.getId(),
                pledge.getCampaign() != null ? pledge.getCampaign().getId() : null,
                funderId,
                funderName,
                pledge.isAnonymous(),
                pledge.getAmountUsd(),
                pledge.getFundingType(),
                pledge.getMilestoneLabel(),
                pledge.getNote(),
                pledge.getCreatedAt(),
                pledge.getCampaign() != null ? pledge.getCampaign().getRaisedAmountUsd() : null,
                pledge.getCampaign() != null ? pledge.getCampaign().getBackersCount() : 0,
                pledge.getCampaign() != null ? pledge.getCampaign().getStatus() : null
        );
    }
}
