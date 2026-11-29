package com.mircroservice.matching_service.infrastructure.persistence.mongdb.mappers;

import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.Test;
import org.springframework.data.mongodb.core.geo.GeoJsonPoint;

import com.mircroservice.matching_service.domain.entities.MatchingSession;
import com.mircroservice.matching_service.domain.value_objects.Position;
import com.mircroservice.matching_service.infrastructure.persistence.mongdb.documents.MatchingSessionDocument;

class MatchingSessionMapperTest {

    private final MatchingSessionMapper mapper = new MatchingSessionMapper();

    @Test
    void mapsGeoJsonCoordinatesBackToLatitudeAndLongitude() {
        MatchingSessionDocument document = new MatchingSessionDocument();
        document.setRiderPosition(new GeoJsonPoint(100.5018, 13.7563));

        MatchingSession session = mapper.toDomain(document);

        assertEquals(13.7563, session.getRiderPosition().latitude());
        assertEquals(100.5018, session.getRiderPosition().longitude());
    }
}
