package com.insightnest.discovery.dto;

import java.util.List;

public record RecommendedResearchDto(
        Long projectId,
        String title,
        String lab,
        String field,
        String piName,
        Long piUserId,
        Integer openings,
        String deadline,
        int matchScore,
        List<String> matchedKeywords,
        String reason
) {}
