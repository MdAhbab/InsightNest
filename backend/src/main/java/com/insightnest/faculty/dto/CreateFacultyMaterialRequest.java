package com.insightnest.faculty.dto;

import com.insightnest.faculty.FacultyMaterialType;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

public class CreateFacultyMaterialRequest {

    @NotBlank(message = "Title is required")
    @Size(max = 300, message = "Title must be at most 300 characters")
    private String title;

    private FacultyMaterialType materialType = FacultyMaterialType.PAPER;

    @Min(1950)
    @Max(2100)
    private Integer publicationYear;

    @Size(max = 255)
    private String venue;

    @NotBlank(message = "Summary is required")
    private String summary;

    private String keyTakeaways;

    private String contentText;

    @Size(max = 1000)
    private String externalUrl;

    @Size(max = 180)
    private String doi;

    private List<String> sectionOutline;

    private Boolean requiredForContact = Boolean.TRUE;

    @Min(1)
    @Max(180)
    private Integer estimatedReadMinutes;

    private Integer displayOrder;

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

    public List<String> getSectionOutline() {
        return sectionOutline;
    }

    public void setSectionOutline(List<String> sectionOutline) {
        this.sectionOutline = sectionOutline;
    }

    public Boolean getRequiredForContact() {
        return requiredForContact;
    }

    public void setRequiredForContact(Boolean requiredForContact) {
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
