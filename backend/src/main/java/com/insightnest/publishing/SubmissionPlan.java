package com.insightnest.publishing;

import com.insightnest.common.BaseEntity;
import com.insightnest.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.LocalDate;

@Entity
@Table(name = "submission_plans")
public class SubmissionPlan extends BaseEntity {

    @ManyToOne(optional = false)
    private User user;

    @ManyToOne
    private AcademicVenue venue;

    @Column(nullable = false)
    private String venueName;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private VenueType venueType;

    @Column(nullable = false, length = 500)
    private String manuscriptTitle;

    @Column(columnDefinition = "TEXT")
    private String abstractText;

    private LocalDate targetDeadline;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private SubmissionPlanStatus status = SubmissionPlanStatus.PLANNING;

    @Column(columnDefinition = "TEXT")
    private String milestonesJson;

    @Column(columnDefinition = "TEXT")
    private String checklistJson;

    @Column(length = 255)
    private String fallbackVenueName;

    @Column(columnDefinition = "TEXT")
    private String coAuthors;

    @Column(length = 1000)
    private String manuscriptUrl;

    @Column(length = 1000)
    private String repositoryUrl;

    @Column(columnDefinition = "TEXT")
    private String notes;

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public AcademicVenue getVenue() {
        return venue;
    }

    public void setVenue(AcademicVenue venue) {
        this.venue = venue;
    }

    public String getVenueName() {
        return venueName;
    }

    public void setVenueName(String venueName) {
        this.venueName = venueName;
    }

    public VenueType getVenueType() {
        return venueType;
    }

    public void setVenueType(VenueType venueType) {
        this.venueType = venueType;
    }

    public String getManuscriptTitle() {
        return manuscriptTitle;
    }

    public void setManuscriptTitle(String manuscriptTitle) {
        this.manuscriptTitle = manuscriptTitle;
    }

    public String getAbstractText() {
        return abstractText;
    }

    public void setAbstractText(String abstractText) {
        this.abstractText = abstractText;
    }

    public LocalDate getTargetDeadline() {
        return targetDeadline;
    }

    public void setTargetDeadline(LocalDate targetDeadline) {
        this.targetDeadline = targetDeadline;
    }

    public SubmissionPlanStatus getStatus() {
        return status;
    }

    public void setStatus(SubmissionPlanStatus status) {
        this.status = status;
    }

    public String getMilestonesJson() {
        return milestonesJson;
    }

    public void setMilestonesJson(String milestonesJson) {
        this.milestonesJson = milestonesJson;
    }

    public String getChecklistJson() {
        return checklistJson;
    }

    public void setChecklistJson(String checklistJson) {
        this.checklistJson = checklistJson;
    }

    public String getFallbackVenueName() {
        return fallbackVenueName;
    }

    public void setFallbackVenueName(String fallbackVenueName) {
        this.fallbackVenueName = fallbackVenueName;
    }

    public String getCoAuthors() {
        return coAuthors;
    }

    public void setCoAuthors(String coAuthors) {
        this.coAuthors = coAuthors;
    }

    public String getManuscriptUrl() {
        return manuscriptUrl;
    }

    public void setManuscriptUrl(String manuscriptUrl) {
        this.manuscriptUrl = manuscriptUrl;
    }

    public String getRepositoryUrl() {
        return repositoryUrl;
    }

    public void setRepositoryUrl(String repositoryUrl) {
        this.repositoryUrl = repositoryUrl;
    }

    public String getNotes() {
        return notes;
    }

    public void setNotes(String notes) {
        this.notes = notes;
    }
}
