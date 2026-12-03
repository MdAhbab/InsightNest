package com.insightnest.faculty;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.insightnest.common.BaseEntity;
import com.insightnest.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "faculty_materials")
public class FacultyMaterial extends BaseEntity {

    @ManyToOne(optional = false)
    @JoinColumn(name = "faculty_id", nullable = false)
    private User faculty;

    @Column(nullable = false, length = 300)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private FacultyMaterialType materialType = FacultyMaterialType.PAPER;

    private Integer publicationYear;

    @Column(length = 255)
    private String venue;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String summary;

    @Column(columnDefinition = "TEXT")
    private String keyTakeaways;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String contentText;

    @Column(length = 1000)
    private String externalUrl;

    @Column(length = 180)
    private String doi;

    @Column(columnDefinition = "TEXT")
    private String sectionOutlineJson;

    @Column(length = 255)
    private String fileName;

    @JsonIgnore
    @Column(length = 1000)
    private String filePath;

    @Column(nullable = false)
    private boolean requiredForContact = true;

    @Column(nullable = false)
    private Integer estimatedReadMinutes = 5;

    @Column(nullable = false)
    private Integer displayOrder = 0;

    public User getFaculty() {
        return faculty;
    }

    public void setFaculty(User faculty) {
        this.faculty = faculty;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public FacultyMaterialType getMaterialType() {
        return materialType;
    }

    public void setMaterialType(FacultyMaterialType materialType) {
        this.materialType = materialType;
    }

    public Integer getPublicationYear() {
        return publicationYear;
    }

    public void setPublicationYear(Integer publicationYear) {
        this.publicationYear = publicationYear;
    }

    public String getVenue() {
        return venue;
    }

    public void setVenue(String venue) {
        this.venue = venue;
    }

    public String getSummary() {
        return summary;
    }

    public void setSummary(String summary) {
        this.summary = summary;
    }

    public String getKeyTakeaways() {
        return keyTakeaways;
    }

    public void setKeyTakeaways(String keyTakeaways) {
        this.keyTakeaways = keyTakeaways;
    }

    public String getContentText() {
        return contentText;
    }

    public void setContentText(String contentText) {
        this.contentText = contentText;
    }

    public String getExternalUrl() {
        return externalUrl;
    }

    public void setExternalUrl(String externalUrl) {
        this.externalUrl = externalUrl;
    }

    public String getDoi() {
        return doi;
    }

    public void setDoi(String doi) {
        this.doi = doi;
    }

    public String getSectionOutlineJson() {
        return sectionOutlineJson;
    }

    public void setSectionOutlineJson(String sectionOutlineJson) {
        this.sectionOutlineJson = sectionOutlineJson;
    }

    public String getFileName() {
        return fileName;
    }

    public void setFileName(String fileName) {
        this.fileName = fileName;
    }

    public String getFilePath() {
        return filePath;
    }

    public void setFilePath(String filePath) {
        this.filePath = filePath;
    }

    public boolean isRequiredForContact() {
        return requiredForContact;
    }

    public void setRequiredForContact(boolean requiredForContact) {
        this.requiredForContact = requiredForContact;
    }

    public Integer getEstimatedReadMinutes() {
        return estimatedReadMinutes;
    }

    public void setEstimatedReadMinutes(Integer estimatedReadMinutes) {
        this.estimatedReadMinutes = estimatedReadMinutes;
    }

    public Integer getDisplayOrder() {
        return displayOrder;
    }

    public void setDisplayOrder(Integer displayOrder) {
        this.displayOrder = displayOrder;
    }
}
