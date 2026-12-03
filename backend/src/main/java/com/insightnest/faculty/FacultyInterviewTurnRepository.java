package com.insightnest.faculty;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FacultyInterviewTurnRepository extends JpaRepository<FacultyInterviewTurn, Long> {
    List<FacultyInterviewTurn> findBySessionOrderByTurnIndexAsc(FacultyInterviewSession session);
}
