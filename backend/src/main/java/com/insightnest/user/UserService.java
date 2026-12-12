package com.insightnest.user;

import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.dto.UpdateUserRolesRequest;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

@Service
public class UserService {
    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher eventPublisher;
    private final UniversityRepository universityRepository;
    private final UserCleanupService userCleanupService;

    public UserService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       PasswordEncoder passwordEncoder,
                       ApplicationEventPublisher eventPublisher) {
        this(userRepository, refreshTokenRepository, passwordEncoder, eventPublisher, null, null);
    }

    @Autowired
    public UserService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       PasswordEncoder passwordEncoder,
                       ApplicationEventPublisher eventPublisher,
                       UniversityRepository universityRepository,
                       UserCleanupService userCleanupService) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.passwordEncoder = passwordEncoder;
        this.eventPublisher = eventPublisher;
        this.universityRepository = universityRepository;
        this.userCleanupService = userCleanupService;
    }

    public User getCurrentUser() {
        return findCurrentUser()
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Not authenticated"));
    }

    public Optional<User> findCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof User user)) {
            return Optional.empty();
        }
        return Optional.of(user);
    }

    public Page<User> getUsers(Pageable pageable) {
        return userRepository.findAll(pageable);
    }

    public Page<User> getUsers(String q, String roleParam, Pageable pageable) {
        boolean hasQuery = q != null && !q.isBlank();
        Role parsedRole = null;
        if (roleParam != null && !roleParam.isBlank() && !"ALL".equalsIgnoreCase(roleParam.trim())) {
            try {
                parsedRole = Role.valueOf(roleParam.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException ex) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid role filter: " + roleParam);
            }
        }
        if (!hasQuery && parsedRole == null) {
            return userRepository.findAll(pageable);
        }
        String pattern = hasQuery ? "%" + q.trim().toLowerCase(Locale.ROOT) + "%" : null;
        Role targetRole = parsedRole;
        Specification<User> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (pattern != null) {
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("fullName")), pattern),
                        cb.like(cb.lower(root.get("email")), pattern)
                ));
            }
            if (targetRole != null) {
                query.distinct(true);
                Join<User, Role> roleJoin = root.join("roles");
                predicates.add(cb.equal(roleJoin, targetRole));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        return userRepository.findAll(spec, pageable);
    }

    public User updateSuspended(Long id, boolean suspended) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        user.setSuspended(suspended);
        User saved = userRepository.save(user);
        eventPublisher.publishEvent(new AuditEvent(getCurrentUser(),
                suspended ? "USER_SUSPENDED" : "USER_REACTIVATED", "User", saved.getId(), saved.getEmail()));
        return saved;
    }

    @Transactional
    public User updateRoles(Long id, UpdateUserRolesRequest request) {
        User actor = getCurrentUser();
        User target = userRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        Set<Role> nextRoles = new HashSet<>(request.getRoles());
        if (nextRoles.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "User must retain at least one role");
        }
        if (actor.getId() != null && actor.getId().equals(target.getId()) && !nextRoles.contains(Role.ADMIN)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot remove ADMIN role from your own account");
        }
        target.setRoles(nextRoles);

        if (request.isRepresentedUniversityIdSpecified()) {
            if (request.getRepresentedUniversityId() == null) {
                target.setRepresentedUniversity(null);
            } else {
                University uni = resolveUniversity(request.getRepresentedUniversityId());
                target.setRepresentedUniversity(uni);
            }
        } else if (!nextRoles.contains(Role.UNIVERSITY_REP)) {
            target.setRepresentedUniversity(null);
        }

        User saved = userRepository.save(target);
        eventPublisher.publishEvent(new AuditEvent(actor, "USER_ROLES_UPDATED", "User", saved.getId(),
                saved.getRoles().toString()));
        return saved;
    }

    @Transactional
    public User updateMyInstitution(Long universityId) {
        User actor = getCurrentUser();
        boolean isAdmin = actor.getRoles() != null && actor.getRoles().contains(Role.ADMIN);
        boolean allowed = isAdmin || (actor.getRoles() != null && actor.getRoles().contains(Role.UNIVERSITY_REP));
        if (!allowed) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only university representatives or admins can bind an institution");
        }
        User managed = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        Long currentUniversityId = managed.getRepresentedUniversityId();
        if (!isAdmin && currentUniversityId != null) {
            if (universityId == null || !currentUniversityId.equals(universityId)) {
                throw new ApiException(HttpStatus.FORBIDDEN,
                        "Your account is already bound to an institution. Contact an administrator to reassign it.");
            }
            return managed;
        }
        if (universityId == null) {
            managed.setRepresentedUniversity(null);
        } else {
            managed.setRepresentedUniversity(resolveUniversity(universityId));
        }
        User saved = userRepository.save(managed);
        eventPublisher.publishEvent(new AuditEvent(actor, "USER_INSTITUTION_UPDATED", "User", saved.getId(),
                saved.getRepresentedUniversity() != null ? saved.getRepresentedUniversity().getName() : "none"));
        return saved;
    }

    @Transactional
    public User updateFullName(User user, String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return user;
        }
        User managed = userRepository.findById(user.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        managed.setFullName(fullName.trim());
        return userRepository.save(managed);
    }

    @Transactional
    public void changePassword(String currentPassword, String newPassword) {
        User user = getCurrentUser();
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Current password is incorrect");
        }
        User managed = userRepository.findById(user.getId()).orElse(user);
        managed.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(managed);
        refreshTokenRepository.deleteByUser(managed);
        eventPublisher.publishEvent(new AuditEvent(managed, "PASSWORD_CHANGED", "User", managed.getId(), null));
    }

    public long countActiveSessions(User user) {
        return refreshTokenRepository.countByUserAndRevokedFalseAndExpiresAtAfter(user, Instant.now());
    }

    @Transactional
    public int revokeAllSessions(User user) {
        int revoked = refreshTokenRepository.revokeAllByUser(user);
        eventPublisher.publishEvent(new AuditEvent(user, "SESSIONS_REVOKED", "User", user.getId(),
                "revoked=" + revoked));
        return revoked;
    }

    @Transactional
    public void deactivateAccount(User user, String currentPassword) {
        User managed = userRepository.findById(user.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        if (!passwordEncoder.matches(currentPassword, managed.getPassword())) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "Current password is incorrect");
        }
        managed.setEnabled(false);
        userRepository.save(managed);
        refreshTokenRepository.revokeAllByUser(managed);
        eventPublisher.publishEvent(new AuditEvent(managed, "ACCOUNT_DEACTIVATED", "User", managed.getId(), managed.getEmail()));
    }

    @Transactional
    public void deleteUser(Long id) {
        User actor = getCurrentUser();
        if (actor.getId() != null && actor.getId().equals(id)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "You cannot delete your own account");
        }
        User target = userRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        if (userCleanupService != null) {
            userCleanupService.deleteUserCascade(id);
        } else {
            userRepository.delete(target);
        }
        eventPublisher.publishEvent(new AuditEvent(actor, "USER_DELETED", "User", id, target.getEmail()));
    }

    private University resolveUniversity(Long universityId) {
        if (universityRepository == null) {
            throw new ApiException(HttpStatus.INTERNAL_SERVER_ERROR, "University repository unavailable");
        }
        return universityRepository.findById(universityId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "University not found"));
    }
}
