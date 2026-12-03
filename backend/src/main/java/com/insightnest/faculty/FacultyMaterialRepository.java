package com.insightnest.faculty;

import com.insightnest.user.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface FacultyMaterialRepository extends JpaRepository<FacultyMaterial, Long> {
    List<FacultyMaterial> findByFacultyOrderByDisplayOrderAscCreatedAtAsc(User faculty);

    List<FacultyMaterial> findByFacultyAndRequiredForContactTrueOrderByDisplayOrderAscCreatedAtAsc(User faculty);

    List<FacultyMaterial> findByFacultyInOrderByDisplayOrderAscCreatedAtAsc(Collection<User> faculties);

    long countByFaculty(User faculty);
}
