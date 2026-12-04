package com.insightnest.webinar;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface WebinarRepository extends JpaRepository<Webinar, Long>, JpaSpecificationExecutor<Webinar> {
    @Override
    @EntityGraph(attributePaths = "host", type = EntityGraph.EntityGraphType.LOAD)
    Page<Webinar> findAll(Pageable pageable);

    @Override
    @EntityGraph(attributePaths = "host", type = EntityGraph.EntityGraphType.LOAD)
    Page<Webinar> findAll(Specification<Webinar> spec, Pageable pageable);
}
