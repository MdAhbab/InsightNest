package com.insightnest.funding.dto;

import jakarta.validation.constraints.NotBlank;

public class FundingLabUpdateRequest {

    @NotBlank(message = "Update title is required")
    private String title;

    @NotBlank(message = "Progress summary is required")
    private String whatWeDid;

    private String findings;
    private String spendSummary;
    private String nextMilestone;

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getWhatWeDid() {
        return whatWeDid;
    }

    public void setWhatWeDid(String whatWeDid) {
        this.whatWeDid = whatWeDid;
    }

    public String getFindings() {
        return findings;
    }

    public void setFindings(String findings) {
        this.findings = findings;
    }

    public String getSpendSummary() {
        return spendSummary;
    }

    public void setSpendSummary(String spendSummary) {
        this.spendSummary = spendSummary;
    }

    public String getNextMilestone() {
        return nextMilestone;
    }

    public void setNextMilestone(String nextMilestone) {
        this.nextMilestone = nextMilestone;
    }
}
