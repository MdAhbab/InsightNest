package com.insightnest.publishing;

import com.insightnest.user.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SubmissionPlanRepository extends JpaRepository<SubmissionPlan, Long> {
    List<SubmissionPlan> findByUserOrderByTargetDeadlineAscCreatedAtDesc(User user);
    Optional<SubmissionPlan> findByIdAndUser(Long id, User user);
}
