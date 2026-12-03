package com.insightnest.publishing.dto;

import java.util.List;

public record ResearcherAssistResponse(
        AssistMode mode,
        String provider,
        String outputMarkdown,
        List<String> checklistItems,
        List<String> suggestedKeywords
) {}
