package com.insightnest.auth;

import com.insightnest.auth.dto.AuthResponse;
import com.insightnest.auth.dto.LoginRequest;
import com.insightnest.auth.dto.PersonaLoginRequest;
import com.insightnest.auth.dto.RefreshRequest;
import com.insightnest.auth.dto.RegisterRequest;
import com.insightnest.auth.dto.ShowcasePersonaDto;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.config.JwtService;
import com.insightnest.exception.ApiException;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.user.RefreshToken;
import com.insightnest.user.RefreshTokenRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.dto.UserResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class AuthService {

    public static final List<ShowcasePersonaDto> SHOWCASE_PERSONAS = List.of(
            // Learner (2)
            new ShowcasePersonaDto(
                    "nusrat.jahan@insightnest.com",
                    "Nusrat Jahan",
                    "LEARNER",
                    "Graduate Learner",
                    "MSc Computer Science Candidate",
                    "BUET, Dhaka",
                    "Completed DOI paper reviews + AI Viva (89/100) for Prof. Farhan Rahman"
            ),
            new ShowcasePersonaDto(
                    "arif.hossain@du.ac.bd",
                    "Arif Hossain",
                    "LEARNER",
                    "Graduate Learner",
                    "Doctoral Researcher in Climate & Biomedical Data",
                    "University of Dhaka",
                    "Researcher Pro Subscriber (Regional PPP Active)"
            ),
            // Faculty (2)
            new ShowcasePersonaDto(
                    "farhan.rahman@insightnest.com",
                    "Prof. Dr. Farhan Rahman",
                    "FACULTY",
                    "Faculty & Principal Investigator",
                    "Professor of Climate ML & Hydrological Systems",
                    "University of Oxford / BUET Visiting Chair",
                    "Has Priority-Verified Candidate #1 in Inbox"
            ),
            new ShowcasePersonaDto(
                    "lukas.meier@ethz.ch",
                    "Prof. Dr. Lukas Meier",
                    "FACULTY",
                    "Faculty & Principal Investigator",
                    "Professor of Autonomous Robotics & Embedded AI",
                    "ETH Zürich",
                    "Independent Lab Inbox (Cross-Faculty Privacy Check)"
            ),
            // University Rep (2)
            new ShowcasePersonaDto(
                    "rep.demo@insightnest.com",
                    "Tanvir Ahmed",
                    "UNIVERSITY_REP",
                    "University Representative",
                    "Graduate Admissions Coordinator",
                    "BUET Admissions Desk",
                    "Manages BUET programmes, fellowships & applicants"
            ),
            new ShowcasePersonaDto(
                    "claire.moreau@tum.de",
                    "Dr. Claire Moreau",
                    "UNIVERSITY_REP",
                    "University Representative",
                    "International Graduate Admissions Director",
                    "Technical University of Munich (TUM)",
                    "Manages European MSc/PhD admissions desk"
            ),
            // Funder (2)
            new ShowcasePersonaDto(
                    "funder.demo@insightnest.com",
                    "Dr. Tariq Mahmud",
                    "FUNDER",
                    "Research Funder",
                    "Program Director, Science Grants",
                    "Frontier Science Catalyst Foundation",
                    "Active milestone pledges & unlocked NDA dossiers"
            ),
            new ShowcasePersonaDto(
                    "elena.rostova@helvetia-science.ch",
                    "Elena Rostova",
                    "FUNDER",
                    "Research Funder",
                    "Principal Grant Officer",
                    "Helvetia Research Trust, Zürich",
                    "European & Global R&D micro-grant portfolio"
            ),
            // Admin (2)
            new ShowcasePersonaDto(
                    "admin@insightnest.com",
                    "Dr. Kamal Uddin",
                    "ADMIN",
                    "Platform Administrator",
                    "Chief Academic Governance Officer",
                    "InsightNest Platform Governance",
                    "Full catalogue, audit & user oversight"
            ),
            new ShowcasePersonaDto(
                    "sarah.jenkins@insightnest.org",
                    "Sarah Jenkins",
                    "ADMIN",
                    "Platform Administrator",
                    "Head of Institutional & Open-Science Compliance",
                    "InsightNest Verification Desk",
                    "Venue indexing, disclosure & compliance audit"
            )
    );

    private static final Map<String, ShowcasePersonaDto> SHOWCASE_BY_EMAIL = SHOWCASE_PERSONAS.stream()
            .collect(Collectors.toUnmodifiableMap(
                    p -> p.email().toLowerCase(Locale.ROOT),
                    Function.identity()
            ));

    private final UserRepository userRepository;
    private final RefreshTokenRepository refreshTokenRepository;
    private final LearnerProfileRepository learnerProfileRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthenticationManager authenticationManager;
    private final JwtService jwtService;
    private final ApplicationEventPublisher eventPublisher;

    @Value("${app.showcase-auth.enabled:true}")
    private boolean showcaseAuthEnabled = true;

    public AuthService(UserRepository userRepository,
                       RefreshTokenRepository refreshTokenRepository,
                       LearnerProfileRepository learnerProfileRepository,
                       FacultyProfileRepository facultyProfileRepository,
                       PasswordEncoder passwordEncoder,
                       AuthenticationManager authenticationManager,
                       JwtService jwtService,
                       ApplicationEventPublisher eventPublisher) {
        this.userRepository = userRepository;
        this.refreshTokenRepository = refreshTokenRepository;
        this.learnerProfileRepository = learnerProfileRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.passwordEncoder = passwordEncoder;
        this.authenticationManager = authenticationManager;
        this.jwtService = jwtService;
        this.eventPublisher = eventPublisher;
    }

    public void setShowcaseAuthEnabled(boolean showcaseAuthEnabled) {
        this.showcaseAuthEnabled = showcaseAuthEnabled;
    }

    public List<ShowcasePersonaDto> listPersonas() {
        if (!showcaseAuthEnabled) {
            return List.of();
        }
        return SHOWCASE_PERSONAS;
    }

    public AuthResponse personaLogin(PersonaLoginRequest request) {
        if (!showcaseAuthEnabled) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Passwordless showcase persona sign-in is disabled");
        }
        if (request == null || request.email() == null || request.email().isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email is required");
        }
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        ShowcasePersonaDto persona = SHOWCASE_BY_EMAIL.get(email);
        if (persona == null) {
            eventPublisher.publishEvent(new AuditEvent(null, "PERSONA_LOGIN_DENIED", "User", null, email));
            throw new ApiException(
                    HttpStatus.FORBIDDEN,
                    "Passwordless sign-in is restricted to the 10 curated showcase stakeholder accounts"
            );
        }

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Showcase persona account is not provisioned"));

        if (!user.isEnabled() || user.isSuspended()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Showcase account is currently disabled");
        }

        eventPublisher.publishEvent(new AuditEvent(user, "PERSONA_LOGIN_SUCCESS", "User", user.getId(), persona.role()));
        return issueTokens(user);
    }

    public AuthResponse register(RegisterRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Email already in use");
        }

        Role role;
        try {
            role = Role.valueOf(request.getRole().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid role");
        }

        if (role == Role.ADMIN) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Admin accounts must be created by an admin");
        }

        User user = new User();
        user.setFullName(request.getFullName().trim());
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(request.getPassword()));
        user.setRoles(Set.of(role));
        User saved = userRepository.save(user);

        if (role == Role.LEARNER) {
            LearnerProfile profile = new LearnerProfile();
            profile.setUser(saved);
            learnerProfileRepository.save(profile);
        } else if (role == Role.FACULTY) {
            FacultyProfile profile = new FacultyProfile();
            profile.setUser(saved);
            facultyProfileRepository.save(profile);
        }

        eventPublisher.publishEvent(new AuditEvent(saved, "USER_REGISTERED", "User", saved.getId(), role.name()));
        return issueTokens(saved);
    }

    public AuthResponse login(LoginRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(email, request.getPassword()));
        } catch (AuthenticationException ex) {
            eventPublisher.publishEvent(new AuditEvent(null, "LOGIN_FAILED", "User", null, email));
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
        }
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Invalid credentials"));
        eventPublisher.publishEvent(new AuditEvent(user, "LOGIN_SUCCESS", "User", user.getId(), null));
        return issueTokens(user);
    }

    public AuthResponse refresh(RefreshRequest request) {
        RefreshToken stored = refreshTokenRepository.findByToken(request.getRefreshToken())
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "Refresh token not found"));

        if (stored.isRevoked() || stored.getExpiresAt().isBefore(Instant.now())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Refresh token expired");
        }

        if (!jwtService.isRefreshToken(stored.getToken())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Invalid refresh token");
        }

        User user = stored.getUser();
        if (!user.isEnabled() || user.isSuspended()) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "Account is disabled");
        }

        stored.setRevoked(true);
        refreshTokenRepository.save(stored);
        return issueTokens(user);
    }

    public void logout(RefreshRequest request) {
        RefreshToken stored = refreshTokenRepository.findByToken(request.getRefreshToken())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Refresh token not found"));
        stored.setRevoked(true);
        refreshTokenRepository.save(stored);
    }

    private AuthResponse issueTokens(User user) {
        String accessToken = jwtService.generateAccessToken(user);
        String refreshToken = jwtService.generateRefreshToken(user);

        RefreshToken token = new RefreshToken();
        token.setToken(refreshToken);
        token.setUser(user);
        token.setExpiresAt(jwtService.extractExpiration(refreshToken));
        token.setRevoked(false);
        refreshTokenRepository.save(token);

        AuthResponse response = new AuthResponse();
        response.setAccessToken(accessToken);
        response.setRefreshToken(refreshToken);
        response.setUser(toResponse(user));
        return response;
    }

    private UserResponse toResponse(User user) {
        return UserResponse.from(user);
    }
}
