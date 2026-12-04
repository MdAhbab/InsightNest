package com.insightnest.ml.dto;

public record ClusterExemplarDto(
        String entityType,
        Long entityId,
        String title,
        String subtitle,
        String route
) {
}
