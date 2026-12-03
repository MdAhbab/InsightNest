package com.insightnest.faculty.dto;

import com.insightnest.faculty.FacultyInterviewSession;
import com.insightnest.faculty.FacultyInterviewTurn;
import com.insightnest.faculty.InterviewSessionStatus;

import java.time.Instant;
import java.util.List;

public record InterviewSessionResponse(
        Long id,
        Long candidateId,
        String candidateName,
        Long facultyId,
        String facultyName,
        String facultyDepartment,
        InterviewSessionStatus status,
        String provider,
        String topicFocus,
        Integer overallScore,
        Integer literatureScore,
        Integer technicalScore,
        Integer alignmentScore,
        String feedbackSummary,
        String readinessBrief,
        Instant createdAt,
        Instant completedAt,
        List<InterviewTurnResponse> turns
) {
    public static InterviewSessionResponse from(FacultyInterviewSession session,
                                                String facultyDepartment,
                                                List<FacultyInterviewTurn> turns) {
        return new InterviewSessionResponse(
                session.getId(),
                session.getCandidate() != null ? session.getCandidate().getId() : null,
                session.getCandidate() != null ? session.getCandidate().getFullName() : null,
                session.getFaculty() != null ? session.getFaculty().getId() : null,
                session.getFaculty() != null ? session.getFaculty().getFullName() : null,
                facultyDepartment,
                session.getStatus(),
                session.getProvider(),
                session.getTopicFocus(),
                session.getOverallScore(),
                session.getLiteratureScore(),
                session.getTechnicalScore(),
                session.getAlignmentScore(),
                session.getFeedbackSummary(),
                session.getReadinessBrief(),
                session.getCreatedAt(),
                session.getCompletedAt(),
                turns.stream().map(InterviewTurnResponse::from).toList()
        );
    }
}
