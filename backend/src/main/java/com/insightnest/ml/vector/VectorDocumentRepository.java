package com.insightnest.ml.vector;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface VectorDocumentRepository extends JpaRepository<VectorDocument, Long> {
    Optional<VectorDocument> findByDocKey(String docKey);

    List<VectorDocument> findByEntityType(String entityType);
}
