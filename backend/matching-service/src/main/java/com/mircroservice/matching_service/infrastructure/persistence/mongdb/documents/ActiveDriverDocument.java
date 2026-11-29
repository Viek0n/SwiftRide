package com.mircroservice.matching_service.infrastructure.persistence.mongdb.documents;

import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.geo.GeoJsonPoint;
import org.springframework.data.mongodb.core.index.GeoSpatialIndexed;
import org.springframework.data.mongodb.core.index.GeoSpatialIndexType;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;
import org.springframework.data.mongodb.core.mapping.FieldType;

import com.mircroservice.matching_service.domain.enumerators.ActiveStage;

import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter 
@Setter 
@NoArgsConstructor 
@Document ("active_drivers")
public class ActiveDriverDocument {
    @Field(targetType = FieldType.OBJECT_ID)
    private String userId;

    private ActiveStage activeStage;
    private String reservedTripId;
    @GeoSpatialIndexed(type = GeoSpatialIndexType.GEO_2DSPHERE)
    private GeoJsonPoint activePosition;
}
