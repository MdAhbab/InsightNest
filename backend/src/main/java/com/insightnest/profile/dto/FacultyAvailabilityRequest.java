package com.insightnest.profile.dto;

import jakarta.validation.constraints.NotNull;

public class FacultyAvailabilityRequest {
    @NotNull
    private Boolean acceptingStudents;
    private String intakeNote;

    public Boolean getAcceptingStudents() {
        return acceptingStudents;
    }

    public void setAcceptingStudents(Boolean acceptingStudents) {
        this.acceptingStudents = acceptingStudents;
    }

    public String getIntakeNote() {
        return intakeNote;
    }

    public void setIntakeNote(String intakeNote) {
        this.intakeNote = intakeNote;
    }
}
