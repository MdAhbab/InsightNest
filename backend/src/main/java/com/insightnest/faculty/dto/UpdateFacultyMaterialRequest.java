package com.insightnest.faculty.dto;

import com.insightnest.faculty.FacultyMaterialType;

import java.util.List;

public class UpdateFacultyMaterialRequest {
    private String title;
    private FacultyMaterialType materialType;
    private Integer publicationYear;
    private String venue;
    private String summary;
    private String keyTakeaways;
    private String contentText;
    private String externalUrl;
    private String doi;
    private List<String> sectionOutline;
    private Boolean requiredForContact;
    private Integer estimatedReadMinutes;
    private Integer displayOrder;

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public FacultyMaterialType getMaterialType() { return materialType; }
    public void setMaterialType(FacultyMaterialType materialType) { this.materialType = materialType; }
    public Integer getPublicationYear() { return publicationYear; }
    public void setPublicationYear(Integer publicationYear) { this.publicationYear = publicationYear; }
    public String getVenue() { return venue; }
    public void setVenue(String venue) { this.venue = venue; }
    public String getSummary() { return summary; }
    public void setSummary(String summary) { this.summary = summary; }
    public String getKeyTakeaways() { return keyTakeaways; }
    public void setKeyTakeaways(String keyTakeaways) { this.keyTakeaways = keyTakeaways; }
    public String getContentText() { return contentText; }
    public void setContentText(String contentText) { this.contentText = contentText; }
    public String getExternalUrl() { return externalUrl; }
    public void setExternalUrl(String externalUrl) { this.externalUrl = externalUrl; }
    public String getDoi() { return doi; }
    public void setDoi(String doi) { this.doi = doi; }
    public List<String> getSectionOutline() { return sectionOutline; }
    public void setSectionOutline(List<String> sectionOutline) { this.sectionOutline = sectionOutline; }
    public Boolean getRequiredForContact() { return requiredForContact; }
    public void setRequiredForContact(Boolean requiredForContact) { this.requiredForContact = requiredForContact; }
    public Integer getEstimatedReadMinutes() { return estimatedReadMinutes; }
    public void setEstimatedReadMinutes(Integer estimatedReadMinutes) { this.estimatedReadMinutes = estimatedReadMinutes; }
    public Integer getDisplayOrder() { return displayOrder; }
    public void setDisplayOrder(Integer displayOrder) { this.displayOrder = displayOrder; }
}
