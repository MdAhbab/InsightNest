package com.insightnest.faculty.dto;

import com.insightnest.faculty.FacultyInterviewTurn;
import com.insightnest.faculty.InterviewSpeaker;

import java.time.Instant;

public record InterviewTurnResponse(
        Long id,
        int turnIndex,
        InterviewSpeaker speaker,
        String message,
        Instant createdAt
) {
    public static InterviewTurnResponse from(FacultyInterviewTurn turn) {
        return new InterviewTurnResponse(
                turn.getId(),
                turn.getTurnIndex(),
                turn.getSpeaker(),
                turn.getMessage(),
                turn.getCreatedAt()
        );
    }
}
