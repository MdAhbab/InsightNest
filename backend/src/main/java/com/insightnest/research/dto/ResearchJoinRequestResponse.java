package com.insightnest.research.dto;

import com.insightnest.faculty.dto.CandidateReadinessDto;
import com.insightnest.faculty.dto.FacultyInboxPriorityDto;
import com.insightnest.research.ResearchJoinRequest;
import com.insightnest.research.ResearchJoinStatus;
import com.insightnest.user.dto.UserSummary;

import java.time.Instant;

public record ResearchJoinRequestResponse(
        Long id,
        ResearchJoinStatus status,
        String message,
        String skills,
        Long interviewSessionId,
        ResearchProjectResponse project,
        UserSummary requester,
        Instant createdAt,
        CandidateReadinessDto candidateReadiness,
        FacultyInboxPriorityDto facultyPriority
) {
    public static ResearchJoinRequestResponse from(ResearchJoinRequest request) {
        return from(request, null, null);
    }

    public static ResearchJoinRequestResponse from(ResearchJoinRequest request,
                                                   CandidateReadinessDto candidateReadiness) {
        return from(request, candidateReadiness, null);
    }

    public static ResearchJoinRequestResponse from(ResearchJoinRequest request,
                                                   CandidateReadinessDto candidateReadiness,
                                                   FacultyInboxPriorityDto facultyPriority) {
        if (request == null) {
            return null;
        }
        return new ResearchJoinRequestResponse(
                request.getId(),
                request.getStatus(),
                request.getMessage(),
                request.getSkills(),
                request.getInterviewSessionId(),
                ResearchProjectResponse.from(request.getProject()),
                UserSummary.from(request.getRequester()),
                request.getCreatedAt(),
                candidateReadiness,
                facultyPriority
        );
    }
}
