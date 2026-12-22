FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app/inventaire
COPY inventaire/pom.xml .
COPY inventaire/src src
COPY segmentation/segmentation.proto /app/segmentation/segmentation.proto
RUN mvn -B -ntp package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /app/inventaire/target/orchard-inventory-service.jar app.jar
USER 10001
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
