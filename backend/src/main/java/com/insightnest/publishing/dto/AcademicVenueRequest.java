package com.insightnest.publishing.dto;

import com.insightnest.publishing.VenueType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

public class AcademicVenueRequest {
    @NotBlank
    private String name;
    @NotBlank
    private String shortName;
    @NotNull
    private VenueType venueType;
    private String publisher;
    private String field;
    private String subfields;
    private String aimsAndScope;
    private String keywords;
    private String quartileOrTier;
    private String impactMetric;
    private boolean openAccess;
    private Integer apcUsd;
    private Integer avgReviewWeeks;
    private Double acceptanceRatePct;
    private LocalDate nextDeadline;
    private String submissionUrl;
    private String formattingNotes;
    private String issn;
    private String indexing;
    private String reviewModel;
    private String pageOrWordLimit;
    private String templateFormat;
    private LocalDate abstractDeadline;
    private String waiverSummary;

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getShortName() { return shortName; }
    public void setShortName(String shortName) { this.shortName = shortName; }
    public VenueType getVenueType() { return venueType; }
    public void setVenueType(VenueType venueType) { this.venueType = venueType; }
    public String getPublisher() { return publisher; }
    public void setPublisher(String publisher) { this.publisher = publisher; }
    public String getField() { return field; }
    public void setField(String field) { this.field = field; }
    public String getSubfields() { return subfields; }
    public void setSubfields(String subfields) { this.subfields = subfields; }
    public String getAimsAndScope() { return aimsAndScope; }
    public void setAimsAndScope(String aimsAndScope) { this.aimsAndScope = aimsAndScope; }
    public String getKeywords() { return keywords; }
    public void setKeywords(String keywords) { this.keywords = keywords; }
    public String getQuartileOrTier() { return quartileOrTier; }
    public void setQuartileOrTier(String quartileOrTier) { this.quartileOrTier = quartileOrTier; }
    public String getImpactMetric() { return impactMetric; }
    public void setImpactMetric(String impactMetric) { this.impactMetric = impactMetric; }
    public boolean isOpenAccess() { return openAccess; }
    public void setOpenAccess(boolean openAccess) { this.openAccess = openAccess; }
    public Integer getApcUsd() { return apcUsd; }
    public void setApcUsd(Integer apcUsd) { this.apcUsd = apcUsd; }
    public Integer getAvgReviewWeeks() { return avgReviewWeeks; }
    public void setAvgReviewWeeks(Integer avgReviewWeeks) { this.avgReviewWeeks = avgReviewWeeks; }
    public Double getAcceptanceRatePct() { return acceptanceRatePct; }
    public void setAcceptanceRatePct(Double acceptanceRatePct) { this.acceptanceRatePct = acceptanceRatePct; }
    public LocalDate getNextDeadline() { return nextDeadline; }
    public void setNextDeadline(LocalDate nextDeadline) { this.nextDeadline = nextDeadline; }
    public String getSubmissionUrl() { return submissionUrl; }
    public void setSubmissionUrl(String submissionUrl) { this.submissionUrl = submissionUrl; }
    public String getFormattingNotes() { return formattingNotes; }
    public void setFormattingNotes(String formattingNotes) { this.formattingNotes = formattingNotes; }
    public String getIssn() { return issn; }
    public void setIssn(String issn) { this.issn = issn; }
    public String getIndexing() { return indexing; }
    public void setIndexing(String indexing) { this.indexing = indexing; }
    public String getReviewModel() { return reviewModel; }
    public void setReviewModel(String reviewModel) { this.reviewModel = reviewModel; }
    public String getPageOrWordLimit() { return pageOrWordLimit; }
    public void setPageOrWordLimit(String pageOrWordLimit) { this.pageOrWordLimit = pageOrWordLimit; }
    public String getTemplateFormat() { return templateFormat; }
    public void setTemplateFormat(String templateFormat) { this.templateFormat = templateFormat; }
    public LocalDate getAbstractDeadline() { return abstractDeadline; }
    public void setAbstractDeadline(LocalDate abstractDeadline) { this.abstractDeadline = abstractDeadline; }
    public String getWaiverSummary() { return waiverSummary; }
    public void setWaiverSummary(String waiverSummary) { this.waiverSummary = waiverSummary; }
}
