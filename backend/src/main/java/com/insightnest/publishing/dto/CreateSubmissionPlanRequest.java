package com.insightnest.publishing.dto;

import com.insightnest.publishing.VenueType;

import java.time.LocalDate;

public record CreateSubmissionPlanRequest(
        Long venueId,
        String venueName,
        VenueType venueType,
        String manuscriptTitle,
        String abstractText,
        LocalDate targetDeadline
) {}
