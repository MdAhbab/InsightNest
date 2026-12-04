package com.insightnest.aiworkflow.dto;

public record RebuttalMatrixRequest(
        String manuscriptTitle,
        String abstractText,
        String targetVenue,
        String reviewerComments
) {
}
