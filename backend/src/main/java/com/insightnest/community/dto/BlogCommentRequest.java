package com.insightnest.community.dto;

import jakarta.validation.constraints.NotBlank;

public class BlogCommentRequest {

    @NotBlank(message = "Comment body is required")
    private String body;

    public String getBody() {
        return body;
    }

    public void setBody(String body) {
        this.body = body;
    }
}
