package com.insightnest.publishing.dto;

import com.insightnest.publishing.VenueType;

import java.time.LocalDate;

public record CreateSubmissionPlanRequest(
        Long venueId,
        String venueName,
        VenueType venueType,
        String manuscriptTitle,
        String abstractText,
        LocalDate targetDeadline,
        String fallbackVenueName,
        String coAuthors,
        String manuscriptUrl,
        String repositoryUrl,
        String notes
) {
    public CreateSubmissionPlanRequest(
            Long venueId,
            String venueName,
            VenueType venueType,
            String manuscriptTitle,
            String abstractText,
            LocalDate targetDeadline
    ) {
        this(venueId, venueName, venueType, manuscriptTitle, abstractText, targetDeadline,
                null, null, null, null, null);
    }
}
