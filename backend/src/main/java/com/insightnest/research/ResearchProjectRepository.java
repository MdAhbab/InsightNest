package com.insightnest.research;

import com.insightnest.user.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;

public interface ResearchProjectRepository extends JpaRepository<ResearchProject, Long>,
        JpaSpecificationExecutor<ResearchProject> {
    List<ResearchProject> findByCreatedBy(User user);

    @Override
    @EntityGraph(attributePaths = "createdBy", type = EntityGraph.EntityGraphType.LOAD)
    Page<ResearchProject> findAll(Pageable pageable);

    @Override
    @EntityGraph(attributePaths = "createdBy", type = EntityGraph.EntityGraphType.LOAD)
    Page<ResearchProject> findAll(Specification<ResearchProject> spec, Pageable pageable);
}
