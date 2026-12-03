package com.insightnest.resource;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

public interface LibraryResourceRepository extends JpaRepository<LibraryResource, Long>, JpaSpecificationExecutor<LibraryResource> {
}
