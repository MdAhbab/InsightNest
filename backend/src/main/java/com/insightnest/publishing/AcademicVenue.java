package com.insightnest.publishing;

import com.insightnest.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.time.LocalDate;

@Entity
@Table(name = "academic_venues")
public class AcademicVenue extends BaseEntity {

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, length = 80)
    private String shortName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private VenueType venueType;

    private String publisher;
    private String field;

    @Column(columnDefinition = "TEXT")
    private String subfields;

    @Column(columnDefinition = "TEXT")
    private String aimsAndScope;

    @Column(columnDefinition = "TEXT")
    private String keywords;

    @Column(length = 40)
    private String quartileOrTier;

    @Column(length = 80)
    private String impactMetric;

    private boolean openAccess;

    private Integer apcUsd;

    private Integer avgReviewWeeks;

    private Double acceptanceRatePct;

    private LocalDate nextDeadline;

    @Column(length = 1000)
    private String submissionUrl;

    @Column(columnDefinition = "TEXT")
    private String formattingNotes;

    @Column(length = 40)
    private String issn;

    @Column(length = 255)
    private String indexing;

    @Column(length = 80)
    private String reviewModel;

    @Column(length = 120)
    private String pageOrWordLimit;

    @Column(length = 120)
    private String templateFormat;

    private LocalDate abstractDeadline;

    @Column(length = 300)
    private String waiverSummary;

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getShortName() {
        return shortName;
    }

    public void setShortName(String shortName) {
        this.shortName = shortName;
    }

    public VenueType getVenueType() {
        return venueType;
    }

    public void setVenueType(VenueType venueType) {
        this.venueType = venueType;
    }

    public String getPublisher() {
        return publisher;
    }

    public void setPublisher(String publisher) {
        this.publisher = publisher;
    }

    public String getField() {
        return field;
    }

    public void setField(String field) {
        this.field = field;
    }

    public String getSubfields() {
        return subfields;
    }

    public void setSubfields(String subfields) {
        this.subfields = subfields;
    }

    public String getAimsAndScope() {
        return aimsAndScope;
    }

    public void setAimsAndScope(String aimsAndScope) {
        this.aimsAndScope = aimsAndScope;
    }

    public String getKeywords() {
        return keywords;
    }

    public void setKeywords(String keywords) {
        this.keywords = keywords;
    }

    public String getQuartileOrTier() {
        return quartileOrTier;
    }

    public void setQuartileOrTier(String quartileOrTier) {
        this.quartileOrTier = quartileOrTier;
    }

    public String getImpactMetric() {
        return impactMetric;
    }

    public void setImpactMetric(String impactMetric) {
        this.impactMetric = impactMetric;
    }

    public boolean isOpenAccess() {
        return openAccess;
    }

    public void setOpenAccess(boolean openAccess) {
        this.openAccess = openAccess;
    }

    public Integer getApcUsd() {
        return apcUsd;
    }

    public void setApcUsd(Integer apcUsd) {
        this.apcUsd = apcUsd;
    }

    public Integer getAvgReviewWeeks() {
        return avgReviewWeeks;
    }

    public void setAvgReviewWeeks(Integer avgReviewWeeks) {
        this.avgReviewWeeks = avgReviewWeeks;
    }

    public Double getAcceptanceRatePct() {
        return acceptanceRatePct;
    }

    public void setAcceptanceRatePct(Double acceptanceRatePct) {
        this.acceptanceRatePct = acceptanceRatePct;
    }

    public LocalDate getNextDeadline() {
        return nextDeadline;
    }

    public void setNextDeadline(LocalDate nextDeadline) {
        this.nextDeadline = nextDeadline;
    }

    public String getSubmissionUrl() {
        return submissionUrl;
    }

    public void setSubmissionUrl(String submissionUrl) {
        this.submissionUrl = submissionUrl;
    }

    public String getFormattingNotes() {
        return formattingNotes;
    }

    public void setFormattingNotes(String formattingNotes) {
        this.formattingNotes = formattingNotes;
    }

    public String getIssn() {
        return issn;
    }

    public void setIssn(String issn) {
        this.issn = issn;
    }

    public String getIndexing() {
        return indexing;
    }

    public void setIndexing(String indexing) {
        this.indexing = indexing;
    }

    public String getReviewModel() {
        return reviewModel;
    }

    public void setReviewModel(String reviewModel) {
        this.reviewModel = reviewModel;
    }

    public String getPageOrWordLimit() {
        return pageOrWordLimit;
    }

    public void setPageOrWordLimit(String pageOrWordLimit) {
        this.pageOrWordLimit = pageOrWordLimit;
    }

    public String getTemplateFormat() {
        return templateFormat;
    }

    public void setTemplateFormat(String templateFormat) {
        this.templateFormat = templateFormat;
    }

    public LocalDate getAbstractDeadline() {
        return abstractDeadline;
    }

    public void setAbstractDeadline(LocalDate abstractDeadline) {
        this.abstractDeadline = abstractDeadline;
    }

    public String getWaiverSummary() {
        return waiverSummary;
    }

    public void setWaiverSummary(String waiverSummary) {
        this.waiverSummary = waiverSummary;
    }
}
