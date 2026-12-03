package com.insightnest.program;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface ProgramRepository extends JpaRepository<Program, Long>, JpaSpecificationExecutor<Program> {
    @Override
    @EntityGraph(attributePaths = "university", type = EntityGraph.EntityGraphType.LOAD)
    Page<Program> findAll(Pageable pageable);

    @Override
    @EntityGraph(attributePaths = "university", type = EntityGraph.EntityGraphType.LOAD)
    Page<Program> findAll(Specification<Program> spec, Pageable pageable);

    @Query("select distinct p.type from Program p where p.type is not null and p.archived = false order by p.type")
    List<String> findDistinctTypes();

    @Query("select distinct p.department from Program p where p.department is not null and p.archived = false order by p.department")
    List<String> findDistinctDepartments();

    @Query("select distinct p.university.country from Program p where p.university is not null and p.university.country is not null and p.archived = false order by p.university.country")
    List<String> findDistinctCountries();
}
