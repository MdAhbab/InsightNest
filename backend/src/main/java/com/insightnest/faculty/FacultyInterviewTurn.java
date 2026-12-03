package com.insightnest.faculty;

import com.insightnest.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "faculty_interview_turns")
public class FacultyInterviewTurn extends BaseEntity {

    @ManyToOne(optional = false)
    @JoinColumn(name = "session_id", nullable = false)
    private FacultyInterviewSession session;

    @Column(nullable = false)
    private int turnIndex;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private InterviewSpeaker speaker;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String message;

    public FacultyInterviewSession getSession() {
        return session;
    }

    public void setSession(FacultyInterviewSession session) {
        this.session = session;
    }

    public int getTurnIndex() {
        return turnIndex;
    }

    public void setTurnIndex(int turnIndex) {
        this.turnIndex = turnIndex;
    }

    public InterviewSpeaker getSpeaker() {
        return speaker;
    }

    public void setSpeaker(InterviewSpeaker speaker) {
        this.speaker = speaker;
    }

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}
