package com.insightnest.funding.dto;

import com.insightnest.funding.FundingCampaignStatus;
import jakarta.validation.constraints.NotNull;

public class FundingCampaignStatusRequest {
    @NotNull
    private FundingCampaignStatus status;

    public FundingCampaignStatus getStatus() {
        return status;
    }

    public void setStatus(FundingCampaignStatus status) {
        this.status = status;
    }
}
