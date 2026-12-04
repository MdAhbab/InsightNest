package com.insightnest.aiworkflow.dto;

public record RebuttalRowDto(
        String pointId,
        String reviewerConcern,
        String severity,
        String diplomaticResponse,
        String manuscriptChange
) {
}
