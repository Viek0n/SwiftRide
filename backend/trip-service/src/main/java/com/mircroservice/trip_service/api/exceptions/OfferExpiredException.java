package com.mircroservice.trip_service.api.exceptions;

public class OfferExpiredException 
        extends OfferException{
    public OfferExpiredException(String offerId) {
        super("Offer : " + offerId + " is expired");
    }
}
