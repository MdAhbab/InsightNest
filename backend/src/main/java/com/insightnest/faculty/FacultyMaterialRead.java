package com.insightnest.faculty;

import com.insightnest.common.BaseEntity;
import com.insightnest.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.Instant;

@Entity
@Table(
        name = "faculty_material_reads",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_faculty_material_reader",
                columnNames = {"material_id", "reader_id"}
        )
)
public class FacultyMaterialRead extends BaseEntity {

    @ManyToOne(optional = false)
    @JoinColumn(name = "material_id", nullable = false)
    private FacultyMaterial material;

    @ManyToOne(optional = false)
    @JoinColumn(name = "reader_id", nullable = false)
    private User reader;

    @Column(columnDefinition = "TEXT")
    private String reflectionNote;

    private Integer comprehensionScore;

    private boolean reviewVerified = true;

    @Column(columnDefinition = "TEXT")
    private String matchedSectionsJson;

    @Column(columnDefinition = "TEXT")
    private String judgeFeedback;

    @Column(length = 64)
    private String judgeProvider;

    @Column(nullable = false)
    private Instant readAt = Instant.now();

    public FacultyMaterial getMaterial() {
        return material;
    }

    public void setMaterial(FacultyMaterial material) {
        this.material = material;
    }

    public User getReader() {
        return reader;
    }

    public void setReader(User reader) {
        this.reader = reader;
    }

    public String getReflectionNote() {
        return reflectionNote;
    }

    public void setReflectionNote(String reflectionNote) {
        this.reflectionNote = reflectionNote;
    }

    public Integer getComprehensionScore() {
        return comprehensionScore;
    }

    public void setComprehensionScore(Integer comprehensionScore) {
        this.comprehensionScore = comprehensionScore;
    }

    public boolean isReviewVerified() {
        return reviewVerified;
    }

    public void setReviewVerified(boolean reviewVerified) {
        this.reviewVerified = reviewVerified;
    }

    public String getMatchedSectionsJson() {
        return matchedSectionsJson;
    }

    public void setMatchedSectionsJson(String matchedSectionsJson) {
        this.matchedSectionsJson = matchedSectionsJson;
    }

    public String getJudgeFeedback() {
        return judgeFeedback;
    }

    public void setJudgeFeedback(String judgeFeedback) {
        this.judgeFeedback = judgeFeedback;
    }

    public String getJudgeProvider() {
        return judgeProvider;
    }

    public void setJudgeProvider(String judgeProvider) {
        this.judgeProvider = judgeProvider;
    }

    public Instant getReadAt() {
        return readAt;
    }

    public void setReadAt(Instant readAt) {
        this.readAt = readAt;
    }
}
