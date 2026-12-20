package org.olivesmart.gateway;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.mockJwt;

import java.util.List;
import reactor.core.publisher.Mono;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.reactive.WebFluxTest;
import org.springframework.context.annotation.Import;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.WebTestClient;

@WebFluxTest(AccessTestController.class)
@Import(SecurityConfiguration.class)
class AccessTestControllerTest {
    @Autowired
    WebTestClient client;

    @MockitoBean
    ReactiveJwtDecoder jwtDecoder;

    @Test
    void missingTokenReturns401() {
        client.get().uri("/api/access-test/exploitations/exploitation-a")
                .exchange().expectStatus().isUnauthorized();
    }

    @Test
    void invalidTokenReturns401() {
        when(jwtDecoder.decode(any())).thenReturn(Mono.error(new BadJwtException("invalid token")));

        client.get().uri("/api/access-test/exploitations/exploitation-a")
                .headers(headers -> headers.setBearerAuth("invalid"))
                .exchange().expectStatus().isUnauthorized();
    }

    @Test
    void matchingExploitationReturns200() {
        client.mutateWith(mockJwt().jwt(jwt -> jwt.claim("exploitation", List.of("exploitation-a"))))
                .get().uri("/api/access-test/exploitations/exploitation-a")
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.exploitationId").isEqualTo("exploitation-a");
    }

    @Test
    void differentExploitationReturns403() {
        client.mutateWith(mockJwt().jwt(jwt -> jwt.claim("exploitation", List.of("exploitation-a"))))
                .get().uri("/api/access-test/exploitations/exploitation-b")
                .exchange().expectStatus().isForbidden();
    }
}
