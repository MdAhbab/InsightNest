package com.insightnest.community.dto;

import com.insightnest.user.dto.UserSummary;

import java.util.List;

public record UserNetworkResponse(
        List<UserSummary> followers,
        List<UserSummary> following
) {
}
