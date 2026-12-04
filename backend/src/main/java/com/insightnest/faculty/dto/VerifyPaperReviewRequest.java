package com.insightnest.faculty.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public class VerifyPaperReviewRequest {

    @NotBlank(message = "Review text is required")
    @Size(max = 8000, message = "Review text must be at most 8000 characters")
    private String reviewText;

    public VerifyPaperReviewRequest() {
    }

    public VerifyPaperReviewRequest(String reviewText) {
        this.reviewText = reviewText;
    }

    public String getReviewText() {
        return reviewText;
    }

    public void setReviewText(String reviewText) {
        this.reviewText = reviewText;
    }
}
