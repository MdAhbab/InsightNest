package com.insightnest.saved.dto;

import com.insightnest.saved.SavedItem;
import com.insightnest.saved.SavedItemType;

import java.time.Instant;
import java.time.LocalDate;

public record SavedItemResponse(
        Long id,
        SavedItemType itemType,
        Long itemId,
        Instant createdAt,
        String title,
        String subtitle,
        LocalDate deadline,
        String route
) {
    public static SavedItemResponse from(SavedItem item) {
        if (item == null) {
            return null;
        }
        return new SavedItemResponse(
                item.getId(),
                item.getItemType(),
                item.getItemId(),
                item.getCreatedAt(),
                null,
                null,
                null,
                null
        );
    }

    public static SavedItemResponse of(
            SavedItem item,
            String title,
            String subtitle,
            LocalDate deadline,
            String route
    ) {
        if (item == null) {
            return null;
        }
        return new SavedItemResponse(
                item.getId(),
                item.getItemType(),
                item.getItemId(),
                item.getCreatedAt(),
                title,
                subtitle,
                deadline,
                route
        );
    }
}
