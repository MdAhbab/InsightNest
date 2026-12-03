package com.insightnest.notification;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.exception.ApiException;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.UserProfileRepository;
import com.insightnest.profile.dto.UserPreferencesDto;
import com.insightnest.user.User;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;

@Service
public class NotificationService {
    private final NotificationRepository notificationRepository;
    private final UserProfileRepository userProfileRepository;
    private final ObjectMapper objectMapper;

    public NotificationService(NotificationRepository notificationRepository) {
        this(notificationRepository, null, new ObjectMapper());
    }

    @Autowired
    public NotificationService(NotificationRepository notificationRepository,
                               UserProfileRepository userProfileRepository,
                               ObjectMapper objectMapper) {
        this.notificationRepository = notificationRepository;
        this.userProfileRepository = userProfileRepository;
        this.objectMapper = objectMapper != null ? objectMapper : new ObjectMapper();
    }

    public void notify(User user, String title, String message) {
        if (user == null) {
            return;
        }
        if (!shouldDeliver(user, title)) {
            return;
        }
        Notification notification = new Notification();
        notification.setUser(user);
        notification.setTitle(title);
        notification.setMessage(message);
        notificationRepository.save(notification);
    }

    /**
     * Creates a notification, first removing any existing one with the same title for this user.
     * Used by the Deadline Sentinel so a weekly digest is replaced, never duplicated, on re-run.
     */
    @Transactional
    public void notifyReplacingByTitle(User user, String title, String message) {
        if (user == null) {
            return;
        }
        if (!shouldDeliver(user, title)) {
            return;
        }
        notificationRepository.deleteByUserAndTitle(user, title);
        notify(user, title, message);
    }

    public Page<Notification> listFor(User user, Pageable pageable) {
        return notificationRepository.findByUser(user, pageable);
    }

    public Notification markRead(User user, Long id) {
        Notification notification = notificationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Notification not found"));
        if (!notification.getUser().getId().equals(user.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not your notification");
        }
        if (notification.getReadAt() == null) {
            notification.setReadAt(Instant.now());
            notification = notificationRepository.save(notification);
        }
        return notification;
    }

    @Transactional
    public void markAllRead(User user) {
        notificationRepository.markAllRead(user, Instant.now());
    }

    private boolean shouldDeliver(User user, String title) {
        if (userProfileRepository == null || user.getId() == null) {
            return true;
        }
        UserPreferencesDto prefs = userProfileRepository.findByUserId(user.getId())
                .map(this::parsePrefs)
                .orElseGet(UserPreferencesDto::defaults);
        if (!prefs.inAppNotifications()) {
            return false;
        }
        String lower = title == null ? "" : title.toLowerCase(Locale.ROOT);
        if (lower.contains("new message")) {
            return prefs.notifyDirectMessages();
        }
        if (lower.contains("application") || lower.contains("join request") || lower.contains("funding pledge")) {
            return prefs.notifyApplicationUpdates();
        }
        if (lower.contains("comment") || lower.contains("follower") || lower.contains("reply") || lower.contains("accepted answer")) {
            return prefs.notifyCommunityActivity();
        }
        if (lower.contains("deadline sentinel")) {
            return prefs.sentinelEnabled() && !"OFF".equalsIgnoreCase(prefs.digestCadence());
        }
        return true;
    }

    private UserPreferencesDto parsePrefs(UserProfile profile) {
        if (profile == null || profile.getPreferencesJson() == null || profile.getPreferencesJson().isBlank()) {
            return UserPreferencesDto.defaults();
        }
        try {
            UserPreferencesDto parsed = objectMapper.readValue(profile.getPreferencesJson(), UserPreferencesDto.class);
            return parsed != null ? parsed.sanitized() : UserPreferencesDto.defaults();
        } catch (Exception ex) {
            return UserPreferencesDto.defaults();
        }
    }
}
