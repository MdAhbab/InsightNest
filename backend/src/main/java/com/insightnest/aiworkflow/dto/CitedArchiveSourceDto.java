package com.insightnest.aiworkflow.dto;

public record CitedArchiveSourceDto(
        int index,
        String entityType,
        Long entityId,
        String title,
        String subtitle,
        String route,
        int similarityPercent
) {
}
