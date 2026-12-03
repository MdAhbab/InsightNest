package com.insightnest.funding.dto;

import com.insightnest.funding.FundingType;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public class FundingPledgeRequest {

    @NotNull(message = "Pledge amount is required")
    @DecimalMin(value = "1.00", message = "Pledge amount must be positive")
    private BigDecimal amountUsd;

    private FundingType fundingType = FundingType.MICRO_GRANT;
    private String milestoneLabel;
    private boolean anonymous;
    private String note;

    public BigDecimal getAmountUsd() {
        return amountUsd;
    }

    public void setAmountUsd(BigDecimal amountUsd) {
        this.amountUsd = amountUsd;
    }

    public FundingType getFundingType() {
        return fundingType;
    }

    public void setFundingType(FundingType fundingType) {
        this.fundingType = fundingType;
    }

    public String getMilestoneLabel() {
        return milestoneLabel;
    }

    public void setMilestoneLabel(String milestoneLabel) {
        this.milestoneLabel = milestoneLabel;
    }

    public boolean isAnonymous() {
        return anonymous;
    }

    public void setAnonymous(boolean anonymous) {
        this.anonymous = anonymous;
    }

    public String getNote() {
        return note;
    }

    public void setNote(String note) {
        this.note = note;
    }
}
