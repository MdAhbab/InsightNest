package com.insightnest.faculty.dto;

import jakarta.validation.constraints.Size;

public class StartInterviewRequest {

    @Size(max = 300, message = "Topic focus must be at most 300 characters")
    private String topicFocus;

    public String getTopicFocus() {
        return topicFocus;
    }

    public void setTopicFocus(String topicFocus) {
        this.topicFocus = topicFocus;
    }
}
