package com.insightnest.agent.dto;

import java.time.LocalDate;

public record DigestItem(
        String type,
        Long id,
        String title,
        String subtitle,
        LocalDate deadline,
        boolean tracked
) {
    public DigestItem(String type, Long id, String title, String subtitle, LocalDate deadline) {
        this(type, id, title, subtitle, deadline, true);
    }
}
