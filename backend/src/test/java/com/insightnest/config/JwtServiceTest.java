package com.insightnest.config;

import com.insightnest.user.Role;
import com.insightnest.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.Base64;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JwtServiceTest {
    private JwtService jwtService;

    @BeforeEach
    void setUp() {
        JwtProperties properties = new JwtProperties();
        properties.setSecret("test-secret-key-that-is-long-enough-for-hmac-sha256");
        properties.setAccessTokenMinutes(30);
        properties.setRefreshTokenDays(7);
        jwtService = new JwtService(properties);
    }

    private User user(String email) {
        User user = new User();
        user.setFullName("Test User");
        user.setEmail(email);
        user.setPassword("hash");
        user.setRoles(Set.of(Role.LEARNER));
        return user;
    }

    @Test
    void accessTokenCarriesSubjectAndValidates() {
        User user = user("learner@test.com");
        String token = jwtService.generateAccessToken(user);

        assertEquals("learner@test.com", jwtService.extractUsername(token));
        assertTrue(jwtService.isTokenValid(token, user));
        assertFalse(jwtService.isRefreshToken(token));
    }

    @Test
    void refreshTokenIsMarkedAsRefreshAndExpiresInFuture() {
        User user = user("learner@test.com");
        String token = jwtService.generateRefreshToken(user);

        assertTrue(jwtService.isRefreshToken(token));
        assertTrue(jwtService.extractExpiration(token).isAfter(Instant.now()));
    }

    @Test
    void tokenIsInvalidForDifferentUser() {
        String token = jwtService.generateAccessToken(user("learner@test.com"));
        assertFalse(jwtService.isTokenValid(token, user("other@test.com")));
    }

    @Test
    void refreshTokenIsRejectedAsBearerAccessToken() {
        User user = user("learner@test.com");
        String refreshToken = jwtService.generateRefreshToken(user);

        assertTrue(jwtService.isRefreshToken(refreshToken));
        assertFalse(jwtService.isTokenValid(refreshToken, user),
                "Refresh tokens must never authenticate as Bearer access tokens");
    }

    @Test
    void hexAndAlphanumericSecretsOf32To40CharsDoNotCrashWithWeakKeyException() {
        User user = user("learner@test.com");
        for (String secret : new String[]{
                "0123456789abcdef0123456789abcdef",         // 32-char hex (base64 decodes to 24 bytes < 32)
                "a1b2c3d4e5f60718293a4b5c6d7e8f90abcd",     // 36-char hex/alnum (base64 decodes to 27 bytes < 32)
                "0123456789abcdef0123456789abcdef01234567", // 40-char hex (base64 decodes to 30 bytes < 32)
                Base64.getEncoder().encodeToString("0123456789abcdef0123456789abcdef".getBytes()) // 44-char base64 -> 32 bytes
        }) {
            JwtProperties props = new JwtProperties();
            props.setSecret(secret);
            props.setAccessTokenMinutes(15);
            props.setRefreshTokenDays(7);

            JwtService service = new JwtService(props);
            String accessToken = service.generateAccessToken(user);
            String refreshToken = service.generateRefreshToken(user);

            assertTrue(service.isTokenValid(accessToken, user));
            assertFalse(service.isTokenValid(refreshToken, user));
        }

        JwtProperties shortProps = new JwtProperties();
        shortProps.setSecret("too-short-secret");
        assertThrows(IllegalArgumentException.class, () -> new JwtService(shortProps));
    }
}
