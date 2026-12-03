package com.insightnest.community;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface BlogPostRepository extends JpaRepository<BlogPost, Long> {

    @Override
    @EntityGraph(attributePaths = {"author"})
    List<BlogPost> findAll();

    @Override
    @EntityGraph(attributePaths = {"author"})
    Optional<BlogPost> findById(Long id);

    long countByAuthorId(Long authorId);
}
