package com.insightnest.ml.dto;

import java.util.List;

public record SimilarEntityItemDto(
        String entityType,
        Long entityId,
        String title,
        String subtitle,
        double cosineSimilarity,
        int matchPercent,
        List<String> sharedConcepts,
        String route
) {
}
