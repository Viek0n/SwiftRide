package com.mircroservice.matching_service.domain.entities;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import com.mircroservice.matching_service.domain.value_objects.Position;

class MatchingSessionTest {
    @Test
    void excludesDriverByIdBeforeReservation() {
        MatchingSession session = new MatchingSession("trip-1", new Position(1.0, 2.0), 3);

        session.excludeDriver("driver-1");

        assertThat(session.getExcludedDriverIds()).containsExactly("driver-1");
    }

    @Test
    void doesNotAddNullWhenThereIsNoCurrentDriver() {
        MatchingSession session = new MatchingSession("trip-1", new Position(1.0, 2.0), 3);

        session.excludeCurrentDriver();

        assertThat(session.getExcludedDriverIds()).doesNotContainNull();
    }
}
