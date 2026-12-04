package com.insightnest.auth.dto;

public record ShowcasePersonaDto(
        String email,
        String fullName,
        String role,
        String roleLabel,
        String title,
        String affiliation,
        String highlight
) {
}
