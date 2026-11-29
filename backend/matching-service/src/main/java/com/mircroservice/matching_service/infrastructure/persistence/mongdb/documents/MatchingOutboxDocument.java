package com.mircroservice.matching_service.infrastructure.persistence.mongdb.documents;

import java.time.Instant;
import java.util.Map;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document(collection = "matching_outbox")
public class MatchingOutboxDocument {
    @Id
    private String id;

    private String aggregateType;
    private String aggregateId;
    private String eventType;
    private Map<String, Object> payload;
    private String status;
    private Instant createdAt;
    private Instant publishedAt;
    private Integer retryCount;
}
