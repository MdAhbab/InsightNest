package com.insightnest.funding;

import com.insightnest.common.BaseEntity;
import com.insightnest.research.ResearchProject;
import com.insightnest.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "funding_campaigns")
public class FundingCampaign extends BaseEntity {

    @Column(nullable = false)
    private String title;

    @Column(length = 500)
    private String tagline;

    private String field;
    private String institution;
    private String lab;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "researcher_id", nullable = false)
    private User researcher;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "linked_project_id")
    private ResearchProject linkedProject;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal goalAmountUsd = BigDecimal.ZERO;

    @Column(nullable = false, precision = 14, scale = 2)
    private BigDecimal raisedAmountUsd = BigDecimal.ZERO;

    @Column(nullable = false)
    private int backersCount = 0;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private FundingCampaignStatus status = FundingCampaignStatus.ACTIVE;

    private LocalDate deadline;

    @Column(length = 1000)
    private String imageUrl;

    @Column(columnDefinition = "TEXT")
    private String publicSummary;

    @Column(columnDefinition = "TEXT")
    private String budgetBreakdownJson;

    @Column(columnDefinition = "TEXT")
    private String milestonesJson;

    @Column(columnDefinition = "TEXT")
    private String methodologyDisclosure;

    @Column(columnDefinition = "TEXT")
    private String ethicsAndRisksDisclosure;

    @Column(columnDefinition = "TEXT")
    private String preliminaryFindings;

    @Column(length = 1000)
    private String dataRepoUrl;

    @Column(nullable = false)
    private boolean ndaRequiredForDeepDetails = false;

    @Column(nullable = false)
    private int disclosureScore = 0;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private DisclosureTier disclosureTier = DisclosureTier.BASIC;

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

    public User getResearcher() {
        return researcher;
    }

    public void setResearcher(User researcher) {
        this.researcher = researcher;
    }

    public ResearchProject getLinkedProject() {
        return linkedProject;
    }

    public void setLinkedProject(ResearchProject linkedProject) {
        this.linkedProject = linkedProject;
    }

    public BigDecimal getGoalAmountUsd() {
        return goalAmountUsd;
    }

    public void setGoalAmountUsd(BigDecimal goalAmountUsd) {
        this.goalAmountUsd = goalAmountUsd;
    }

    public BigDecimal getRaisedAmountUsd() {
        return raisedAmountUsd;
    }

    public void setRaisedAmountUsd(BigDecimal raisedAmountUsd) {
        this.raisedAmountUsd = raisedAmountUsd;
    }

    public int getBackersCount() {
        return backersCount;
    }

    public void setBackersCount(int backersCount) {
        this.backersCount = backersCount;
    }

    public FundingCampaignStatus getStatus() {
        return status;
    }

    public void setStatus(FundingCampaignStatus status) {
        this.status = status;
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

    public String getMilestonesJson() {
        return milestonesJson;
    }

    public void setMilestonesJson(String milestonesJson) {
        this.milestonesJson = milestonesJson;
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

    public int getDisclosureScore() {
        return disclosureScore;
    }

    public void setDisclosureScore(int disclosureScore) {
        this.disclosureScore = disclosureScore;
    }

    public DisclosureTier getDisclosureTier() {
        return disclosureTier;
    }

    public void setDisclosureTier(DisclosureTier disclosureTier) {
        this.disclosureTier = disclosureTier;
    }
}
