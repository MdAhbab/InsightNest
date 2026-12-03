package com.insightnest.faculty;

import com.insightnest.user.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface FacultyMaterialReadRepository extends JpaRepository<FacultyMaterialRead, Long> {
    Optional<FacultyMaterialRead> findByMaterialAndReader(FacultyMaterial material, User reader);

    List<FacultyMaterialRead> findByReaderAndMaterialFaculty(User reader, User faculty);

    List<FacultyMaterialRead> findByReader(User reader);

    long countByMaterial(FacultyMaterial material);

    void deleteByMaterial(FacultyMaterial material);
}
