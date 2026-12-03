package com.insightnest.program;

import com.insightnest.user.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;

public interface ProgramApplicationRepository extends JpaRepository<ProgramApplication, Long>, JpaSpecificationExecutor<ProgramApplication> {
    @EntityGraph(attributePaths = {"program", "program.university"}, type = EntityGraph.EntityGraphType.LOAD)
    List<ProgramApplication> findByLearner(User learner);

    @Override
    @EntityGraph(attributePaths = {"program", "program.university", "learner"}, type = EntityGraph.EntityGraphType.LOAD)
    Page<ProgramApplication> findAll(Pageable pageable);

    @Override
    @EntityGraph(attributePaths = {"program", "program.university", "learner"}, type = EntityGraph.EntityGraphType.LOAD)
    Page<ProgramApplication> findAll(Specification<ProgramApplication> spec, Pageable pageable);

    boolean existsByProgramAndLearner(Program program, User learner);
    long countByStatus(ProgramApplicationStatus status);
}
