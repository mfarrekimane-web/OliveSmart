package org.olivesmart.gateway;

import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class AccessTestController {
    @GetMapping("/api/access-test/exploitations/{exploitationId}")
    public Map<String, String> checkExploitation(
            @PathVariable String exploitationId,
            @AuthenticationPrincipal Jwt jwt) {
        List<String> exploitations = jwt.getClaimAsStringList("exploitation");
        if (exploitations == null || !exploitations.contains(exploitationId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Exploitation non autorisée");
        }
        return Map.of("exploitationId", exploitationId, "status", "authorized");
    }
}
