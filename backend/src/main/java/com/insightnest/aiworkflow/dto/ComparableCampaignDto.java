package com.insightnest.aiworkflow.dto;

public record ComparableCampaignDto(
        Long id,
        String title,
        int similarityPercent,
        String route
) {
}
