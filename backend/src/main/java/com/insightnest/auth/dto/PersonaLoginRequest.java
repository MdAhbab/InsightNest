package com.insightnest.auth.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;

public record PersonaLoginRequest(
        @NotBlank(message = "Email is required")
        @Email(message = "Valid email is required")
        String email
) {
}
