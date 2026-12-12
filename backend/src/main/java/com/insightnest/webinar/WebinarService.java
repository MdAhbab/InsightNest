package com.insightnest.webinar;

import com.insightnest.exception.ApiException;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import com.insightnest.webinar.dto.WebinarRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

@Service
public class WebinarService {
    private final WebinarRepository webinarRepository;
    private final WebinarRegistrationRepository registrationRepository;
    private final UserService userService;

    public WebinarService(WebinarRepository webinarRepository,
                          WebinarRegistrationRepository registrationRepository,
                          UserService userService) {
        this.webinarRepository = webinarRepository;
        this.registrationRepository = registrationRepository;
        this.userService = userService;
    }

    @Transactional
    public Webinar create(WebinarRequest request) {
        User user = userService.getCurrentUser();
        Set<Role> roles = user.getRoles() != null ? user.getRoles() : Set.of();
        boolean canCreate = roles.contains(Role.FACULTY)
                || roles.contains(Role.ADMIN)
                || roles.contains(Role.UNIVERSITY_REP);
        if (!canCreate) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only faculty, admin, or university reps can create webinars");
        }
        validateDuration(request.getDurationMinutes());
        Webinar webinar = new Webinar();
        webinar.setTitle(request.getTitle().trim());
        webinar.setDescription(trimOrNull(request.getDescription()));
        webinar.setScheduledAt(request.getScheduledAt());
        webinar.setMeetingLink(trimOrNull(request.getMeetingLink()));
        webinar.setImageUrl(trimOrNull(request.getImageUrl()));
        webinar.setDurationMinutes(request.getDurationMinutes());
        webinar.setSpeakerAffiliation(trimOrNull(request.getSpeakerAffiliation()));
        webinar.setHost(user);
        return webinarRepository.save(webinar);
    }

    @Transactional
    public Webinar update(Long id, WebinarRequest request) {
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Webinar id is required");
        }
        User user = userService.getCurrentUser();
        Webinar webinar = webinarRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Webinar not found"));
        Set<Role> roles = user.getRoles() != null ? user.getRoles() : Set.of();
        boolean isHost = webinar.getHost() != null
                && webinar.getHost().getId() != null
                && webinar.getHost().getId().equals(user.getId());
        boolean isAdmin = roles.contains(Role.ADMIN);
        boolean isSameInstitutionRep = roles.contains(Role.UNIVERSITY_REP)
                && user.getRepresentedUniversityId() != null
                && webinar.getHost() != null
                && user.getRepresentedUniversityId().equals(webinar.getHost().getRepresentedUniversityId());
        if (!isHost && !isAdmin && !isSameInstitutionRep) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "Only the webinar host, their institution representative, or an admin can update this webinar");
        }
        validateDuration(request.getDurationMinutes());
        webinar.setTitle(request.getTitle().trim());
        webinar.setDescription(trimOrNull(request.getDescription()));
        webinar.setScheduledAt(request.getScheduledAt());
        webinar.setMeetingLink(trimOrNull(request.getMeetingLink()));
        if (request.getImageUrl() != null) {
            webinar.setImageUrl(trimOrNull(request.getImageUrl()));
        }
        webinar.setDurationMinutes(request.getDurationMinutes());
        webinar.setSpeakerAffiliation(trimOrNull(request.getSpeakerAffiliation()));
        return webinarRepository.save(webinar);
    }

    @Transactional
    public WebinarRegistration register(Long webinarId) {
        if (webinarId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Webinar id is required");
        }
        User user = userService.getCurrentUser();
        Webinar webinar = webinarRepository.findById(webinarId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Webinar not found"));
        if (webinar.getStatus() == WebinarStatus.CANCELED) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Cannot register for a canceled webinar");
        }
        WebinarRegistration existing = registrationRepository.findByWebinarAndUser(webinar, user).orElse(null);
        if (existing != null) {
            if (existing.getStatus() == WebinarRegistrationStatus.REGISTERED) {
                return existing;
            }
            existing.setStatus(WebinarRegistrationStatus.REGISTERED);
            return registrationRepository.save(existing);
        }
        WebinarRegistration registration = new WebinarRegistration();
        registration.setWebinar(webinar);
        registration.setUser(user);
        return registrationRepository.save(registration);
    }

    @Transactional
    public WebinarRegistration cancel(Long webinarId) {
        if (webinarId == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Webinar id is required");
        }
        User user = userService.getCurrentUser();
        Webinar webinar = webinarRepository.findById(webinarId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Webinar not found"));
        WebinarRegistration registration = registrationRepository.findByWebinarAndUser(webinar, user)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Registration not found"));
        if (registration.getStatus() == WebinarRegistrationStatus.CANCELED) {
            return registration;
        }
        registration.setStatus(WebinarRegistrationStatus.CANCELED);
        return registrationRepository.save(registration);
    }

    @Transactional(readOnly = true)
    public List<WebinarRegistration> getMyRegistrations() {
        User user = userService.getCurrentUser();
        return registrationRepository.findByUser(user);
    }

    private static void validateDuration(Integer durationMinutes) {
        if (durationMinutes != null && (durationMinutes <= 0 || durationMinutes > 1440)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Duration minutes must be between 1 and 1440");
        }
    }

    private static String trimOrNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
