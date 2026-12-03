package com.insightnest.community;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserFollowRepository extends JpaRepository<UserFollow, Long> {

    Optional<UserFollow> findByFollowerIdAndTargetId(Long followerId, Long targetId);

    boolean existsByFollowerIdAndTargetId(Long followerId, Long targetId);

    long countByTargetId(Long targetId);

    long countByFollowerId(Long followerId);

    List<UserFollow> findByFollowerId(Long followerId);
}
