package com.insightnest.forum;

import com.insightnest.user.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;

public interface ForumThreadRepository extends JpaRepository<ForumThread, Long>, JpaSpecificationExecutor<ForumThread> {
    @Override
    @EntityGraph(attributePaths = "author", type = EntityGraph.EntityGraphType.LOAD)
    Page<ForumThread> findAll(Pageable pageable);

    @Override
    @EntityGraph(attributePaths = "author", type = EntityGraph.EntityGraphType.LOAD)
    Page<ForumThread> findAll(Specification<ForumThread> spec, Pageable pageable);

    @EntityGraph(attributePaths = "author", type = EntityGraph.EntityGraphType.LOAD)
    List<ForumThread> findByAuthorOrderByCreatedAtDesc(User author);
}
