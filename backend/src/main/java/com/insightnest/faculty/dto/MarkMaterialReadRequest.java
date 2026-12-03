package com.insightnest.faculty.dto;

import jakarta.validation.constraints.Size;

public class MarkMaterialReadRequest {

    @Size(max = 2000, message = "Reflection note must be at most 2000 characters")
    private String reflectionNote;

    public String getReflectionNote() {
        return reflectionNote;
    }

    public void setReflectionNote(String reflectionNote) {
        this.reflectionNote = reflectionNote;
    }
}
