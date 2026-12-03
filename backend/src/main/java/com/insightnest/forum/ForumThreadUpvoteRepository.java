package com.insightnest.forum;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.Optional;
import java.util.Set;

public interface ForumThreadUpvoteRepository extends JpaRepository<ForumThreadUpvote, Long> {
    Optional<ForumThreadUpvote> findByThreadIdAndUserId(Long threadId, Long userId);

    boolean existsByThreadIdAndUserId(Long threadId, Long userId);

    long countByThreadId(Long threadId);

    void deleteByThreadId(Long threadId);

    @Query("select u.thread.id from ForumThreadUpvote u where u.user.id = :userId and u.thread.id in :threadIds")
    Set<Long> findUpvotedThreadIds(@Param("userId") Long userId, @Param("threadIds") Collection<Long> threadIds);
}
