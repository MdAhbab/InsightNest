package com.insightnest.publishing.dto;

public record PlanMilestoneDto(
        String id,
        String phase,
        String title,
        String dueDate,
        boolean completed,
        String tips
) {}
