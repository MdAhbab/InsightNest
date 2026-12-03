package com.insightnest.funding.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public class FundingCampaignRequest {

    @NotBlank(message = "Campaign title is required")
    private String title;

    private String tagline;
    private String field;
    private String institution;
    private String lab;
    private Long linkedProjectId;

    @NotNull(message = "Funding goal is required")
    @DecimalMin(value = "50.00", message = "Funding goal must be at least $50")
    private BigDecimal goalAmountUsd;

    private LocalDate deadline;
    private String imageUrl;

    private String publicSummary;
    private String budgetBreakdownJson;
    private List<BudgetItemDto> budgetItems;
    private String milestonesJson;
    private List<MilestoneItemDto> milestones;
    private String methodologyDisclosure;
    private String ethicsAndRisksDisclosure;
    private String preliminaryFindings;
    private String dataRepoUrl;
    private boolean ndaRequiredForDeepDetails;

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getTagline() {
        return tagline;
    }

    public void setTagline(String tagline) {
        this.tagline = tagline;
    }

    public String getField() {
        return field;
    }

    public void setField(String field) {
        this.field = field;
    }

    public String getInstitution() {
        return institution;
    }

    public void setInstitution(String institution) {
        this.institution = institution;
    }

    public String getLab() {
        return lab;
    }

    public void setLab(String lab) {
        this.lab = lab;
    }

    public Long getLinkedProjectId() {
        return linkedProjectId;
    }

    public void setLinkedProjectId(Long linkedProjectId) {
        this.linkedProjectId = linkedProjectId;
    }

    public BigDecimal getGoalAmountUsd() {
        return goalAmountUsd;
    }

    public void setGoalAmountUsd(BigDecimal goalAmountUsd) {
        this.goalAmountUsd = goalAmountUsd;
    }

    public LocalDate getDeadline() {
        return deadline;
    }

    public void setDeadline(LocalDate deadline) {
        this.deadline = deadline;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
    }

    public String getPublicSummary() {
        return publicSummary;
    }

    public void setPublicSummary(String publicSummary) {
        this.publicSummary = publicSummary;
    }

    public String getBudgetBreakdownJson() {
        return budgetBreakdownJson;
    }

    public void setBudgetBreakdownJson(String budgetBreakdownJson) {
        this.budgetBreakdownJson = budgetBreakdownJson;
    }

    public List<BudgetItemDto> getBudgetItems() {
        return budgetItems;
    }

    public void setBudgetItems(List<BudgetItemDto> budgetItems) {
        this.budgetItems = budgetItems;
    }

    public String getMilestonesJson() {
        return milestonesJson;
    }

    public void setMilestonesJson(String milestonesJson) {
        this.milestonesJson = milestonesJson;
    }

    public List<MilestoneItemDto> getMilestones() {
        return milestones;
    }

    public void setMilestones(List<MilestoneItemDto> milestones) {
        this.milestones = milestones;
    }

    public String getMethodologyDisclosure() {
        return methodologyDisclosure;
    }

    public void setMethodologyDisclosure(String methodologyDisclosure) {
        this.methodologyDisclosure = methodologyDisclosure;
    }

    public String getEthicsAndRisksDisclosure() {
        return ethicsAndRisksDisclosure;
    }

    public void setEthicsAndRisksDisclosure(String ethicsAndRisksDisclosure) {
        this.ethicsAndRisksDisclosure = ethicsAndRisksDisclosure;
    }

    public String getPreliminaryFindings() {
        return preliminaryFindings;
    }

    public void setPreliminaryFindings(String preliminaryFindings) {
        this.preliminaryFindings = preliminaryFindings;
    }

    public String getDataRepoUrl() {
        return dataRepoUrl;
    }

    public void setDataRepoUrl(String dataRepoUrl) {
        this.dataRepoUrl = dataRepoUrl;
    }

    public boolean isNdaRequiredForDeepDetails() {
        return ndaRequiredForDeepDetails;
    }

    public void setNdaRequiredForDeepDetails(boolean ndaRequiredForDeepDetails) {
        this.ndaRequiredForDeepDetails = ndaRequiredForDeepDetails;
    }
}
