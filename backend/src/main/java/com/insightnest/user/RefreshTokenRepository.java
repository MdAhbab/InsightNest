package com.insightnest.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {
    Optional<RefreshToken> findByToken(String token);
    void deleteByUser(User user);

    long countByUserAndRevokedFalseAndExpiresAtAfter(User user, Instant now);

    @Modifying
    @Query("update RefreshToken t set t.revoked = true where t.user = :user and t.revoked = false")
    int revokeAllByUser(@Param("user") User user);

    @Modifying
    @Query("delete from RefreshToken t where t.revoked = true or t.expiresAt < :cutoff")
    int deleteExpiredOrRevoked(@Param("cutoff") Instant cutoff);
}
