package com.insightnest.publishing.dto;

public record PlanChecklistItemDto(
        String id,
        String label,
        boolean checked
) {}
