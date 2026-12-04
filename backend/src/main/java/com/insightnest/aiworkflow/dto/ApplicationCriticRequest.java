package com.insightnest.aiworkflow.dto;

public record ApplicationCriticRequest(
        String targetType,
        Long targetId,
        String statementText,
        String highlightsText
) {
}
