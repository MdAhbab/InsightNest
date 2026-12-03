package com.insightnest.scholarship.dto;

import com.insightnest.scholarship.ScholarshipApplication;
import com.insightnest.scholarship.ScholarshipApplicationStatus;
import com.insightnest.user.dto.UserSummary;

import java.time.Instant;

public record ScholarshipApplicationResponse(
        Long id,
        ScholarshipApplicationStatus status,
        String educationSummary,
        String personalStatement,
        String supportingDocumentPath,
        String notes,
        ScholarshipResponse scholarship,
        UserSummary learner,
        Instant createdAt,
        Instant updatedAt
) {
    public static ScholarshipApplicationResponse from(ScholarshipApplication application) {
        if (application == null) {
            return null;
        }
        return new ScholarshipApplicationResponse(
                application.getId(),
                application.getStatus(),
                application.getEducationSummary(),
                application.getPersonalStatement(),
                application.getSupportingDocumentPath(),
                application.getNotes(),
                ScholarshipResponse.from(application.getScholarship()),
                UserSummary.from(application.getLearner()),
                application.getCreatedAt(),
                application.getUpdatedAt()
        );
    }
}
