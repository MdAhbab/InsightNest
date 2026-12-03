package com.insightnest.profile;

import com.insightnest.user.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserProfileRepository extends JpaRepository<UserProfile, Long> {
    Optional<UserProfile> findByUser(User user);

    Optional<UserProfile> findByUserId(Long userId);

    List<UserProfile> findByUserIdIn(Collection<Long> userIds);

    void deleteByUser(User user);
}
