package com.insightnest.profile.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record UserPreferencesDto(
        boolean inAppNotifications,
        boolean sentinelEnabled,
        int sentinelHorizonDays,
        String digestCadence,
        boolean notifyDirectMessages,
        boolean notifyApplicationUpdates,
        boolean notifyCommunityActivity,
        String profileVisibility,
        boolean showInCommunityDirectory,
        String allowDirectMessages,
        boolean autoFillApplications,
        String defaultStatementTemplate,
        String counsellorStyle,
        boolean defaultAnonymousPledge
) {
    public static UserPreferencesDto defaults() {
        return new UserPreferencesDto(
                true,
                true,
                14,
                "WEEKLY",
                true,
                true,
                true,
                "PUBLIC",
                true,
                "ANYONE",
                true,
                "",
                "ACADEMIC",
                false
        );
    }

    public UserPreferencesDto sanitized() {
        int horizon = (sentinelHorizonDays == 7 || sentinelHorizonDays == 14 || sentinelHorizonDays == 30)
                ? sentinelHorizonDays
                : 14;
        String cadence = "OFF".equalsIgnoreCase(digestCadence) ? "OFF" : "WEEKLY";
        String visibility = "MEMBERS_ONLY".equalsIgnoreCase(profileVisibility) ? "MEMBERS_ONLY" : "PUBLIC";
        String dmScope = "FOLLOWING_ONLY".equalsIgnoreCase(allowDirectMessages) ? "FOLLOWING_ONLY" : "ANYONE";
        String style = switch (counsellorStyle == null ? "ACADEMIC" : counsellorStyle.toUpperCase()) {
            case "CONCISE" -> "CONCISE";
            case "DETAILED" -> "DETAILED";
            default -> "ACADEMIC";
        };
        String template = defaultStatementTemplate == null ? "" : defaultStatementTemplate;
        return new UserPreferencesDto(
                inAppNotifications,
                sentinelEnabled,
                horizon,
                cadence,
                notifyDirectMessages,
                notifyApplicationUpdates,
                notifyCommunityActivity,
                visibility,
                showInCommunityDirectory,
                dmScope,
                autoFillApplications,
                template,
                style,
                defaultAnonymousPledge
        );
    }
}
