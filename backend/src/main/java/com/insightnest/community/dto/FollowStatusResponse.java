package com.insightnest.community.dto;

public record FollowStatusResponse(
        boolean following,
        long followerCount
) {
}
