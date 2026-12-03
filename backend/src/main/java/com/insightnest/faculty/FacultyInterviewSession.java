package com.insightnest.faculty;

import com.insightnest.common.BaseEntity;
import com.insightnest.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "faculty_interview_sessions")
public class FacultyInterviewSession extends BaseEntity {

    @ManyToOne(optional = false)
    @JoinColumn(name = "candidate_id", nullable = false)
    private User candidate;

    @ManyToOne(optional = false)
    @JoinColumn(name = "faculty_id", nullable = false)
    private User faculty;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private InterviewSessionStatus status = InterviewSessionStatus.ACTIVE;

    @Column(nullable = false, length = 32)
    private String provider = "local-simulator";

    @Column(length = 300)
    private String topicFocus;

    private Integer overallScore;
    private Integer literatureScore;
    private Integer technicalScore;
    private Integer alignmentScore;

    @Column(columnDefinition = "TEXT")
    private String feedbackSummary;

    @Column(columnDefinition = "TEXT")
    private String readinessBrief;

    private Instant completedAt;

    public User getCandidate() {
        return candidate;
    }

    public void setCandidate(User candidate) {
        this.candidate = candidate;
    }

    public User getFaculty() {
        return faculty;
    }

    public void setFaculty(User faculty) {
        this.faculty = faculty;
    }

    public InterviewSessionStatus getStatus() {
        return status;
    }

    public void setStatus(InterviewSessionStatus status) {
        this.status = status;
    }

    public String getProvider() {
        return provider;
    }

    public void setProvider(String provider) {
        this.provider = provider;
    }

    public String getTopicFocus() {
        return topicFocus;
    }

    public void setTopicFocus(String topicFocus) {
        this.topicFocus = topicFocus;
    }

    public Integer getOverallScore() {
        return overallScore;
    }

    public void setOverallScore(Integer overallScore) {
        this.overallScore = overallScore;
    }

    public Integer getLiteratureScore() {
        return literatureScore;
    }

    public void setLiteratureScore(Integer literatureScore) {
        this.literatureScore = literatureScore;
    }

    public Integer getTechnicalScore() {
        return technicalScore;
    }

    public void setTechnicalScore(Integer technicalScore) {
        this.technicalScore = technicalScore;
    }

    public Integer getAlignmentScore() {
        return alignmentScore;
    }

    public void setAlignmentScore(Integer alignmentScore) {
        this.alignmentScore = alignmentScore;
    }

    public String getFeedbackSummary() {
        return feedbackSummary;
    }

    public void setFeedbackSummary(String feedbackSummary) {
        this.feedbackSummary = feedbackSummary;
    }

    public String getReadinessBrief() {
        return readinessBrief;
    }

    public void setReadinessBrief(String readinessBrief) {
        this.readinessBrief = readinessBrief;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(Instant completedAt) {
        this.completedAt = completedAt;
    }
}
