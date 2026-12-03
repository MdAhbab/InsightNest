package com.insightnest.faculty;

import com.insightnest.user.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FacultyInterviewSessionRepository extends JpaRepository<FacultyInterviewSession, Long> {
    List<FacultyInterviewSession> findByCandidateOrderByCreatedAtDesc(User candidate);

    List<FacultyInterviewSession> findByCandidateAndFacultyOrderByCreatedAtDesc(User candidate, User faculty);
}
