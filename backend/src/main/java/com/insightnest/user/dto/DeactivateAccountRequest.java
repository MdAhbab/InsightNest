package com.insightnest.user.dto;

import jakarta.validation.constraints.NotBlank;

public class DeactivateAccountRequest {
    @NotBlank
    private String currentPassword;

    public String getCurrentPassword() {
        return currentPassword;
    }

    public void setCurrentPassword(String currentPassword) {
        this.currentPassword = currentPassword;
    }
}
