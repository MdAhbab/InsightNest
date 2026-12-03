package com.insightnest.faculty.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class InterviewReplyRequest {

    @NotBlank(message = "Response message is required")
    @Size(max = 4000, message = "Response message must be at most 4000 characters")
    private String message;

    public String getMessage() {
        return message;
    }

    public void setMessage(String message) {
        this.message = message;
    }
}
