package com.insightnest.publishing.dto;

import com.insightnest.publishing.SubmissionPlanStatus;
import com.insightnest.publishing.VenueType;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record SubmissionPlanDto(
        Long id,
        Long venueId,
        String venueName,
        VenueType venueType,
        String manuscriptTitle,
        String abstractText,
        LocalDate targetDeadline,
        long daysRemaining,
        SubmissionPlanStatus status,
        int completedMilestones,
        int totalMilestones,
        int progressPct,
        List<PlanMilestoneDto> milestones,
        List<PlanChecklistItemDto> checklist,
        Instant createdAt,
        Instant updatedAt,
        String fallbackVenueName,
        String coAuthors,
        String manuscriptUrl,
        String repositoryUrl,
        String notes
) {}
