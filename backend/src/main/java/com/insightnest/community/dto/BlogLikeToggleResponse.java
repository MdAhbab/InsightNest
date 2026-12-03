package com.insightnest.community.dto;

public record BlogLikeToggleResponse(
        boolean liked,
        int likesCount
) {
}
