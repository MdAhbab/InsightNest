package com.insightnest.messaging;

import com.insightnest.user.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ConversationRepository extends JpaRepository<Conversation, Long> {
    @Query("select c from Conversation c where c.initiator = :user or c.recipient = :user order by c.lastMessageAt desc nulls last")
    Page<Conversation> findByParticipant(@Param("user") User user, Pageable pageable);

    @Query("select c from Conversation c where c.initiator = :user or c.recipient = :user order by c.lastMessageAt desc nulls last")
    List<Conversation> findAllByParticipant(@Param("user") User user);

    @Query("select count(c) > 0 from Conversation c where (c.initiator = :u1 and c.recipient = :u2) or (c.initiator = :u2 and c.recipient = :u1)")
    boolean existsBetween(@Param("u1") User u1, @Param("u2") User u2);
}
