FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY api-gateway/pom.xml api-gateway/
COPY api-gateway/src api-gateway/src
COPY varietes/variety.proto varietes/
RUN mvn -B -f api-gateway/pom.xml package -DskipTests

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/api-gateway/target/api-gateway.jar app.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
