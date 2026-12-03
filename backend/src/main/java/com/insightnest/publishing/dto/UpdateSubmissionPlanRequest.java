package com.insightnest.publishing.dto;

import com.insightnest.publishing.SubmissionPlanStatus;

import java.time.LocalDate;
import java.util.List;

public record UpdateSubmissionPlanRequest(
        SubmissionPlanStatus status,
        String manuscriptTitle,
        String abstractText,
        LocalDate targetDeadline,
        List<PlanMilestoneDto> milestones,
        List<PlanChecklistItemDto> checklist,
        String fallbackVenueName,
        String coAuthors,
        String manuscriptUrl,
        String repositoryUrl,
        String notes
) {
    public UpdateSubmissionPlanRequest(
            SubmissionPlanStatus status,
            String manuscriptTitle,
            String abstractText,
            LocalDate targetDeadline,
            List<PlanMilestoneDto> milestones,
            List<PlanChecklistItemDto> checklist
    ) {
        this(status, manuscriptTitle, abstractText, targetDeadline, milestones, checklist,
                null, null, null, null, null);
    }
}
