package com.insightnest.funding.dto;

import com.insightnest.funding.FundingLabUpdate;
import com.insightnest.user.dto.UserSummary;

import java.time.Instant;

public record FundingLabUpdateResponse(
        Long id,
        Long campaignId,
        UserSummary author,
        String title,
        String whatWeDid,
        String findings,
        String spendSummary,
        String nextMilestone,
        Instant createdAt
) {
    public static FundingLabUpdateResponse from(FundingLabUpdate update) {
        return new FundingLabUpdateResponse(
                update.getId(),
                update.getCampaign() != null ? update.getCampaign().getId() : null,
                UserSummary.from(update.getAuthor()),
                update.getTitle(),
                update.getWhatWeDid(),
                update.getFindings(),
                update.getSpendSummary(),
                update.getNextMilestone(),
                update.getCreatedAt()
        );
    }
}
