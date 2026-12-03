package com.insightnest.community.dto;

import com.insightnest.community.BlogCategory;
import jakarta.validation.constraints.NotBlank;

public class BlogPostRequest {

    @NotBlank(message = "Blog title is required")
    private String title;

    @NotBlank(message = "Summary is required")
    private String summary;

    @NotBlank(message = "Article body is required")
    private String bodyMarkdown;

    private BlogCategory category = BlogCategory.RESEARCH_NOTE;
    private String tags;
    private String institution;
    private Long linkedProjectId;
    private Long linkedCampaignId;

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getSummary() {
        return summary;
    }

    public void setSummary(String summary) {
        this.summary = summary;
    }

    public String getBodyMarkdown() {
        return bodyMarkdown;
    }

    public void setBodyMarkdown(String bodyMarkdown) {
        this.bodyMarkdown = bodyMarkdown;
    }

    public BlogCategory getCategory() {
        return category;
    }

    public void setCategory(BlogCategory category) {
        this.category = category;
    }

    public String getTags() {
        return tags;
    }

    public void setTags(String tags) {
        this.tags = tags;
    }

    public String getInstitution() {
        return institution;
    }

    public void setInstitution(String institution) {
        this.institution = institution;
    }

    public Long getLinkedProjectId() {
        return linkedProjectId;
    }

    public void setLinkedProjectId(Long linkedProjectId) {
        this.linkedProjectId = linkedProjectId;
    }

    public Long getLinkedCampaignId() {
        return linkedCampaignId;
    }

    public void setLinkedCampaignId(Long linkedCampaignId) {
        this.linkedCampaignId = linkedCampaignId;
    }
}
