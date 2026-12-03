package com.insightnest.subscription;

import com.insightnest.user.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserSubscriptionRepository extends JpaRepository<UserSubscription, Long> {
    Optional<UserSubscription> findByUser(User user);
    Optional<UserSubscription> findByUserId(Long userId);
}
