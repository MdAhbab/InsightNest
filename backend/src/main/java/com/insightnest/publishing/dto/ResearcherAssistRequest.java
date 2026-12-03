package com.insightnest.publishing.dto;

public record ResearcherAssistRequest(
        AssistMode mode,
        String title,
        String abstractText,
        String venueName,
        String notes
) {}
