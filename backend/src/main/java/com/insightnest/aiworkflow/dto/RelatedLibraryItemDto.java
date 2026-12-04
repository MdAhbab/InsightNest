package com.insightnest.aiworkflow.dto;

public record RelatedLibraryItemDto(
        Long id,
        String title,
        String route,
        int similarityPercent
) {
}
