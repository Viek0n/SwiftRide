package com.mircroservice.matching_service.domain.repositories;

import java.util.List;

import com.mircroservice.matching_service.infrastructure.persistence.mongdb.documents.MatchingOutboxDocument;

public interface MatchingOutboxRepository {
    MatchingOutboxDocument save(MatchingOutboxDocument event);

    List<MatchingOutboxDocument> findTop100ByStatusOrderByCreatedAtAsc(String status);
}
