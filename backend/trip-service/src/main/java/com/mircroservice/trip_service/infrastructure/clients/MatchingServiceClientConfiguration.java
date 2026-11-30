package com.mircroservice.trip_service.infrastructure.clients;

import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.web.client.RestClient;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Configuration
public class MatchingServiceClientConfiguration {

    @Bean
    @LoadBalanced
    RestClient.Builder matchingServiceRestClientBuilder() {
        return RestClient.builder()
            .requestInterceptor((request, body, execution) -> {
                var attributes = RequestContextHolder.getRequestAttributes();

                if (attributes instanceof ServletRequestAttributes servlet) {
                    String authorization = servlet.getRequest()
                        .getHeader(HttpHeaders.AUTHORIZATION);

                    if (authorization != null) {
                        request.getHeaders().set(
                            HttpHeaders.AUTHORIZATION,
                            authorization
                        );
                    }
                }

                return execution.execute(request, body);
            });
    }

    @Bean
    @Primary
    RestClient.Builder normalRestClientBuilder() {
        return RestClient.builder();
    }
}