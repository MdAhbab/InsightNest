package com.insightnest.publishing;

import com.insightnest.user.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SubmissionPlanRepository extends JpaRepository<SubmissionPlan, Long> {
    List<SubmissionPlan> findByUserOrderByTargetDeadlineAscCreatedAtDesc(User user);
    Optional<SubmissionPlan> findByIdAndUser(Long id, User user);

    @Modifying
    @Query("update SubmissionPlan p set p.venue = null where p.venue.id = :venueId")
    void clearVenueReference(@Param("venueId") Long venueId);
}
